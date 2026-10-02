import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import { fixtures } from "./fixtures.tsx";
import { newCode, pageValue, receiveText, startHarness, type BrowserName, type Harness } from "./harness.ts";

const OTP = `<input name="otp">`;
/** Long enough for a wrong fill to have happened. */
const SETTLE_MS = 800;
const settle = () => new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
const FILL = { timeout: 5000, interval: 50 };

const browsers = (process.env.BROWSERS?.split(",") ?? ["chrome", "firefox"]) as BrowserName[];

describe.each(browsers)("%s", (name) => {
  let h: Harness;
  beforeAll(async () => void (h = await startHarness(name)), 60_000);
  afterAll(() => h?.close());
  afterEach(async () => {
    for (const page of await h.browser.pages()) if (page.url().includes(".localhost")) await page.close();
  });

  describe("forms", () => {
    test.each(fixtures)("$name", async (fixture) => {
      const code = fixture.code ?? newCode();
      const expected = fixture.expected ?? code;
      const page = await h.open(fixture);
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      if (fixture.expected !== undefined) await settle();
      await expect.poll(() => pageValue(page), FILL).toBe(expected);
    });
  });

  describe("receiving", () => {
    test.each(["constructor", "registration"] as const)("notification through the %s", async (via) => {
      const code = newCode();
      const page = await h.open(OTP);
      await receiveText(h.messages, "72975", `Your code is ${code}`, via);
      await expect.poll(() => pageValue(page), FILL).toBe(code);
    });

    test("first text from a new sender", async () => {
      const code = newCode();
      const page = await h.open(OTP);
      await receiveText(h.messages, `new-${code}`, `Your code is ${code}`);
      await expect.poll(() => pageValue(page), FILL).toBe(code);
    });

    test("old texts are ignored when the list loads or scrolls", async () => {
      const page = await h.open(OTP);
      const messages = await h.openMessages(); // has an old unread code in it
      await messages.evaluate(`showInList("Old", "Your code is 000002", { age: "3 wk", append: true })`);
      await page.bringToFront();
      await settle();
      expect(await pageValue(page)).toBe("");
      await messages.close();
    });

    test("Messages opened just after the code arrived", async () => {
      const code = newCode();
      const page = await h.open(OTP);
      const messages = await h.openMessages("?empty");
      await receiveText(messages, "72975", `Your code is ${code}`);
      await expect.poll(() => pageValue(page), FILL).toBe(code);
      await messages.close();
    });
  });

  describe("choosing where to fill", () => {
    test("the tab used before switching to Messages", async () => {
      const code = newCode();
      const page = await h.open(OTP);
      await h.messages.bringToFront();
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await expect.poll(() => pageValue(page), FILL).toBe(code);
    });

    test("the site named in the text wins over the focused tab", async () => {
      const code = newCode();
      const bank = await h.open(OTP, "examplebank");
      const shop = await h.open(OTP, "shop");
      await receiveText(h.messages, "72975", `Your Example Bank code is ${code}`);
      await expect.poll(() => pageValue(bank), FILL).toBe(code);
      expect(await pageValue(shop)).toBe("");
    });

    test("a code bound to a domain is not filled elsewhere", async () => {
      const code = newCode();
      const page = await h.open(OTP);
      await receiveText(h.messages, "72975", `Your code is ${code}.\n\n@example.com #${code}`);
      await settle();
      expect(await pageValue(page)).toBe("");
    });

    test("a tab opened after the code arrived gets nothing", async () => {
      const code = newCode();
      await h.open("<p>No field here</p>");
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await settle();
      const later = await h.open(OTP, "phish");
      await settle();
      expect(await pageValue(later)).toBe("");
    });

    test("the next page in the same tab", async () => {
      const code = newCode();
      const page = await h.open("<p>Sending...</p>");
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await settle();
      await page.goto(h.pageUrl(OTP, "shop"));
      await expect.poll(() => pageValue(page), FILL).toBe(code);
    });

    test.each([
      ["same site", "shop", true],
      ["another site", "ads", false],
    ])("iframe from %s", async (_, site, filled) => {
      const code = newCode();
      const src = h.pageUrl(OTP, site).replaceAll("&", "&amp;").replaceAll('"', "&quot;");
      const page = await h.open(`<iframe src="${src}"></iframe>`);
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await settle();
      const frame = page.frames().find((f) => f !== page.mainFrame())!;
      const value = () => frame.evaluate(() => document.querySelector("input")!.value);
      await expect.poll(value, FILL).toBe(filled ? code : "");
    });
  });

  describe.skipIf(name === "firefox")("on request", () => {
    const fill = () => h.popup.evaluate(() => chrome.runtime.sendMessage({ type: "fill" }));

    test("replaces what is there, and does not need autofill", async () => {
      const code = newCode();
      await h.popup.evaluate(() => chrome.storage.local.set({ autofill: false }));
      const page = await h.open(OTP);
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await settle();
      expect(await pageValue(page)).toBe("");
      await page.type("input", "99");
      expect(await fill()).toBe(true);
      expect(await pageValue(page)).toBe(code);
      await h.popup.evaluate(() => chrome.storage.local.set({ autofill: true }));
    });

    test("fills the focused field when nothing marks it as a 2FA field", async () => {
      const code = newCode();
      const page = await h.open(`<input id="first"><input id="x1">`);
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await settle();
      expect(await fill()).toBe(false);
      await page.focus("#x1");
      expect(await fill()).toBe(true);
      expect(await page.$eval("#x1", (input) => (input as HTMLInputElement).value)).toBe(code);
    });

    test("the popup shows the latest code", async () => {
      const code = newCode();
      await receiveText(h.messages, "72975", `Your code is ${code}`);
      await expect.poll(() => h.popup.$eval("#code", (e) => e.textContent), FILL).toBe(code);
    });
  });

  test("copies a code that could not be filled, and only then", async () => {
    const [unfilled, filled] = [newCode(), newCode()];
    const page = await h.open("<p>No field here</p>");
    const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await receiveText(h.messages, "72975", `Your code is ${unfilled}`);
    await expect.poll(clipboard, FILL).toBe(unfilled);

    const form = await h.open(OTP);
    await receiveText(h.messages, "72975", `Your code is ${filled}`);
    await expect.poll(() => pageValue(form), FILL).toBe(filled);
    await settle();
    await page.bringToFront();
    expect(await clipboard()).toBe(unfilled);
  });
});
