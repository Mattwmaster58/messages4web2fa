/** Receives codes from the Google Messages tab and puts them where the user needs them. */
import { copyText } from "./clipboard.ts";
import {
  DEFAULT_SETTINGS,
  MESSAGES_ORIGIN,
  type CodeMessage,
  type FrameReport,
  type Message,
  type PendingCode,
  type Settings,
} from "./messages.ts";
import { hostMatchesDomain, hostOf, mentionsSite, siteOf } from "./sites.ts";
import { recentTabs, trackTabs } from "./tabs.ts";

/** How long a code is kept: to wait for its field to appear, and to show in the popup. */
const KEEP_MS = 60_000;
/** The notification and the conversation list both report the same text. */
const DUPLICATE_MS = 60_000;
const FORGET_ALARM = "forget-code";

trackTabs();

// Several events can ask for the same code to be filled at once, so handle them one at a time.
let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch((error: unknown) => console.error("[sms-2fa]", error));
  return result;
}

chrome.runtime.onMessage.addListener((message: Message, sender, sendResponse) => {
  switch (message.type) {
    case "code":
      if (sender.url?.startsWith(`${MESSAGES_ORIGIN}/`)) void enqueue(() => receive(message));
      return;
    case "field-found":
      void enqueue(() => autofill());
      return;
    case "fill":
      enqueue(fillActiveTab).then(sendResponse, () => sendResponse(false));
      return true; // keeps the channel open for the async response
  }
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "fill-code") void enqueue(fillActiveTab);
});

// A page (or iframe) that loads while a code is waiting may be the one that wants it.
chrome.webNavigation.onCompleted.addListener(({ tabId }) => {
  void enqueue(async () => {
    const pending = await getPending();
    if (pending?.tabs.includes(tabId)) await autofill();
  });
});

chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name === FORGET_ALARM) void chrome.storage.session.remove("pending");
});

async function receive({ code, domain, sender, text }: CodeMessage): Promise<void> {
  const previous = await getPending();
  if (previous?.code === code && Date.now() - previous.receivedAt < DUPLICATE_MS) return;

  const pending: PendingCode = { code, sender, text, receivedAt: Date.now(), tabs: await recentTabs() };
  if (domain) pending.domain = domain;
  await chrome.storage.session.set({ pending });
  await chrome.alarms.create(FORGET_ALARM, { when: pending.receivedAt + KEEP_MS });

  const { copy } = await getSettings();
  const filled = await autofill();
  if (copy === "always" || (copy === "fallback" && !filled)) await copyText(code);
}

async function autofill(): Promise<boolean> {
  const pending = await getPending();
  if (!pending || pending.filledOn || !(await getSettings()).autofill) return false;
  const until = pending.receivedAt + KEEP_MS;

  const tabs = await Promise.all(pending.tabs.map((id) => chrome.tabs.get(id).catch(() => undefined)));
  const sms = `${pending.sender} ${pending.text}`;
  const candidates = tabs
    .filter((tab) => tab !== undefined)
    .map((tab) => ({ id: tab.id!, host: hostOf(tab.url) }))
    .filter(({ host }) => host && (!pending.domain || hostMatchesDomain(host, pending.domain)))
    // Tabs are already ordered by how recently they were used; a site named in the text goes first.
    .sort((a, b) => Number(mentionsSite(sms, b.host)) - Number(mentionsSite(sms, a.host)));

  for (const tab of candidates) {
    const frames = (await scan(tab.id, pending.code, false)).filter(
      // An embedded third party (an ad, say) must not be able to collect codes by showing a field.
      (frame) => siteOf(frame.host) === siteOf(tab.host) || frame.userTouched || mentionsSite(sms, frame.host),
    );
    if (await fillBest(tab.id, frames, pending, false)) return true;
  }
  for (const tab of candidates) {
    await run(tab.id, undefined, (length, end) => globalThis.sms2fa?.watch(length, end), [pending.code.length, until]);
  }
  return false;
}

/** The user asked for it, so any plausible field in the current tab will do. */
async function fillActiveTab(): Promise<boolean> {
  const pending = await getPending();
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!pending || !tab?.id) return false;
  return fillBest(tab.id, await scan(tab.id, pending.code, true), pending, true);
}

type ScannedFrame = FrameReport & { frameId: number };

async function scan(tabId: number, code: string, manual: boolean): Promise<ScannedFrame[]> {
  await chrome.scripting
    .executeScript({ target: { tabId, allFrames: true }, files: ["otp.js"], injectImmediately: true })
    .catch(() => undefined); // browser pages and extension stores cannot be scripted
  const results = await run(tabId, undefined, (length, m) => globalThis.sms2fa?.scan(length, m) ?? null, [
    code.length,
    manual,
  ] as [number, boolean]);
  return results.flatMap(({ frameId, result }) => (result ? { ...result, frameId } : []));
}

async function fillBest(tabId: number, frames: ScannedFrame[], pending: PendingCode, manual: boolean) {
  for (const frame of frames.sort((a, b) => b.score - a.score)) {
    const [outcome] = await run(tabId, frame.frameId, (code, m) => globalThis.sms2fa?.fill(code, m) ?? false, [
      pending.code,
      manual,
    ] as [string, boolean]);
    // No outcome means the page navigated away while being filled: it submitted by itself.
    if (outcome && outcome.result === false) continue;
    await chrome.storage.session.set({ pending: { ...pending, filledOn: frame.host } satisfies PendingCode });
    await showFilled(tabId);
    return true;
  }
  return false;
}

async function run<Args extends unknown[], Result>(
  tabId: number,
  frameId: number | undefined,
  func: (...args: Args) => Result,
  args: Args,
) {
  const target = frameId === undefined ? { tabId, allFrames: true } : { tabId, frameIds: [frameId] };
  return chrome.scripting.executeScript({ target, func, args, injectImmediately: true }).catch(() => []);
}

async function showFilled(tabId: number): Promise<void> {
  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#1a73e8" });
  await chrome.action.setBadgeText({ tabId, text: "✓" });
  setTimeout(() => void chrome.action.setBadgeText({ tabId, text: "" }).catch(() => undefined), 4000);
}

async function getPending(): Promise<PendingCode | undefined> {
  const { pending } = await chrome.storage.session.get<{ pending?: PendingCode }>("pending");
  return pending && Date.now() - pending.receivedAt < KEEP_MS ? pending : undefined;
}

async function getSettings(): Promise<Settings> {
  return chrome.storage.local.get<Settings>({ ...DEFAULT_SETTINGS });
}
