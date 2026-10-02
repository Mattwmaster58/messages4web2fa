/** Finds the 2FA code in an SMS. Pure: no DOM, no extension APIs. */

export interface ExtractedCode {
  code: string;
  /** Set when the SMS names its site using the WebOTP format: `@example.com #123456`. */
  domain?: string;
}

/** Words that mean "this message is about a code", in any position. */
const KEYWORD =
  /code|\botp\b|\bpins?\b|\btan\b|\b2fa\b|one[- ]?time|verif|authenticat|c[óo]dig|codice|\bkod\b|\bkode\b|koodi|код|验证码|驗證碼|校验码|認証|確認コード|コード|인증/iu;

/** Codes for things other than proving who you are. */
const OTHER_CODE =
  /\b(promo|coupon|discount|voucher|gift|referral|zip|postal|area|qr)\w*[- ]?(code|card)|% ?off\b|\bat checkout\b|\bcode at\b/i;
const AUTH_WORD =
  /verif|authenticat|passcode|\botp\b|one[- ]?time|\b2fa\b|log[- ]?in|sign[- ]?in|security code|do not share|don'?t share|never share/i;

const LINK_BEFORE =
  /(code|passcode|password|otp|pins?|tan|c[óo]dig\w*|codice|kod|kode|koodi|код\S*|验证码|驗證碼|校验码|コード|인증번호)[^.!?\n\d]{0,30}$/iu;
const LINK_AFTER =
  /^[^.!?\n\d]{0,45}(code|passcode|password|otp\b|pin\b|tan\b|c[óo]dig|codice|kod\b|код|验证码|驗證碼|コード|인증)/iu;

/** Digits right after these are an account, a phone number or money. */
const NOT_A_CODE_BEFORE =
  /((end(s|ing)?( in| with)?|acct\.?|account|card|a\/c|last (4|four)( digits)?|no\.|call|dial|text|(stop|help|yes|no|reply|send|sms) to|order|ref(erence)?|ticket|invoice)[\s:#]*|[$€£₹¥]\s?|(usd|eur|gbp|inr|rs\.?)\s?|[*•]+|\bx+|\.{2,}|\+)$/i;
const MONEY_AFTER = /^([.,]\d|\s?(usd|eur|gbp|inr|dollars|%))/i;

interface Candidate {
  code: string;
  score: number;
}

// Digits touching any of these are part of something longer: a phone number, date or price.
const EDGE_BEFORE = String.raw`(?<![\p{Script=Latin}\d/#@]|\d[-. ()]{1,2})`;
const EDGE_AFTER = String.raw`(?![\p{Script=Latin}\d/]|[-.]\d| \d{3})`;
const NUMERIC = new RegExp(
  `${EDGE_BEFORE}(?:(?<prefix>[A-Z]{1,4}-)?(?<plain>\\d{4,10})|(?<a>\\d{3})[- ](?<b>\\d{3})|(?<c>\\d{4})[- ](?<d>\\d{4}))${EDGE_AFTER}`,
  "gu",
);
const ALPHANUMERIC = /(?<![\w-])(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]{3,10}(?:-[A-Z0-9]{3,5})?(?![\w-])/g;

export function extractCode(message: string): ExtractedCode | undefined {
  // Origin-bound codes are machine readable, so trust them over any guess.
  const bound = /^@([a-z0-9-]+(?:\.[a-z0-9-]+)+)\s+#([^\s#]{4,12})(?:\s|$)/im.exec(message);
  if (bound?.[1] && bound[2]) return { code: bound[2], domain: bound[1].toLowerCase() };

  if (!KEYWORD.test(message)) return undefined;
  if (OTHER_CODE.test(message) && !AUTH_WORD.test(message)) return undefined;

  const text = message.replace(/https?:\/\/\S+|\b[\w-]+(?:\.[\w-]+)+\/\S*/gi, (url) => " ".repeat(url.length));
  const candidates: Candidate[] = [];

  for (const m of text.matchAll(NUMERIC)) {
    const g = m.groups!;
    const code = g.plain ?? (g.a ? g.a + g.b : g.c! + g.d!);
    const { linked, near, excluded } = context(text, m.index, m[0].length);
    if (excluded) continue;
    const year = /^(19|20)\d\d$/.test(code);
    const lengthScore = code.length === 6 ? 2 : code.length <= 8 ? 1 : 0;
    candidates.push({ code, score: linked * 5 + near * 2 + lengthScore + (g.prefix ? 4 : 0) - (year ? 3 : 0) });
  }
  for (const m of text.matchAll(ALPHANUMERIC)) {
    if (/^[A-Z]{1,4}-\d{4,}$/.test(m[0])) continue; // "G-123456", handled above
    const { linked, excluded } = context(text, m.index, m[0].length);
    // Order numbers and flight numbers look the same, so the message has to say it is the code.
    if (linked && !excluded) candidates.push({ code: m[0], score: 5 });
  }

  const best = candidates.reduce<Candidate | undefined>((a, b) => (a && a.score >= b.score ? a : b), undefined);
  return best && best.score >= 3 ? { code: best.code } : undefined;
}

function context(text: string, index: number, length: number) {
  const before = text.slice(Math.max(0, index - 80), index);
  const after = text.slice(index + length, index + length + 80);
  return {
    linked: Number(LINK_BEFORE.test(before) || LINK_AFTER.test(after)),
    near: Number(KEYWORD.test(before) || KEYWORD.test(after)),
    excluded: NOT_A_CODE_BEFORE.test(before) || MONEY_AFTER.test(after),
  };
}
