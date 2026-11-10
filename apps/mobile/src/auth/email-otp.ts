// Pure helpers for the email-code sign-in screens. The server is what really validates both.

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

/** A loose shape check that only decides whether "Send code" is enabled. */
export function isEmail(input: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(input);
}

export const OTP_LENGTH = 6;

export function isOtpCode(input: string): boolean {
  return /^\d{6}$/.test(input);
}
