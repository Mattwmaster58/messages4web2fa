import type { OffscreenCopyMessage } from "./clipboard.ts";

chrome.runtime.onMessage.addListener((message: OffscreenCopyMessage, _sender, sendResponse) => {
  if (message.type !== "offscreen-copy") return;
  // navigator.clipboard needs focus, which an offscreen page never has.
  const textarea = document.querySelector("textarea")!;
  textarea.value = message.text;
  textarea.select();
  sendResponse(document.execCommand("copy"));
});
