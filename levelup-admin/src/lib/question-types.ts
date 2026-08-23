import { humanizeKey } from '@/lib/labels';

export const QUESTION_TYPES = [
  { value: 'single_mcq', label: 'Single choice' },
  { value: 'multiple_mcq', label: 'Multiple choice' },
  { value: 'true_false', label: 'True / False' },
  { value: 'numerical', label: 'Numerical' },
  { value: 'short_text', label: 'Short text' },
  { value: 'long_text', label: 'Long text' },
  { value: 'image_mcq', label: 'Image multiple choice' },
  { value: 'image_selection', label: 'Image selection' },
  { value: 'comprehension_mcq', label: 'Reading comprehension' },
] as const;

export type QuestionTypeValue = (typeof QUESTION_TYPES)[number]['value'];

const LABEL_BY_VALUE = Object.fromEntries(QUESTION_TYPES.map((t) => [t.value, t.label])) as Record<
  string,
  string
>;

export function questionTypeLabel(type: string): string {
  return LABEL_BY_VALUE[type] ?? humanizeKey(type);
}
