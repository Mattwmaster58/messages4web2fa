/** page-hook.ts (page world) -> relay.ts (extension world), through window.postMessage. */
export const HOOK_TAG = "sms-2fa-autofill:notification";

export interface HookedNotification {
  tag: typeof HOOK_TAG;
  title: string;
  body: string;
}
