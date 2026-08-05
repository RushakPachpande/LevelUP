/** Keep in sync with api/src/lib/upload-limits.ts */
export const UPLOAD_LIMITS = {
  avatarBytes: 5 * 1024 * 1024,
  questionImageBytes: 10 * 1024 * 1024,
  importBytes: 15 * 1024 * 1024,
} as const;

export function formatMb(bytes: number) {
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export function assertFileSize(file: File, maxBytes: number, label = 'File') {
  if (file.size > maxBytes) {
    throw new Error(`${label} is too large. Maximum size is ${formatMb(maxBytes)}.`);
  }
}
