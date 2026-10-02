/** Copying from the background: Firefox has a page there, Chrome has a worker and needs an offscreen page. */

export async function copyText(text: string): Promise<void> {
  if (typeof document !== "undefined") return navigator.clipboard.writeText(text);
  await chrome.offscreen.createDocument({
    url: "offscreen.html",
    reasons: [chrome.offscreen.Reason.CLIPBOARD],
    justification: "Copy a 2FA code that could not be filled in",
  });
  try {
    await chrome.runtime.sendMessage({ type: "offscreen-copy", text } satisfies OffscreenCopyMessage);
  } finally {
    await chrome.offscreen.closeDocument();
  }
}

export interface OffscreenCopyMessage {
  type: "offscreen-copy";
  text: string;
}
