/** Remembers which tabs the user was on, because that is where a code was probably requested. */
import { MESSAGES_ORIGIN } from "./messages.ts";

const RECENT_MS = 5 * 60_000;

/** When each tab was last in front, by tab id. */
type LastSeen = Record<string, number>;

let updates: Promise<unknown> = Promise.resolve();

export function trackTabs(): void {
  // Marks whatever is in front now, and whatever just stopped being in front.
  const touch = () => {
    updates = updates.then(async () => {
      const seen = await getSeen();
      const { front = [] } = await chrome.storage.session.get<{ front?: number[] }>("front");
      const active = (await chrome.tabs.query({ active: true })).flatMap((tab) => tab.id ?? []);
      const now = Date.now();
      for (const id of [...front, ...active]) seen[id] = now;
      const recent = Object.entries(seen).filter(([, at]) => now - at < RECENT_MS);
      await chrome.storage.session.set({ front: active, seen: Object.fromEntries(recent) });
    });
    updates = updates.catch(() => undefined);
  };
  chrome.tabs.onActivated.addListener(touch);
  chrome.windows.onFocusChanged.addListener(touch);
  chrome.runtime.onStartup.addListener(touch);
  chrome.runtime.onInstalled.addListener(touch);
}

/** Tabs that may receive a code arriving now: the focused one first, then others by last use. */
export async function recentTabs(): Promise<number[]> {
  await updates;
  const now = Date.now();
  const seen = await getSeen();
  const focused = (await chrome.windows.getLastFocused().catch(() => undefined))?.id;
  const rank = (tab: chrome.tabs.Tab) => {
    if (tab.active) return tab.windowId === focused ? Infinity : now;
    return seen[tab.id!] ?? 0;
  };
  return (await chrome.tabs.query({}))
    .filter((tab) => tab.id !== undefined && !tab.url?.startsWith(`${MESSAGES_ORIGIN}/`))
    .filter((tab) => now - rank(tab) < RECENT_MS)
    .sort((a, b) => rank(b) - rank(a) || 0)
    .map((tab) => tab.id!);
}

async function getSeen(): Promise<LastSeen> {
  const { seen } = await chrome.storage.session.get<{ seen?: LastSeen }>("seen");
  return seen ?? {};
}
