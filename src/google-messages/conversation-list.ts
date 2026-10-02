/**
 * Watches the conversation list for new texts.
 *
 * Notifications alone are not enough: the app shows none while you are looking at it, and hides the
 * text when "Message preview" is off. The list always has the full text of the latest message.
 */

type OnText = (sender: string, text: string) => void;

interface Row {
  id: string;
  sender: string;
  text: string;
  unread: boolean;
  justNow: boolean;
}

export function watchConversationList(onText: OnText): void {
  /** Latest text seen per conversation. Undefined until the list first loads. */
  let known: Map<string, string> | undefined;

  const check = () => {
    const rows = readRows();
    if (!rows.length) return;

    const lastKnown = known ? rows.findLastIndex((row) => known!.has(row.id)) : -1;
    for (const [index, row] of rows.entries()) {
      const before = known?.get(row.id);
      let isNew: boolean;
      if (!known) isNew = row.unread && row.justNow; // the tab was opened to receive this code
      else if (before === undefined) isNew = row.unread && index < lastKnown; // older rows load in below
      else isNew = before !== row.text;
      if (isNew) onText(row.sender, row.text);
    }
    known = new Map([...(known ?? []), ...rows.map((row) => [row.id, row.text] as const)]);
  };

  // No debounce: observers already batch, and timers are throttled in background tabs.
  new MutationObserver(check).observe(document, { subtree: true, childList: true, characterData: true });
}

function readRows(): Row[] {
  return [...document.querySelectorAll("mws-conversation-list-item")].flatMap((item) => {
    const link = item.querySelector("a[data-e2e-conversation]");
    const text = item.querySelector("[data-e2e-conversation-snippet]")?.textContent?.trim();
    const id = link?.getAttribute("href");
    if (!link || !id || !text) return [];
    return {
      id,
      text,
      sender: item.querySelector("[data-e2e-conversation-name]")?.textContent?.trim() ?? "",
      unread: link.getAttribute("data-e2e-is-unread") === "true",
      // English only. Elsewhere a code that arrived before the tab was opened is not picked up.
      justNow: /^(now|1 min)$/i.test(item.querySelector("mws-relative-timestamp")?.textContent?.trim() ?? ""),
    };
  });
}
