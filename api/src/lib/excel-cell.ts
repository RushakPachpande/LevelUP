/** Convert an ExcelJS cell value to a plain string for import parsing. */
export function excelCellToString(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value).trim();

  if (typeof value === 'object' && value !== null) {
    const obj = value as Record<string, unknown>;

    if ('richText' in obj && Array.isArray(obj.richText)) {
      return obj.richText
        .map((part) => {
          if (part && typeof part === 'object' && 'text' in part) {
            return String((part as { text: unknown }).text ?? '');
          }
          return '';
        })
        .join('')
        .trim();
    }

    if ('text' in obj) {
      const text = obj.text;
      if (text && typeof text === 'object' && text !== null && 'richText' in text) {
        return excelCellToString(text);
      }
      return String(text ?? '').trim();
    }

    if ('result' in obj) {
      return excelCellToString(obj.result);
    }

    if ('hyperlink' in obj && 'text' in obj) {
      return String(obj.text ?? '').trim();
    }
  }

  const asString = String(value).trim();
  if (asString === '[object Object]') return '';
  return asString;
}

export function isInvalidImportText(text: string): boolean {
  return text === '[object Object]' || text === '';
}
