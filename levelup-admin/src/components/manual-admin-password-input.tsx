import { useEffect, useState, type KeyboardEvent } from 'react';
import { Input } from '@/components/ui/input';

type Props = {
  id: string;
  value: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void;
};

/** Password field for destructive confirms — blocks browser/password-manager autofill. */
export function ManualAdminPasswordInput({ id, value, disabled, onChange, onKeyDown }: Props) {
  const [editable, setEditable] = useState(false);

  useEffect(() => {
    if (!value) setEditable(false);
  }, [value]);

  return (
    <Input
      id={id}
      type="password"
      name={`manual-admin-confirm-${id}`}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      data-1p-ignore
      data-lpignore="true"
      data-bwignore
      data-form-type="other"
      readOnly={!editable}
      value={value}
      disabled={disabled}
      onFocus={() => setEditable(true)}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  );
}
