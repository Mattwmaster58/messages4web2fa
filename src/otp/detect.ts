/**
 * Finds the field on a page that wants a 2FA code.
 *
 * Same approach as password managers: collect visible inputs, describe each one by its attributes
 * and labels, then score the description. Split "one box per digit" inputs are scored as a group.
 */

export interface OtpTarget {
  /** One input, or one input per chunk of the code. */
  inputs: HTMLInputElement[];
  score: number;
}

/** Score needed to fill without being asked. */
export const AUTO_THRESHOLD = 50;
/** Score needed when the user explicitly asked for a fill. */
export const MANUAL_THRESHOLD = 20;

const STRONG =
  /\b(otp|totp|otc|2fa|mfa)|one ?time ?(pass|pin|code|pwd)|\b(two|2|multi) ?(factor|step)|(verif\w*|sms|auth\w*|log ?in|sign ?in|security|access|confirm\w*|activation|approvals?|temporary|phone) ?(code|pin|token)|pass ?code|code ?(sms|verif\w*|confirm\w*)|c[óo]digo|codice|code de (v[ée]rification|s[ée]curit[ée]|confirmation)|(best[äa]tigungs|sicherheits|pr[üu]f|verificatie)code|\bkod\b|код|验证码|驗證碼|認証コード|確認コード|인증 ?번호/;
const WEAK = /\bcode|\bpin\b|token|\bdigit|\bchallenge/;
/** Never a 2FA field, whatever else it says. */
const NEVER =
  /\bzip|postal|post ?code|promo|coupon|discount|voucher|\bgift|referr|invit|captcha|\bcvv|\bcvc|\bcsc\b|card ?(number|code|no\b|verif|security|holder)|sort ?code|routing|country|area ?code|tracking|back ?up|\bsku\b|\bssn\b|birth|quantity|\bqty\b|\bsearch/;
/** Not a 2FA field unless it also says something like "verification code". */
const USUALLY_NOT = /phone|mobile|\btel\b|e ?mail|user|password|passwd|\bname\b|address|city|recovery|account|amount/;
/** What the text around a 2FA field says. */
const CONTEXT =
  /(sent|texted|sms|text message|enter|type)[^.]{0,80}\b(code|pin|passcode|otp)\b|\b(code|pin|passcode)\b[^.]{0,60}(sent|texted|expire)|verification code|(two|2)[ -]?(factor|step)|one[ -]?time|\d[ -]?digit/;

const FILLABLE_TYPES = new Set(["text", "tel", "number", "password"]);

export function findOtpTarget(codeLength: number, { manual = false } = {}): OtpTarget | undefined {
  const inputs = collectInputs(document).filter(isFillable);
  const focused = deepActiveElement();
  const targets: OtpTarget[] = [];

  for (const group of findGroups(inputs, codeLength)) {
    const score = scoreGroup(group, focused);
    // Some sites leave their boxes full of placeholder zeros or spaces; only real digits count as typed.
    if (score > 0 && (manual || group.every((i) => !i.value.trim()))) targets.push({ inputs: group, score });
  }
  const grouped = new Set(targets.flatMap((t) => t.inputs));

  for (const input of inputs) {
    if (grouped.has(input)) continue;
    if (input.maxLength >= 0 && input.maxLength < codeLength) continue;
    if (!manual && input.value.trim()) continue;
    let score = scoreSingle(input, focused);
    if (manual && score === 0 && input === focused) score = MANUAL_THRESHOLD;
    if (score > 0) targets.push({ inputs: [input], score });
  }

  const threshold = manual ? MANUAL_THRESHOLD : AUTO_THRESHOLD;
  return targets
    .filter((t) => t.score >= threshold)
    .reduce<OtpTarget | undefined>((a, b) => (a && a.score >= b.score ? a : b), undefined);
}

function scoreSingle(input: HTMLInputElement, focused: Element | null): number {
  const autocomplete = autocompleteTokens(input);
  if (autocomplete.includes("one-time-code")) return 100 + (input === focused ? 10 : 0);
  if (autocomplete.some((t) => /^(cc-|tel|email|username|name|postal|street|address|country|bday)/.test(t))) return 0;

  const own = describe(input);
  if (NEVER.test(own) || looksLikePhoneExample(input.placeholder)) return 0;
  const strong = STRONG.test(own);
  if (!strong && USUALLY_NOT.test(own)) return 0;
  // "Security code" next to a card number is the CVV.
  if (/security ?code/.test(own) && !/verif|sms|otp|one ?time/.test(own) && hasCardFields(input)) return 0;

  const weak = WEAK.test(own);
  const shortField = input.maxLength >= 4 && input.maxLength <= 10;
  if (!strong && !weak && !shortField) return 0;

  let score = strong ? 60 : weak ? 25 : 0;
  if (CONTEXT.test(contextText(input))) score += 30;
  if (shortField) score += 10;
  if (isNumeric(input)) score += 10;
  if (input === focused) score += 10;
  return score;
}

function scoreGroup(group: HTMLInputElement[], focused: Element | null): number {
  if (group.some((i) => autocompleteTokens(i).includes("one-time-code"))) return 110;
  const own = group.map(describe).join(" ");
  if (NEVER.test(own)) return 0;
  const strong = STRONG.test(own);
  if (!strong && USUALLY_NOT.test(own)) return 0;

  let score = 40;
  if (strong) score += 40;
  else if (WEAK.test(own)) score += 20;
  if (CONTEXT.test(contextText(group[0]!))) score += 30;
  if (group.every(isNumeric)) score += 10;
  if (group.some((i) => i === focused)) score += 10;
  return score;
}

