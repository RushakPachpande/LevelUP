/** Badge tone used across status / result chips. */
export type LabelTone = 'success' | 'warn' | 'danger' | 'default';

/** Title-case a snake_case or kebab-case enum key for display. */
export function humanizeKey(value: string): string {
  return value
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

export function assessmentStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  if (status === 'published') return 'Published';
  if (status === 'draft') return 'Draft';
  if (status === 'closed') return 'Closed';
  return humanizeKey(status);
}

export function assessmentStatusTone(status: string | null | undefined): LabelTone {
  if (status === 'published') return 'success';
  if (status === 'draft') return 'warn';
  if (status === 'closed') return 'danger';
  return 'default';
}

/** Attempt, student assessment, or subject-card progress statuses. */
export function progressStatusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return humanizeKey(status);
}

export function progressStatusTone(status: string | null | undefined): LabelTone {
  if (status === 'completed' || status === 'submitted' || status === 'auto_submitted') return 'success';
  if (status === 'in_progress' || status === 'paused') return 'warn';
  if (status === 'voided' || status === 'exhausted') return 'danger';
  return 'default';
}

export function resultLabel(result: string | null | undefined): string {
  if (result === 'pass') return 'Pass';
  if (result === 'fail') return 'Fail';
  if (!result) return '—';
  return humanizeKey(result);
}

export function resultTone(result: string | null | undefined): LabelTone {
  if (result === 'pass') return 'success';
  if (result === 'fail') return 'danger';
  return 'default';
}

export function activeStatusLabel(status: string | boolean | null | undefined): string {
  if (typeof status === 'boolean') return status ? 'Active' : 'Inactive';
  if (status === 'active') return 'Active';
  if (status === 'inactive') return 'Inactive';
  if (!status) return '—';
  return humanizeKey(status);
}

export function activeStatusTone(status: string | boolean | null | undefined): LabelTone {
  if (typeof status === 'boolean') return status ? 'success' : 'danger';
  if (status === 'active') return 'success';
  if (status === 'inactive') return 'danger';
  return 'default';
}

export function timerFunctionLabel(mode: string | null | undefined): string {
  if (!mode) return '—';
  if (mode === 'start-over') return 'Start over';
  if (mode === 'pause-timer') return 'Pause timer';
  if (mode === 'none') return 'None';
  return humanizeKey(mode);
}
