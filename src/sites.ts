/** Relating hosts to each other and to the text of an SMS. */

export function hostOf(url: string | undefined): string {
  try {
    const { protocol, hostname } = new URL(url ?? "");
    return protocol === "https:" || protocol === "http:" ? hostname : "";
  } catch {
    return "";
  }
}

/**
 * "login.example.co.uk" -> "example.co.uk". An approximation of the public suffix list: good enough
 * here because a wrong answer only means asking the user to fill by hand.
 */
export function siteOf(host: string): string {
  const labels = host.split(".");
  const [second = "", top = ""] = labels.slice(-2);
  const twoPartSuffix = top.length === 2 && /^(co|com|net|org|gov|edu|ac|gob|go|or|ne)$/.test(second);
  return labels.slice(twoPartSuffix ? -3 : -2).join(".");
}

export function hostMatchesDomain(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** Whether an SMS (text or sender) names the site: "Your GitHub code is..." names github.com. */
export function mentionsSite(sms: string, host: string): boolean {
  const name = siteOf(host).split(".")[0]!.replace(/[^\p{L}\d]/gu, "");
  return name.length >= 3 && sms.toLowerCase().replace(/[^\p{L}\d]/gu, "").includes(name);
}