/** Runs of equally sized inputs, side by side, that together hold exactly one code. */
function findGroups(inputs: HTMLInputElement[], codeLength: number): HTMLInputElement[][] {
  const groups: HTMLInputElement[][] = [];
  let run: HTMLInputElement[] = [];
  const flush = () => {
    const chunk = codeLength / run.length;
    // The first box often allows the whole code so that pasting works, so only the others must match.
    const fits = run.slice(1).every((i) => i.maxLength === chunk || i.maxLength < 0 || i.maxLength >= codeLength);
    const narrow = run.every((i) => i.getBoundingClientRect().width <= 60 + 40 * chunk);
    if (run.length > 1 && Number.isInteger(chunk) && chunk <= 4 && fits && narrow) groups.push(run);
    run = [];
  };
  for (const input of inputs) {
    const previous = run.at(-1);
    if (previous && !sideBySide(previous, input)) flush();
    run.push(input);
  }
  flush();
  return groups;
}

function sideBySide(a: HTMLInputElement, b: HTMLInputElement): boolean {
  const [ra, rb] = [a.getBoundingClientRect(), b.getBoundingClientRect()];
  return Math.abs(ra.top - rb.top) < 6 && Math.abs(ra.width - rb.width) < 6 && Math.abs(ra.height - rb.height) < 6;
}

function collectInputs(root: Document | ShadowRoot): HTMLInputElement[] {
  const found: HTMLInputElement[] = [];
  for (const element of root.querySelectorAll<HTMLElement>("*")) {
    if (element.localName === "input") found.push(element as HTMLInputElement);
    const shadow = shadowRootOf(element);
    if (shadow) found.push(...collectInputs(shadow));
  }
  return found;
}

/** Content scripts may look inside closed shadow roots; Chrome and Firefox spell it differently. */
function shadowRootOf(element: HTMLElement): ShadowRoot | null {
  if (element.shadowRoot) return element.shadowRoot;
  if (!element.localName.includes("-")) return null;
  const firefox = (element as { openOrClosedShadowRoot?: ShadowRoot | null }).openOrClosedShadowRoot;
  return firefox ?? globalThis.chrome?.dom?.openOrClosedShadowRoot?.(element) ?? null;
}

function deepActiveElement(): Element | null {
  let active = document.activeElement;
  for (;;) {
    const inner = active && shadowRootOf(active as HTMLElement)?.activeElement;
    if (!inner) return active;
    active = inner;
  }
}

function isFillable(input: HTMLInputElement): boolean {
  if (!FILLABLE_TYPES.has(input.type) || input.disabled || input.readOnly) return false;
  const rect = input.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4) return false;
  if (rect.right + scrollX <= 0 || rect.bottom + scrollY <= 0) return false; // parked off screen
  if (!input.checkVisibility({ visibilityProperty: true })) return false;
  // A transparent input drawn over fake boxes is a common design, but it is also what a trap looks
  // like, so it has to declare itself.
  return input.checkVisibility({ opacityProperty: true }) || autocompleteTokens(input).includes("one-time-code");
}

function autocompleteTokens(input: HTMLInputElement): string[] {
  return (input.getAttribute("autocomplete") ?? "").toLowerCase().split(/\s+/);
}

function describe(input: HTMLInputElement): string {
  const root = input.getRootNode() as Document | ShadowRoot;
  const referenced = ["aria-labelledby", "aria-describedby"]
    .flatMap((a) => (input.getAttribute(a) ?? "").split(/\s+/))
    .map((id) => (id ? root.getElementById(id)?.textContent : ""));
  const attributes = ["id", "name", "placeholder", "aria-label", "title", "data-testid", "data-test"].map((a) =>
    input.getAttribute(a),
  );
  const labels = [...(input.labels ?? [])].map((l) => l.textContent);
  return normalize([...attributes, ...labels, ...referenced].filter(Boolean).join(" "));
}

/** "otpCode", "otp_code" and "OTP-code" all become "otp code". */
function normalize(text: string): string {
  return text
    .replace(/([a-z\d])([A-Z])/g, "$1 $2")
    .replace(/[_\-\s]+/g, " ")
    .toLowerCase();
}

/** Visible text near the input: climbs until there is enough to judge. */
function contextText(input: HTMLInputElement): string {
  let node: Element | null = input;
  let text = "";
  for (let i = 0; i < 10 && node && text.length < 120; i++) {
    node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null;
    if (node instanceof HTMLElement) text = node.innerText.trim();
  }
  return text.slice(0, 1000).toLowerCase();
}

function hasCardFields(input: HTMLInputElement): boolean {
  const scope = input.form ?? document;
  return !!scope.querySelector('input[autocomplete^="cc-"], input[name*="card" i], input[id*="card" i]');
}

function isNumeric(input: HTMLInputElement): boolean {
  return (
    input.type === "tel" ||
    input.type === "number" ||
    /numeric|decimal|tel/.test(input.inputMode) ||
    /\\d|0-9/.test(input.pattern)
  );
}

function looksLikePhoneExample(placeholder: string): boolean {
  return placeholder.replace(/\D/g, "").length >= 9;
}
