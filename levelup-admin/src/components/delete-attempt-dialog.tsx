import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { PasswordConfirmDialog } from '@/components/password-confirm-dialog';

export type DeleteAttemptTarget = {
  attemptId: string;
  studentName: string;
  subjectName: string;
  assessmentName: string;
};

type Props = {
  target: DeleteAttemptTarget | null;
  onOpenChange: (open: boolean) => void;
  onDeleted?: (attemptId: string) => void;
};

export function DeleteAttemptDialog({ target, onOpenChange, onDeleted }: Props) {
  const { token } = useAuth();
  const [password, setPassword] = useState('');

  const deleteMut = useMutation({
    mutationFn: () =>
      api(`/api/reports/attempts/${target!.attemptId}`, {
        method: 'DELETE',
        token,
        body: JSON.stringify({ password, confirm: true }),
      }),
    onSuccess: () => {
      toast.success('Subject attempt deleted — student can re-attempt');
      const id = target!.attemptId;
      setPassword('');
      onOpenChange(false);
      onDeleted?.(id);
    },
    onError: (e: Error) => toast.error(e.message || 'Delete failed'),
  });

  return (
    <PasswordConfirmDialog
      open={!!target}
      onOpenChange={(open) => {
        if (deleteMut.isPending) return;
        if (!open) {
          setPassword('');
          onOpenChange(false);
        }
      }}
      title="Delete subject responses?"
      description={
        target ? (
          <>
            <p>
              This removes <strong>{target.studentName}</strong>&apos;s attempt for{' '}
              <strong>{target.subjectName}</strong> on <strong>{target.assessmentName}</strong>,
              including all answers. They can start that subject again as if they never began.
            </p>
            <p className="text-muted-foreground">Enter your admin password to confirm.</p>
          </>
        ) : null
      }
      password={password}
      onPasswordChange={setPassword}
      confirmLabel="Delete responses"
      loading={deleteMut.isPending}
      passwordId="delete-attempt-password"
      onConfirm={() => deleteMut.mutate()}
    />
  );
}
