# SMS 2FA Autofill

Fills in 2FA codes texted to you, using [Google Messages for web](https://messages.google.com/web).

- **Build:** run `pnpm install`, then `pnpm build`.
- **Chrome:** open `chrome://extensions`, turn on Developer mode, click "Load unpacked" and pick `dist/chrome`.
- **Firefox:** open `about:debugging`, click "Load Temporary Add-on" and pick `dist/firefox/manifest.json`. It's removed when Firefox restarts.
- **Use:** keep Messages open in a tab, and reload it after installing. Codes fill in on the page you're signing in to.
- **If a code isn't filled:** it's copied instead. You can also fill it from the popup or with Alt+Shift+2.
- **Privacy:** codes stay in memory for 60 seconds and are never written to disk. Only tabs you used in the last 5 minutes are filled automatically.
- **Test:** run `pnpm test`.
- **License:** MIT
