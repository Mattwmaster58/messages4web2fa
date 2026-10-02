export type Browser = "chrome" | "firefox";

export function manifest(browser: Browser, version: string) {
  const messages = ["https://messages.google.com/web/*"];
  const icons = { 16: "icon-16.png", 32: "icon-32.png", 48: "icon-48.png", 128: "icon-128.png" };
  return {
    manifest_version: 3,
    name: "SMS 2FA Autofill",
    description: "Fills in 2FA codes that arrive in Google Messages for web.",
    version,
    homepage_url: "https://github.com/Mattwmaster58/messages4web2fa",
    icons,
    action: { default_popup: "popup.html", default_icon: icons },
    permissions: [
      "alarms",
      "clipboardWrite",
      "scripting",
      "storage",
      "tabs",
      "webNavigation",
      ...(browser === "chrome" ? ["offscreen"] : []),
    ],
    host_permissions: ["<all_urls>"],
    background: browser === "chrome" ? { service_worker: "background.js" } : { scripts: ["background.js"] },
    content_scripts: [
      { matches: messages, js: ["page-hook.js"], run_at: "document_start", world: "MAIN" },
      { matches: messages, js: ["relay.js"], run_at: "document_start" },
    ],
    commands: {
      "fill-code": { suggested_key: { default: "Alt+Shift+2" }, description: "Fill the latest code" },
    },
    ...(browser === "chrome"
      ? { minimum_chrome_version: "120" }
      : {
          browser_specific_settings: {
            gecko: {
              id: "sms-2fa-autofill@mattwmaster58",
              strict_min_version: "128.0",
              data_collection_permissions: { required: ["none"] },
            },
          },
        }),
  };
}
