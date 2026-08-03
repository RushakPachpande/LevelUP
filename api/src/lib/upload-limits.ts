export const UPLOAD_LIMITS = {
  avatarBytes: 5 * 1024 * 1024,
  questionImageBytes: 10 * 1024 * 1024,
  importBytes: 15 * 1024 * 1024,
} as const;

export function formatMb(bytes: number) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}
