import type { ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Loader2 } from 'lucide-react';
import { ManualAdminPasswordInput } from '@/components/manual-admin-password-input';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  password: string;
  onPasswordChange: (value: string) => void;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  passwordLabel?: string;
  passwordId?: string;
  children?: ReactNode;
  onConfirm: () => void | Promise<void>;
};

export function PasswordConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  password,
  onPasswordChange,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
  passwordLabel = 'Admin password',
  passwordId = 'admin-password-confirm',
  children,
  onConfirm,
}: Props) {
  const canSubmit = password.trim().length > 0 && !loading;

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">{description}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <div className="space-y-2">
          <Label htmlFor={passwordId}>{passwordLabel}</Label>
          <ManualAdminPasswordInput
            id={passwordId}
            value={password}
            disabled={loading}
            onChange={onPasswordChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canSubmit) {
                e.preventDefault();
                void Promise.resolve(onConfirm());
              }
            }}
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            disabled={!canSubmit}
            onClick={(e) => {
              e.preventDefault();
              void Promise.resolve(onConfirm());
            }}
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
