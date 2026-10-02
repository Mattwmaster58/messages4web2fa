/**
 * Runs inside the Google Messages page itself (world: MAIN), before its scripts.
 *
 * The app shows notifications in two ways: `new Notification()`, and `registration.showNotification()`
 * for conversations you can reply to. This observes both and passes them on unchanged.
 */
import { HOOK_TAG, type HookedNotification } from "./hook-message.ts";

function report(title: unknown, options: NotificationOptions | undefined): void {
  try {
    const message: HookedNotification = { tag: HOOK_TAG, title: String(title), body: String(options?.body ?? "") };
    window.postMessage(message, location.origin);
  } catch {
    // Never let a problem here break the user's notifications.
  }
}

window.Notification = new Proxy(window.Notification, {
  construct(target, args: [string, NotificationOptions?], newTarget) {
    report(...args);
    return Reflect.construct(target, args, newTarget) as Notification;
  },
});

const registration = ServiceWorkerRegistration.prototype;
registration.showNotification = new Proxy(registration.showNotification, {
  apply(target, thisArg, args: [string, NotificationOptions?]) {
    report(...args);
    return Reflect.apply(target, thisArg, args);
  },
});
