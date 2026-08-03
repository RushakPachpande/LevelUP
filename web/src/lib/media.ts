import { API_URL } from './api';

/** Convert Google Drive share links to a direct thumbnail URL (quiztel pattern). */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  const driveFile = trimmed.match(/drive\.google\.com\/file\/d\/([^/]+)/);
  if (driveFile?.[1]) {
    return `https://drive.google.com/thumbnail?id=${driveFile[1]}&sz=w1000`;
  }
  const driveOpen = trimmed.match(/drive\.google\.com\/open\?id=([^&]+)/);
  if (driveOpen?.[1]) {
    return `https://drive.google.com/thumbnail?id=${driveOpen[1]}&sz=w1000`;
  }
  const driveUc = trimmed.match(/[?&]id=([^&]+)/);
  if (trimmed.includes('drive.google.com') && driveUc?.[1]) {
    return `https://drive.google.com/thumbnail?id=${driveUc[1]}&sz=w1000`;
  }

  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${API_URL}${trimmed}`;
  }
  return `${API_URL}/${trimmed}`;
}
