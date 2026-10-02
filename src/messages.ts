/** Everything that crosses a boundary between the extension's scripts. */

/** Google Messages tab -> background. Only sent for texts that contain a code. */
export interface CodeMessage {
  type: "code";
  code: string;
  domain?: string;
  sender: string;
  text: string;
}

/** Page being watched -> background. */
export interface FieldFoundMessage {
  type: "field-found";
}

/** Popup -> background. */
export interface FillMessage {
  type: "fill";
}

export type Message = CodeMessage | FieldFoundMessage | FillMessage;

/** What one frame knows about its 2FA field. */
export interface FrameReport {
  score: number;
  host: string;
  /** The user has clicked or typed in this frame. */
  userTouched: boolean;
}

/** The latest code. Lives in storage.session, which is memory only. */
export interface PendingCode {
  code: string;
  domain?: string;
  sender: string;
  text: string;
  receivedAt: number;
  /** Tabs the user was on when the code arrived, most likely first. No other tab is filled automatically. */
  tabs: number[];
  /** Host the code was filled on. */
  filledOn?: string;
}

export interface Settings {
  autofill: boolean;
  copy: "fallback" | "always" | "never";
}

export const DEFAULT_SETTINGS: Settings = { autofill: true, copy: "fallback" };

export const MESSAGES_ORIGIN = "https://messages.google.com";
