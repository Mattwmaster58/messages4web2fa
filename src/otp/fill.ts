/** Types a code into the fields found by detect.ts, and checks that the page accepted it. */

export async function fillCode(inputs: HTMLInputElement[], code: string): Promise<boolean> {
  await typeInto(inputs, code);
  if (await accepted(inputs, code)) return true;
  // Some split inputs only spread a code across their boxes when it is pasted.
  pasteInto(inputs[0]!, code);
  return accepted(inputs, code);
}

async function typeInto(inputs: HTMLInputElement[], code: string): Promise<void> {
  const chunk = code.length / inputs.length;
  for (const [index, input] of inputs.entries()) {
    const text = code.slice(index * chunk, (index + 1) * chunk);
    const key = text.at(-1)!;
    input.focus();
    // A page that handles keydown itself (and cancels it) sets the value and moves on by itself.
    const proceed = input.dispatchEvent(keyEvent("keydown", key));
    if (proceed) {
      setValue(input, text);
      input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }));
    }
    input.dispatchEvent(keyEvent("keyup", key));
    // Let frameworks render before the next box: many track the active box in state.
    await nextTask();
  }
  for (const input of inputs) input.dispatchEvent(new Event("change", { bubbles: true }));
  await nextTask();
}

function pasteInto(input: HTMLInputElement, code: string): void {
  input.focus();
  input.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, composed: true, ...pasteData(code) }));
}

function pasteData(code: string): ClipboardEventInit {
  // Firefox hides a DataTransfer made by an extension from the page, but can create one itself.
  if (navigator.userAgent.includes("Firefox/")) return { dataType: "text/plain", data: code } as ClipboardEventInit;
  const clipboardData = new DataTransfer();
  clipboardData.setData("text/plain", code);
  return { clipboardData };
}

async function accepted(inputs: HTMLInputElement[], code: string): Promise<boolean> {
  for (let i = 0; i < 5; i++) {
    // Pages often submit on the last digit and take the form away. That is success too.
    if (inputs.some((input) => !input.isConnected)) return true;
    // Compare only letters and digits, because some fields format the code as "123-456".
    if (inputs.map((input) => input.value).join("").replace(/[^\p{L}\d]/gu, "") === code.replace(/-/g, "")) return true;
    await nextTask();
  }
  return false;
}

/** Uses the native setter so that React and similar see the change. */
function setValue(input: HTMLInputElement, value: string): void {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
}

function keyEvent(type: string, key: string): KeyboardEvent {
  const keyCode = key.toUpperCase().charCodeAt(0);
  const code = /\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`;
  // keyCode and which are deprecated but still read by older inputs.
  const init = { key, code, keyCode, which: keyCode, bubbles: true, cancelable: true, composed: true };
  return new KeyboardEvent(type, init);
}

/** A macrotask that, unlike setTimeout, is not slowed down in background tabs. */
function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

export function flash(inputs: HTMLInputElement[]): void {
  for (const input of inputs) {
    input.animate([{ boxShadow: "0 0 0 3px #1a73e8" }, { boxShadow: "0 0 0 3px transparent" }], 900);
  }
}
