import { DEFAULT_SETTINGS, MESSAGES_ORIGIN, type FillMessage, type PendingCode, type Settings } from "./messages.ts";

const ALL_SITES = { origins: ["<all_urls>"] };
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const status = $("status");
const autofill = $<HTMLInputElement>("autofill");
const copy = $<HTMLSelectElement>("copy");

async function render(): Promise<void> {
  const [{ pending }, settings, messagesTabs, allowed] = await Promise.all([
    chrome.storage.session.get<{ pending?: PendingCode }>("pending"),
    chrome.storage.local.get<Settings>({ ...DEFAULT_SETTINGS }),
    chrome.tabs.query({ url: `${MESSAGES_ORIGIN}/*` }),
    chrome.permissions.contains(ALL_SITES),
  ]);
  $("latest").hidden = !pending;
  $("code").textContent = pending?.code ?? "";
  $("from").textContent = pending ? pending.sender + (pending.filledOn ? `, filled on ${pending.filledOn}` : "") : "";
  $("no-code").hidden = !!pending || !messagesTabs.length;
  $("no-messages").hidden = messagesTabs.length > 0;
  $("no-access").hidden = allowed;
  autofill.checked = settings.autofill;
  copy.value = settings.copy;
}

$("fill").addEventListener("click", async () => {
  const filled = await chrome.runtime.sendMessage({ type: "fill" } satisfies FillMessage);
  if (filled) window.close();
  else status.textContent = "No field found. Click into it, then try again.";
});
$("copy-code").addEventListener("click", async () => {
  await navigator.clipboard.writeText($("code").textContent);
  status.textContent = "Copied";
});
$("open-messages").addEventListener("click", () => {
  void chrome.tabs.create({ url: `${MESSAGES_ORIGIN}/web/conversations` });
});
$("grant").addEventListener("click", async () => {
  await chrome.permissions.request(ALL_SITES);
  await render();
});
autofill.addEventListener("change", () => void chrome.storage.local.set({ autofill: autofill.checked }));
copy.addEventListener("change", () => void chrome.storage.local.set({ copy: copy.value }));
chrome.storage.onChanged.addListener(() => void render());

void render();
