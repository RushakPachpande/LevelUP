/**
 * Robust text normalization for subjective grading.
 * Lowercase, NFC unicode, strip punctuation, collapse whitespace.
 */
export function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Same as normalizeText, then remove all spaces.
 * Treats "Photo Synthesis" the same as "photosynthesis".
 */
export function normalizeTextCompact(value: unknown): string {
  return normalizeText(value).replace(/\s+/g, '');
}
