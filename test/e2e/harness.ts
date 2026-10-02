/** Runs the built extension in a real browser against local pages and a stand-in Google Messages. */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { build } from "esbuild";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { fixtures, type Fixture } from "./fixtures.tsx";

export type BrowserName = "chrome" | "firefox";

const EXECUTABLES = {
  chrome: process.env.CHROME_BIN ?? "/usr/bin/chromium",
  firefox: process.env.FIREFOX_BIN ?? "/usr/lib/firefox-nightly/firefox",
};
const here = import.meta.dirname;

export async function startHarness(name: BrowserName) {
  const { server, port } = await serveFixtures();
  const browser = await puppeteer.launch({
    browser: name,
    executablePath: EXECUTABLES[name],
    headless: !process.env.HEADED,
    enableExtensions: true,
    ...(name === "chrome"
      ? { pipe: true }
      : {
          extraPrefsFirefox: { "dom.events.testing.asyncClipboard": true },
        }),
  });
  const { id } = await browser.installExtension(`${here}/../../dist/${name}`);
  const messages = await openMessages(browser);
  const popup = await browser.newPage();
  if (name === "chrome") {
    // Firefox does not let WebDriver open extension pages, so tests that need the popup skip it.
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await browser.defaultBrowserContext().overridePermissions(`http://shop.localhost:${port}`, ["clipboard-read"]);
  }

  return {
    browser,
    messages,
    popup,
    openMessages: (query?: string) => openMessages(browser, query),

    /** Opens a local page in front. `site` becomes the host: "shop" is http://shop.localhost. */
    async open(html: string | Fixture, site = "shop"): Promise<Page> {
      const page = await browser.newPage();
      const query = typeof html === "string" ? { html } : { fixture: String(fixtures.indexOf(html)) };
      await page.goto(pageUrl(port, site, query), { waitUntil: "load" });
      await page.bringToFront();
      return page;
    },
    pageUrl: (html: string, site: string) => pageUrl(port, site, { html }),

    async close() {
      await browser.close();
      server.close();
    },
  };
}

export type Harness = Awaited<ReturnType<typeof startHarness>>;

export async function receiveText(
  messages: Page,
  sender: string,
  text: string,
  via: "list" | "constructor" | "registration" = "list",
): Promise<void> {
  // A string, because these are globals of fake-messages.html.
  const call = via === "list" ? "showInList" : `notify[${JSON.stringify(via)}]`;
  await messages.evaluate(`void ${call}(${JSON.stringify(sender)}, ${JSON.stringify(text)})`);
}

/** What the page holds: its <output> if it has one, otherwise its empty-to-start inputs. */
export function pageValue(page: Page): Promise<string> {
  return page.evaluate(() => {
    const output = document.querySelector("output");
    if (output) return output.textContent;
    const ignored = new Set(["email", "cardnumber"]);
    return [...document.querySelectorAll("input")].filter((i) => !ignored.has(i.name)).map((i) => i.value).join("");
  });
}

let lastCode = 100_000;
/** Every test needs its own code, because repeats are ignored. */
export const newCode = () => String((lastCode += 1009));

async function openMessages(browser: Browser, query = ""): Promise<Page> {
  const body = await readFile(`${here}/fake-messages.html`, "utf8");
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    const isApp = request.url().startsWith("https://messages.google.com/web/conversations");
    void request.respond(isApp ? { status: 200, contentType: "text/html", body } : { status: 404, body: "" });
  });
  await page.goto(`https://messages.google.com/web/conversations${query}`, { waitUntil: "load" });
  return page;
}

function pageUrl(port: number, site: string, query: Record<string, string>): string {
  return `http://${site}.localhost:${port}/?${new URLSearchParams(query)}`;
}

async function serveFixtures() {
  const bundle = await build({
    stdin: {
      contents: `import { createRoot } from "react-dom/client"; import { createElement } from "react";
        import { fixtures } from "./fixtures.tsx";
        createRoot(document.querySelector("main")).render(createElement(fixtures[document.body.dataset.fixture].react));`,
      resolveDir: here,
      loader: "tsx",
    },
    bundle: true,
    write: false,
    jsx: "automatic",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const server = createServer((request, response) => {
    const { pathname, searchParams } = new URL(request.url!, "http://localhost");
    if (pathname === "/react.js") {
      response.setHeader("content-type", "text/javascript").end(bundle.outputFiles[0]!.text);
      return;
    }
    const index = searchParams.get("fixture");
    const fixture: Partial<Fixture> = index ? fixtures[Number(index)]! : { html: searchParams.get("html") ?? "" };
    const script = fixture.react ? `<script src="/react.js"></script>` : `<script>${fixture.script ?? ""}</script>`;
    response
      .setHeader("content-type", "text/html; charset=utf-8")
      .end(`<!doctype html><title>Page</title><body data-fixture="${index ?? ""}"><main>${fixture.html ?? ""}</main>${script}`);
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  return { server, port: (server.address() as AddressInfo).port };
}
