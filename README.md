# SMS 2FA Autofill

A browser extension for Chrome and Firefox that fills in 2FA codes texted to you, using
[Google Messages for web](https://messages.google.com/web). Keep Messages open in a tab. When a code
arrives, it is typed into the page you were signing in to.

## Install

```sh
pnpm install
pnpm build
```

- **Chrome**: open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `dist/chrome`.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, choose "Load Temporary Add-on" and pick
  `dist/firefox/manifest.json`. This lasts until Firefox restarts. To keep it, use Nightly or Developer
  Edition, set `xpinstall.signatures.required` to `false` in `about:config`, and install
  `(cd dist/firefox && zip -r ../firefox.xpi .)`.

Reload any open Messages tab afterwards.

If a code is not filled, it is copied instead. The popup shows the latest code for 60 seconds, and can
fill or copy it. Alt+Shift+2 fills it into the current page.

## How it works

1. **Reading texts** (`src/google-messages`). Two sources, because neither is enough alone:
   - Notifications, by wrapping `new Notification()` and `registration.showNotification()`. The app
     shows none while you are looking at it, and leaves the text out if "Message preview" is off.
   - The conversation list, which holds the full text of each latest message.
2. **Finding the code** (`src/extract.ts`). This happens inside the Messages tab. Texts without a code
   never leave it.
3. **Choosing the page** (`src/background.ts`, `src/tabs.ts`). See the rules below.
4. **Finding the field** (`src/otp/detect.ts`). Inputs are scored by their attributes, labels and
   surrounding text, the way password managers do it. Boxes for single digits are scored as a group.
5. **Filling** (`src/otp/fill.ts`). Types into the field, checks that the page kept the value, and tries
   a paste if it did not. It does not press the submit button.

Nothing runs on ordinary pages until a code arrives.

### Which pages can get a code

- Only tabs you had in front during the 5 minutes before the code arrived. A page opened afterwards gets
  nothing. If the field is not there yet, the extension waits until the code expires.
- A site named in the text goes first, then the most recently used tab.
- Codes bound to a domain (`@example.com #123456`) are only filled on that domain.
- An iframe from another site is skipped unless you have interacted with it or the text names it.

Filling from the popup or shortcut skips these rules, because you chose the page.

The latest code is kept in memory for 60 seconds and never written to disk.

## Tests

```sh
pnpm test       # everything
pnpm test:unit  # finding codes in texts
pnpm test:e2e   # the built extension, in headless Chromium and Firefox
```

Set `BROWSERS=chrome` or `BROWSERS=firefox` to run one browser, `HEADED=1` to watch (this uses your real
clipboard), and `CHROME_BIN` or `FIREFOX_BIN` if yours are somewhere else. `CHROME_BIN` must be Chromium
or another build that allows installing unpacked extensions.

To add a 2FA form that is not handled, add an entry to `test/e2e/fixtures.tsx`. To add a text, add a line
to `test/unit/extract.test.ts`.

## License

MIT
