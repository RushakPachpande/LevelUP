export const REG_ID_MAX = 25;
export const REG_ID_PATTERN = /^[A-Za-z0-9_-]{1,25}$/;

export const REG_ID_HINT =
  '1–25 characters: letters, numbers, hyphen (-), or underscore (_) only. No spaces.';

export function normalizeRegistrationId(value: string): string {
  return value.trim();
}

export function isValidRegistrationId(value: string): boolean {
  return REG_ID_PATTERN.test(normalizeRegistrationId(value));
}
