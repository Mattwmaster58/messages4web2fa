/**
 * Compact versions of 2FA forms. Each is only what the extension can see: the markup and the event
 * handling, without the styling.
 *
 * To add one: copy the inputs, labels and heading from the real page into `html`, and put any
 * script the inputs depend on in `script`. The test sends a code and expects the page to end up
 * holding it: in <output> if there is one, otherwise in the inputs themselves.
 */
import { OTPInput } from "input-otp";
import { useState, type ReactElement } from "react";
import ReactOtpInput from "react-otp-input";

export interface Fixture {
  name: string;
  html?: string;
  script?: string;
  react?: () => ReactElement;
  /** Defaults to 6 digits. */
  code?: string;
  /** What the page should hold afterwards. Defaults to the code; "" means it must not be filled. */
  expected?: string;
}

const boxes = (n: number, attributes: string) => `<input ${attributes} style="width:40px">`.repeat(n);
const SENT = "<h1>Check your phone</h1><p>Enter the code we sent to (•••) •••-1234</p>";

/** Boxes that move focus on input, handle one digit each, and keep the result in <output>. */
const advanceOnInput = `
  const inputs = [...document.querySelectorAll("input")];
  inputs.forEach((el, i) => el.addEventListener("input", () => {
    el.value = el.value.replace(/\\D/g, "").slice(-1);
    if (el.value) inputs[i + 1]?.focus();
    document.querySelector("output").textContent = inputs.map((x) => x.value).join("");
  }));`;

export const fixtures: Fixture[] = [
  // One field
  { name: "autocomplete=one-time-code", html: `<input autocomplete="one-time-code">` },
  { name: "named otp", html: `<input name="otpCode" type="text">` },
  { name: "label only", html: `<label>Verification code <input type="text"></label>` },
  { name: "vague name, explained by the page", html: `${SENT}<input name="code" type="text">` },
  { name: "no name at all, explained by the page", html: `${SENT}<input type="tel" maxlength="6">` },
  { name: "password type", html: `<label for="p">One-time passcode</label><input id="p" type="password">` },
  { name: "number type with leading zero", html: `<input type="number" name="verification_code">`, code: "012345" },
  { name: "8 digits", html: `<input name="otp" maxlength="8">`, code: "48291037" },
  { name: "letters and digits", html: `<label>Security code <input></label>`, code: "7KX92B" },
  { name: "next to other fields", html: `<input name="email" value="me@example.com"><input name="phone"><input name="smsCode">` },
  {
    name: "formats itself as 123-456",
    html: `<input autocomplete="one-time-code"><output></output>`,
    script: `document.querySelector("input").addEventListener("input", (e) => {
      const d = e.target.value.replace(/\\D/g, ""); e.target.value = d.slice(0, 3) + "-" + d.slice(3);
      document.querySelector("output").textContent = d; });`,
  },
  {
    name: "appears after the code arrives",
    html: `<div style="display:none">${SENT}<input name="code"></div>`,
    script: `setTimeout(() => document.querySelector("div").style.display = "", 1500)`,
  },
  {
    name: "closed shadow root",
    html: `<otp-field></otp-field><output></output>`,
    script: `const root = document.querySelector("otp-field").attachShadow({ mode: "closed" });
      root.innerHTML = '<label>Verification code <input></label>';
      root.querySelector("input").addEventListener("input", (e) => document.querySelector("output").textContent = e.target.value);`,
  },
  {
    name: "submits itself on the last digit",
    html: `<form><input name="otp"></form><output></output>`,
    script: `document.querySelector("input").addEventListener("input", (e) => { if (e.target.value.length === 6) {
      document.querySelector("output").textContent += e.target.value; document.querySelector("form").remove(); } });`,
  },

  // One field per digit
  { name: "plain boxes", html: SENT + boxes(6, `maxlength="1" inputmode="numeric"`) },
  { name: "unexplained boxes", html: boxes(6, `maxlength="1" type="tel"`) },
  { name: "4 boxes", html: SENT + boxes(4, `maxlength="1"`), code: "7391" },
  { name: "2 boxes of 3", html: SENT + boxes(2, `maxlength="3"`) },
  { name: "boxes that advance on input", html: `${SENT}${boxes(6, `maxlength="1"`)}<output></output>`, script: advanceOnInput },
  {
    name: "first box takes the whole code",
    html: `${SENT}<input autocomplete="one-time-code" maxlength="6" style="width:40px">${boxes(5, `maxlength="1"`)}`,
  },
  {
    name: "boxes that handle keydown",
    html: `${SENT}${boxes(6, "")}<output></output>`,
    script: `const inputs = [...document.querySelectorAll("input")];
      inputs.forEach((el, i) => el.addEventListener("keydown", (e) => { e.preventDefault();
        if (e.keyCode < 48 || e.keyCode > 57) return;
        el.value = String.fromCharCode(e.keyCode); inputs[i + 1]?.focus();
        document.querySelector("output").textContent = inputs.map((x) => x.value).join(""); }));`,
  },
  {
    name: "boxes that only accept a paste",
    html: `${SENT}${boxes(6, `maxlength="1"`)}<output></output>`,
    script: `const inputs = [...document.querySelectorAll("input")];
      inputs.forEach((el) => { el.addEventListener("input", () => (el.value = ""));
        el.addEventListener("paste", (e) => { e.preventDefault();
          const text = e.clipboardData.getData("text"); inputs.forEach((x, i) => (x.value = text[i]));
          document.querySelector("output").textContent = text; }); });`,
  },

  // Libraries
  {
    name: "React controlled input",
    react: function Controlled() {
      const [value, setValue] = useState("");
      return (<><input name="otp" value={value} onChange={(e) => setValue(e.target.value)} /><output>{value}</output></>);
    },
  },
  {
    name: "react-otp-input",
    react: function Library() {
      const [value, setValue] = useState("");
      return (<><ReactOtpInput value={value} onChange={setValue} numInputs={6} renderInput={(props) => <input {...props} />} /><output>{value}</output></>);
    },
  },
  {
    name: "input-otp",
    react: function Library() {
      const [value, setValue] = useState("");
      const slots = ({ slots }: { slots: { char: string | null }[] }) => <>{slots.map((s, i) => <b key={i}>{s.char ?? "_"}</b>)}</>;
      return (<><OTPInput maxLength={6} value={value} onChange={setValue} render={slots} /><output>{value}</output></>);
    },
  },

  // Must be left alone
  { name: "phone number", html: `<p>We'll text you a code</p><label>Phone number <input type="tel"></label>`, expected: "" },
  { name: "unlabelled phone number", html: `<p>We'll text you a verification code</p><input type="tel" placeholder="(555) 555-5555">`, expected: "" },
  { name: "ZIP code", html: `<label>ZIP code <input maxlength="10" inputmode="numeric"></label>`, expected: "" },
  { name: "promo code", html: `<label>Promo code <input name="code"></label>`, expected: "" },
  { name: "card security code", html: `<input name="cardnumber"><label>Security code <input maxlength="8" name="sec"></label>`, expected: "" },
  { name: "search box", html: `${SENT}<input type="text" name="search" placeholder="Search">`, expected: "" },
  { name: "hidden field", html: `<input name="otp" style="opacity:0">`, expected: "" },
  { name: "already typed in", html: `<input name="otp" value="99">`, expected: "99" },
];
