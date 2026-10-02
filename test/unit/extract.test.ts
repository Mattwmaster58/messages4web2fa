import { describe, expect, test } from "vitest";
import { extractCode } from "../../src/extract.ts";

const codes: [sms: string, code: string][] = [
  ["Your verification code is 123456", "123456"],
  ["123456 is your Example verification code.", "123456"],
  ["G-482913 is your Google verification code.", "482913"],
  ["FB-48291 is your Facebook confirmation code", "48291"],
  ["Your WhatsApp code: 123-456\nDon't share this code with others", "123456"],
  ["Your code is 123 456. It expires in 10 minutes.", "123456"],
  ["Use 7391 to log in. This one-time code expires in 5 min.", "7391"],
  ["Chase: DON'T share. Use code 48291037 to confirm you're signing in. We'll NEVER call to ask for this code. Call 1-800-935-9935 if you didn't request it.", "48291037"],
  ["One-time passcode for card ending in 4242: 918273. Amount $1,024.50 at SHOP.", "918273"],
  ["Your account ending 1234 requested a code. Your security code is 998877.", "998877"],
  ["<#> Your OTP is 556677 FA+9qCX9VSu", "556677"],
  ["Your PIN: 20261. Valid until 12/27/2026.", "20261"],
  ["2FA code 004512 (requested 2026-12-26 10:42)", "004512"],
  ["Your Example login code is 7KX92B", "7KX92B"],
  ["Enter ABC-123 as your verification code", "ABC-123"],
  ["Your CODE is 445566", "445566"],
  ["Text STOP to 73981 to opt out. Your code is 314159", "314159"],
  ["Tu código de verificación es 654321", "654321"],
  ["Votre code de vérification est 246810", "246810"],
  ["Ihr Bestätigungscode lautet: 135790", "135790"],
  ["【Example】验证码：889900，5分钟内有效", "889900"],
  ["認証コード：112233", "112233"],
  ["[Example] 인증번호 334455를 입력해주세요", "334455"],
  ["Ваш код: 778899", "778899"],
  ["Verify at https://example.com/v/998811?code=111111 or enter code 222222", "222222"],
  ["Your code is 2026", "2026"],
];

const notCodes = [
  "Chase Mobile\nThat command isn't valid. Reply STOP to stop text alerts or HELP for more info.\nReview your accounts on chase.com/mobile or in the app.",
  "New message",
  "Running late, see you at 1830",
  "Can you send me the code?",
  "Use code SAVE20 for 20% off at checkout",
  "Promo code 445566 gets you a free drink",
  "Your zip code 90210 is now in our delivery area",
  "Your order #123456 has shipped",
  "Chase: You sent $1,250.00 to J on 12/26. Call 800-935-9935 with questions.",
  "Didn't request a code? Call 1-800-935-9935.",
  "The code review is on 12/26/2026",
];

describe("extractCode", () => {
  test.each(codes)("%s", (sms, code) => expect(extractCode(sms)).toEqual({ code }));
  test.each(notCodes)("ignores: %s", (sms) => expect(extractCode(sms)).toBeUndefined());

  test("reads the domain of origin-bound codes", () => {
    const sms = "Your Example code is 747723.\n\n@example.com #747723";
    expect(extractCode(sms)).toEqual({ code: "747723", domain: "example.com" });
  });
});
