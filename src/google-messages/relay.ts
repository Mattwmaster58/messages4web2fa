/** Runs on Google Messages. Texts are read here, and only those with a code leave the tab. */
import { extractCode } from "../extract.ts";
import type { CodeMessage } from "../messages.ts";
import { watchConversationList } from "./conversation-list.ts";
import { HOOK_TAG, type HookedNotification } from "./hook-message.ts";

function onText(sender: string, text: string): void {
  if (text.startsWith("You: ")) return;
  const found = extractCode(text);
  if (found) void chrome.runtime.sendMessage({ type: "code", sender, text, ...found } satisfies CodeMessage);
}

window.addEventListener("message", (event: MessageEvent<Partial<HookedNotification> | null>) => {
  if (event.source !== window || event.data?.tag !== HOOK_TAG) return;
  onText(event.data.title ?? "", event.data.body ?? "");
});

watchConversationList(onText);
