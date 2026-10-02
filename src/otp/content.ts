/**
 * Injected into a tab's frames by the background script, and only once a code has arrived.
 * The background calls these functions through `globalThis.sms2fa`.
 */
import type { FieldFoundMessage, FrameReport } from "../messages.ts";
import { findOtpTarget } from "./detect.ts";
import { fillCode, flash } from "./fill.ts";

const POLL_MS = 500;
let watcher: ReturnType<typeof setInterval> | undefined;

const api = {
  /** Reports the best field in this frame, or null. */
  scan(codeLength: number, manual: boolean): FrameReport | null {
    const target = findOtpTarget(codeLength, { manual });
    if (!target) return null;
    return {
      score: target.score,
      host: location.hostname,
      userTouched: navigator.userActivation?.hasBeenActive ?? false,
    };
  },

  /** Tells the background script when a field shows up. Polls because fields are often revealed by CSS alone. */
  watch(codeLength: number, until: number): void {
    clearInterval(watcher);
    watcher = setInterval(() => {
      if (Date.now() > until) return clearInterval(watcher);
      if (!findOtpTarget(codeLength)) return;
      clearInterval(watcher);
      void chrome.runtime.sendMessage({ type: "field-found" } satisfies FieldFoundMessage);
    }, POLL_MS);
  },

  async fill(code: string, manual: boolean): Promise<boolean> {
    clearInterval(watcher);
    const target = findOtpTarget(code.length, { manual });
    if (!target) return false;
    const filled = await fillCode(target.inputs, code);
    if (filled) flash(target.inputs);
    return filled;
  },
};

export type OtpApi = typeof api;

declare global {
  var sms2fa: OtpApi | undefined;
}

globalThis.sms2fa ??= api;
