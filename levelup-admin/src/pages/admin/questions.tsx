import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  FilterX,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { QUESTION_TYPES, questionTypeLabel } from '@/lib/question-types';
import { activeStatusLabel, activeStatusTone } from '@/lib/labels';
import { resolveMediaUrl } from '@/lib/media';
import { PageHeader } from '@/components/admin/page-header';
import { AdminPagination } from '@/components/admin/pagination';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { PasswordConfirmDialog } from '@/components/password-confirm-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { UPLOAD_LIMITS, assertFileSize, formatMb } from '@/lib/upload-limits';
import { cn } from '@/lib/utils';

type ImportResultKind = 'success' | 'warning' | 'error';

type ImportResult = {
  kind: ImportResultKind;
  title: string;
  summary: string;
  issues: string[];
  tip?: string;
  created?: number;
};

type OptionRow = { id: string; text: string; correct: boolean; imageUrl?: string };

type Question = {
  id: string;
  type: string;
  status: string;
  content: {
    text?: string;
    options?: string[];
    imageUrl?: string | null;
    images?: Array<string | { id?: string; label?: string; url?: string | null }>;
  };
  correctAnswer?: unknown;
  gradeId: string;
  subjectId: string;
  grade: { label: string };
  subject: { name: string };
  passageId?: string | null;
  passage?: { id: string; title: string | null; body: string } | null;
};

type FormState = {
  text: string;
  type: string;
  options: OptionRow[];
  numericalAnswer: string;
  textAnswer: string;
  imageUrl: string;
  passageId: string;
  passageTitle: string;
  passageBody: string;
  useExistingPassage: boolean;
};

function newOption(partial?: Partial<OptionRow>): OptionRow {
  return {
    id: crypto.randomUUID(),
    text: '',
    correct: false,
    imageUrl: '',
    ...partial,
  };
}

function defaultOptionsForType(type: string): OptionRow[] {
  if (type === 'true_false') {
    return [newOption({ text: 'True', correct: true }), newOption({ text: 'False', correct: false })];
  }
  if (type === 'single_mcq' || type === 'multiple_mcq' || type === 'image_mcq' || type === 'image_selection' || type === 'comprehension_mcq') {
    return [
      newOption({ text: '', correct: true }),
      newOption({ text: '', correct: false }),
      newOption({ text: '', correct: false }),
      newOption({ text: '', correct: false }),
    ];
  }
  return [];
}

function emptyForm(type = 'single_mcq'): FormState {
  return {
    text: '',
    type,
    options: defaultOptionsForType(type),
    numericalAnswer: '',
    textAnswer: '',
    imageUrl: '',
    passageId: '',
    passageTitle: '',
    passageBody: '',
    useExistingPassage: false,
  };
}

function mapOptionsOnTypeChange(prev: FormState, nextType: string): FormState {
  const nextDefaults = defaultOptionsForType(nextType);
  if (!nextDefaults.length) {
    return { ...prev, type: nextType, options: [] };
  }
  if (nextType === 'true_false') {
    return { ...prev, type: nextType, options: defaultOptionsForType('true_false') };
  }
  const preserved = prev.options.length
    ? prev.options.map((o, i) => ({
        ...o,
        correct: nextType === 'multiple_mcq' || nextType === 'image_selection' ? o.correct : i === 0 && o.correct,
      }))
    : nextDefaults;
  while (preserved.length < 4 && (nextType === 'single_mcq' || nextType === 'multiple_mcq' || nextType === 'image_mcq' || nextType === 'comprehension_mcq')) {
    preserved.push(newOption());
  }
  if (nextType === 'comprehension_mcq') {
    const firstCorrect = preserved.findIndex((o) => o.correct);
    return {
      ...prev,
      type: nextType,
      options: preserved.slice(0, 4).map((o, i) => ({ ...o, correct: i === (firstCorrect >= 0 ? firstCorrect : 0) })),
    };
  }
  if (nextType === 'single_mcq' || nextType === 'image_mcq' || nextType === 'true_false') {
    const firstCorrect = preserved.findIndex((o) => o.correct);
    return {
      ...prev,
      type: nextType,
      options: preserved.map((o, i) => ({ ...o, correct: i === (firstCorrect >= 0 ? firstCorrect : 0) })),
    };
  }
  return { ...prev, type: nextType, options: preserved };
}

export function QuestionsPage() {
  const { assessmentId, subjectId } = useParams();
  const { token } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 1000);
  const searchQ = debouncedQ.trim();
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sampleConfirmOpen, setSampleConfirmOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Question | null>(null);
  const [deletePassword, setDeletePassword] = useState('');

  const nested = !!assessmentId && !!subjectId;

  useEffect(() => {
    setPage(1);
  }, [searchQ]);

  const assessment = useQuery({
    queryKey: ['assessment', assessmentId],
    enabled: !!token && nested,
    queryFn: () =>
      api<{
        assessment: {
          id: string;
          name: string;
          gradeId: string;
          grade: { label: string; level: number };
          subjects: {
            subjectId: string;
            subject: { id: string; name: string; code: string };
          }[];
        };
      }>(`/api/assessments/${assessmentId}`, { token }),
  });

  const gradeId = assessment.data?.assessment.gradeId ?? '';
  const gradeLabel = assessment.data?.assessment.grade.label ?? 'this grade';
  const gradeLevel = assessment.data?.assessment.grade.level;
  const round = assessment.data?.assessment.subjects.find((s) => s.subjectId === subjectId);
  const subjectName = round?.subject.name ?? 'Round';
  const subjectCode = round?.subject.code ?? '';

  const questions = useQuery({
    queryKey: ['questions', assessmentId, gradeId, subjectId, searchQ, page, limit],
    enabled: !!token && nested && !!gradeId && !!subjectId,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const params = new URLSearchParams({
        gradeId,
        subjectId: subjectId!,
        assessmentId: assessmentId!,
        page: String(page),
        limit: String(limit),
      });
      if (searchQ) params.set('q', searchQ);
      return api<{ questions: Question[]; total: number; page: number; limit: number; legacyCount?: number }>(
        `/api/questions?${params}`,
        { token },
      );
    },
  });

  const passages = useQuery({
    queryKey: ['passages', assessmentId, gradeId, subjectId],
    enabled: !!token && nested && !!gradeId && !!subjectId && form.type === 'comprehension_mcq' && open,
    queryFn: () =>
      api<{ passages: { id: string; title: string | null; body: string; _count: { questions: number } }[] }>(
        `/api/questions/passages?gradeId=${gradeId}&subjectId=${subjectId}&assessmentId=${assessmentId}`,
        { token },
      ),
  });

  const deleteMut = useMutation({
    mutationFn: () =>
      api(`/api/questions/${deleteTarget!.id}`, {
        method: 'DELETE',
        token,
        body: JSON.stringify({ password: deletePassword, confirm: true }),
      }),
    onSuccess: () => {
      toast.success('Question deleted');
      qc.invalidateQueries({ queryKey: ['questions', assessmentId, gradeId, subjectId] });
      setDeleteTarget(null);
      setDeletePassword('');
    },
    onError: (e: Error) => toast.error(e.message || 'Delete failed'),
  });

  const choiceTypes = ['single_mcq', 'multiple_mcq', 'true_false', 'image_mcq', 'image_selection', 'comprehension_mcq'];
  const multiCorrect = form.type === 'multiple_mcq' || form.type === 'image_selection';
  const isImageSelection = form.type === 'image_selection';

  const saveMut = useMutation({
    mutationFn: () => {
      if (!form.text.trim()) throw new Error('Question text is required');
      if (!gradeId || !subjectId) throw new Error('Missing grade/subject context');

      const content: Record<string, unknown> = { text: form.text.trim() };
      if (form.imageUrl.trim()) content.imageUrl = form.imageUrl.trim();
      else content.imageUrl = null;

      let correctAnswer: unknown = null;

      if (choiceTypes.includes(form.type)) {
        const filled = form.options.filter((o) => o.text.trim());
        if (filled.length < 2) throw new Error('Add at least two options');
        const correctOnes = filled.filter((o) => o.correct);
        if (!correctOnes.length) throw new Error('Select at least one correct answer');

        if (isImageSelection) {
          content.images = filled.map((o, i) => ({
            id: String.fromCharCode(97 + i),
            label: o.text.trim(),
            url: o.imageUrl?.trim() || null,
          }));
          correctAnswer = filled
            .map((o, i) => (o.correct ? String.fromCharCode(97 + i) : null))
            .filter(Boolean);
        } else {
          content.options = filled.map((o) => o.text.trim());
          if (multiCorrect) {
            correctAnswer = correctOnes.map((o) => o.text.trim());
          } else {
            correctAnswer = correctOnes[0].text.trim();
          }
        }
      } else if (form.type === 'numerical') {
        const n = Number(form.numericalAnswer);
        if (!Number.isFinite(n)) throw new Error('Enter a valid numerical answer');
        correctAnswer = n;
      } else if (form.type === 'short_text' || form.type === 'long_text') {
        if (!form.textAnswer.trim()) throw new Error('Enter a reference answer');
        correctAnswer = form.textAnswer.trim();
      }

      if (form.type === 'comprehension_mcq') {
        const filled = form.options.filter((o) => o.text.trim());
        if (filled.length !== 4) throw new Error('Reading comprehension needs exactly 4 options');
        if (!form.useExistingPassage && !form.passageBody.trim()) {
          throw new Error('Passage text is required');
        }
        if (form.useExistingPassage && !form.passageId) {
          throw new Error('Select an existing passage');
        }
      }

      const body: Record<string, unknown> = {
        gradeId,
        subjectId,
        assessmentId,
        type: form.type,
        content,
        correctAnswer,
      };
      if (form.type === 'comprehension_mcq') {
        if (form.useExistingPassage) {
          body.passageId = form.passageId;
          if (form.passageBody.trim()) {
            body.passage = {
              title: form.passageTitle.trim() || null,
              body: form.passageBody.trim(),
            };
          }
        } else {
          body.passage = {
            title: form.passageTitle.trim() || null,
            body: form.passageBody.trim(),
          };
        }
      }
      if (editingId) {
        return api(`/api/questions/${editingId}`, { method: 'PATCH', token, body: JSON.stringify(body) });
      }
      return api('/api/questions', { method: 'POST', token, body: JSON.stringify(body) });
    },
    onSuccess: () => {
      toast.success(editingId ? 'Question updated' : 'Question added');
      qc.invalidateQueries({ queryKey: ['questions', assessmentId, gradeId, subjectId] });
      qc.invalidateQueries({ queryKey: ['passages', assessmentId, gradeId, subjectId] });
      setOpen(false);
      setEditingId(null);
      setForm(emptyForm());
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  function openImportResult(result: ImportResult) {
    setImportResult(result);
  }

  async function importFile(file: File) {
    if (!gradeId || !subjectId || !assessmentId) {
      openImportResult({
        kind: 'error',
        title: 'Cannot import',
        summary:
          'This page is missing assessment, grade, or subject context. Go back to the assessment and open the subject questions again.',
        issues: [],
      });
      return;
    }
    setImporting(true);
    try {
      assertFileSize(file, UPLOAD_LIMITS.importBytes, 'Import file');
      const fd = new FormData();
      fd.append('file', file);
      fd.append('gradeId', gradeId);
      fd.append('subjectId', subjectId);
      fd.append('assessmentId', assessmentId);
      const res = await fetch(`${API_URL}/api/questions/import`, {
        method: 'POST',
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = (await res.json()) as {
        error?: string;
        created?: number;
        errors?: string[];
      };
      const rowErrors = Array.isArray(data.errors) ? data.errors : [];
      const contextHint =
        gradeLevel != null && subjectCode
          ? `This page is ${gradeLabel} · ${subjectName}. Every spreadsheet row must use gradeLevel ${gradeLevel} and subjectCode "${subjectCode}".`
          : `This page is ${gradeLabel} · ${subjectName}. Every spreadsheet row must match this grade and subject.`;

      if (!res.ok) {
        const isContextMismatch = rowErrors.some(
          (e) => e.includes('Wrong grade') || e.includes('Wrong subject'),
        );
        openImportResult({
          kind: 'error',
          title: 'Import blocked — nothing was saved',
          summary:
            data.error ||
            `The file does not match ${gradeLabel} · ${subjectName}. No questions were imported.`,
          issues: rowErrors.length
            ? rowErrors
            : [contextHint, 'Check the Instructions sheet in the sample Excel for the required columns.'],
          tip: isContextMismatch
            ? `In the Questions sheet, set every row’s gradeLevel to ${gradeLevel ?? 'this grade’s level'} and subjectCode to "${subjectCode || subjectName}", then import again.`
            : 'Open the sample Excel Instructions sheet, fix the listed issues, and try again.',
          created: 0,
        });
        return;
      }

      const created = data.created ?? 0;
      if (created === 0) {
        openImportResult({
          kind: 'error',
          title: 'Import finished with no questions added',
          summary: rowErrors.length
            ? `We could not create any questions for ${gradeLabel} · ${subjectName}. Fix the row issues below and try again.`
            : `No questions were created for ${gradeLabel} · ${subjectName}. Check that the Questions sheet has data rows.`,
          issues: rowErrors,
          tip: 'Fix the listed rows in your spreadsheet (question type, options, or correctAnswer), then import again.',
          created: 0,
        });
        return;
      }

      if (rowErrors.length) {
        openImportResult({
          kind: 'warning',
          title: `Imported ${created} question${created === 1 ? '' : 's'} with some row problems`,
          summary: `${created} question${created === 1 ? '' : 's'} saved under ${gradeLabel} · ${subjectName}. ${rowErrors.length} row${rowErrors.length === 1 ? '' : 's'} were skipped.`,
          issues: rowErrors,
          tip: 'Fix the skipped rows in your spreadsheet and import again. Already-saved questions will stay.',
          created,
        });
      } else {
        openImportResult({
          kind: 'success',
          title: `Imported ${created} question${created === 1 ? '' : 's'}`,
          summary: `All rows were saved under ${gradeLabel} · ${subjectName}.`,
          issues: [],
          created,
        });
      }
      qc.invalidateQueries({ queryKey: ['questions', assessmentId, gradeId, subjectId] });
    } catch (e) {
      openImportResult({
        kind: 'error',
        title: 'Import failed',
        summary:
          e instanceof Error
            ? e.message
            : 'Something went wrong while uploading the file. Please try again.',
        issues: [],
      });
    } finally {
      setImporting(false);
    }
  }

  async function uploadTo(target: 'stem' | number) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      setUploading(true);
      try {
        assertFileSize(file, UPLOAD_LIMITS.questionImageBytes, 'Image');
        const fd = new FormData();
        fd.append('file', file);
        fd.append('gradeId', gradeId);
        fd.append('assessmentId', assessmentId!);
        fd.append('subjectId', subjectId!);
        const res = await fetch(`${API_URL}/api/questions/upload-image`, {
          method: 'POST',
          credentials: 'include',
          headers: { Authorization: `Bearer ${token}` },
          body: fd,
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Upload failed');
        if (target === 'stem') setForm((f) => ({ ...f, imageUrl: data.url }));
        else {
          setForm((f) => ({
            ...f,
            options: f.options.map((o, i) => (i === target ? { ...o, imageUrl: data.url } : o)),
          }));
        }
        toast.success('Image uploaded');
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'Upload failed');
      } finally {
        setUploading(false);
      }
    };
    input.click();
  }

  function openEdit(row: Question) {
    setEditingId(row.id);
    const base = emptyForm(row.type);
    const imageItems = row.content.images ?? [];
    let options: OptionRow[] = [];

    if (row.type === 'image_selection') {
      const correctIds = Array.isArray(row.correctAnswer)
        ? (row.correctAnswer as string[])
        : [String(row.correctAnswer ?? '')];
      options = imageItems.map((img, i) => {
        if (typeof img === 'string') {
          return newOption({
            text: `Option ${i + 1}`,
            imageUrl: img,
            correct: correctIds.includes(String.fromCharCode(97 + i)),
          });
        }
        return newOption({
          text: img.label || img.id || `Option ${i + 1}`,
          imageUrl: img.url || '',
          correct: correctIds.includes(img.id || String.fromCharCode(97 + i)),
        });
      });
    } else if (choiceTypes.includes(row.type)) {
      const opts = row.content.options ?? [];
      const correctList = Array.isArray(row.correctAnswer)
        ? (row.correctAnswer as string[])
        : [String(row.correctAnswer ?? '')];
      options = opts.map((text) => newOption({ text, correct: correctList.includes(text) }));
      if (!options.length) options = defaultOptionsForType(row.type);
      if ((row.type === 'single_mcq' || row.type === 'true_false' || row.type === 'image_mcq' || row.type === 'comprehension_mcq') && !options.some((o) => o.correct)) {
        options[0].correct = true;
      }
    }

    setForm({
      ...base,
      text: row.content.text ?? '',
      type: row.type,
      options,
      numericalAnswer: row.type === 'numerical' ? String(row.correctAnswer ?? '') : '',
      textAnswer:
        row.type === 'short_text' || row.type === 'long_text' ? String(row.correctAnswer ?? '') : '',
      imageUrl: row.content.imageUrl ?? '',
      passageId: row.passageId ?? row.passage?.id ?? '',
      passageTitle: row.passage?.title ?? '',
      passageBody: row.passage?.body ?? '',
      useExistingPassage: Boolean(row.passageId ?? row.passage?.id),
    });
    setOpen(true);
  }

  function setSingleCorrect(index: number) {
    setForm((f) => ({
      ...f,
      options: f.options.map((o, i) => ({ ...o, correct: i === index })),
    }));
  }

  function toggleMultiCorrect(index: number) {
    setForm((f) => ({
      ...f,
      options: f.options.map((o, i) => (i === index ? { ...o, correct: !o.correct } : o)),
    }));
  }

  const columns = useMemo<Column<Question>[]>(
    () => [
      {
        key: 'text',
        header: 'Question',
        cell: (row) => (
          <div className="max-w-md">
            <span className="line-clamp-2 font-medium">{row.content.text}</span>
            {row.passage ? (
              <span className="mt-1 line-clamp-1 block text-xs text-muted-foreground">
                Passage: {row.passage.title || row.passage.body}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        key: 'type',
        header: 'Type',
        cell: (row) => <Badge tone="default">{questionTypeLabel(row.type)}</Badge>,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (row) => (
          <Badge tone={activeStatusTone(row.status)}>{activeStatusLabel(row.status)}</Badge>
        ),
      },
      {
        key: 'actions',
        header: '',
        cell: (row) => (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => openEdit(row)}>
              <Pencil className="h-3.5 w-3.5" />
              Edit
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                setDeletePassword('');
                setDeleteTarget(row);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </Button>
          </div>
        ),
      },
    ],
    [],
  );

  const legacyCount = questions.data?.legacyCount ?? 0;

  if (!nested) return <Navigate to="/admin/assessments" replace />;

  if (assessment.isError) {
    return (
      <RetryBlock
        message={assessment.error instanceof Error ? assessment.error.message : 'Failed to load assessment.'}
        onRetry={() => assessment.refetch()}
      />
    );
  }

  if (assessment.isSuccess && !round) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-destructive">This subject is not a round on the assessment.</p>
        <Button asChild variant="outline">
          <Link to={`/admin/assessments/${assessmentId}`}>Back to assessment</Link>
        </Button>
      </div>
    );
  }

  const previewUrl = resolveMediaUrl(form.imageUrl);

  return (
    <div>
      <div className="mb-4">
        <Button variant="outline" size="sm" asChild>
          <Link to={`/admin/assessments/${assessmentId}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to rounds
          </Link>
        </Button>
      </div>

      {legacyCount > 0 ? (
        <div className="mb-4 flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            {legacyCount} question{legacyCount === 1 ? '' : 's'} here {legacyCount === 1 ? 'is' : 'are'} still shared
            across assessments with the same grade and subject. Re-import per assessment to isolate them.
          </p>
        </div>
      ) : null}

      <PageHeader
        title={`${subjectName} questions`}
        description={
          assessment.data
            ? `${assessment.data.assessment.name} · ${assessment.data.assessment.grade.label} · this subject only · imports max ${formatMb(UPLOAD_LIMITS.importBytes)}`
            : 'Loading…'
        }
        actions={
          <>
            <label title={`CSV or Excel, max ${formatMb(UPLOAD_LIMITS.importBytes)}`}>
              <Button variant="secondary" asChild>
                <span>
                  {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  Import
                </span>
              </Button>
              <input
                type="file"
                className="hidden"
                accept=".csv,.xlsx,.xls"
                onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
              />
            </label>
            <Button
              onClick={() => {
                setEditingId(null);
                setForm(emptyForm());
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add question
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground"
              onClick={() => setSampleConfirmOpen(true)}
            >
              Sample Excel
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search questions…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-10 w-10 shrink-0"
          disabled={!q}
          title="Clear filters"
          aria-label="Clear filters"
          onClick={() => {
            setQ('');
            setPage(1);
          }}
        >
          <FilterX className="h-4 w-4" />
        </Button>
      </div>

      {questions.isError ? (
        <RetryBlock
          message={questions.error instanceof Error ? questions.error.message : 'Failed to load questions.'}
          onRetry={() => questions.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={questions.data?.questions ?? []}
          loading={questions.isPending || assessment.isPending}
          emptyTitle="No questions for this round"
          emptyDescription="Add questions for this grade and subject. Other subjects will not see them."
          footer={
            <AdminPagination
              page={page}
              limit={limit}
              total={questions.data?.total ?? 0}
              onPageChange={setPage}
              onLimitChange={(next) => {
                setLimit(next);
                setPage(1);
              }}
            />
          }
        />
      )}

      <Dialog
        open={!!importResult}
        onOpenChange={(next) => {
          if (!next) setImportResult(null);
        }}
      >
        <DialogContent className="flex max-h-[min(85vh,40rem)] max-w-lg flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
          {importResult ? (
            <>
              <DialogHeader className="shrink-0 space-y-3 border-b border-border px-6 py-5 pr-12">
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full',
                      importResult.kind === 'success' && 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
                      importResult.kind === 'warning' && 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
                      importResult.kind === 'error' && 'bg-destructive/15 text-destructive',
                    )}
                  >
                    {importResult.kind === 'success' ? (
                      <CheckCircle2 className="size-5" />
                    ) : importResult.kind === 'warning' ? (
                      <AlertTriangle className="size-5" />
                    ) : (
                      <AlertCircle className="size-5" />
                    )}
                  </span>
                  <div className="min-w-0 space-y-1">
                    <DialogTitle>{importResult.title}</DialogTitle>
                    <DialogDescription className="text-sm leading-relaxed text-muted-foreground">
                      {importResult.summary}
                    </DialogDescription>
                  </div>
                </div>
                {importResult.created != null ? (
                  <div className="flex flex-wrap gap-2 pl-12">
                    <Badge
                      tone={
                        importResult.kind === 'error'
                          ? 'danger'
                          : importResult.kind === 'warning'
                            ? 'warn'
                            : 'success'
                      }
                    >
                      {importResult.created} created
                    </Badge>
                    {importResult.issues.length > 0 ? (
                      <Badge tone="default">
                        {importResult.issues.length} issue{importResult.issues.length === 1 ? '' : 's'}
                      </Badge>
                    ) : null}
                  </div>
                ) : null}
              </DialogHeader>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4">
                {importResult.issues.length > 0 ? (
                  <section className="space-y-2">
                    <h3 className="text-sm font-medium text-foreground">Details</h3>
                    <ul className="space-y-2 rounded-lg border border-border bg-muted/40 p-3">
                      {importResult.issues.map((issue, index) => (
                        <li
                          key={`${index}-${issue.slice(0, 24)}`}
                          className="flex gap-2 text-sm leading-relaxed text-foreground"
                        >
                          <span className="mt-0.5 shrink-0 font-medium text-muted-foreground">{index + 1}.</span>
                          <span className="min-w-0 wrap-break-word">{issue}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {importResult.tip ? (
                  <section className="rounded-lg border border-border bg-card px-3 py-3">
                    <h3 className="text-sm font-medium text-foreground">What to do next</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{importResult.tip}</p>
                  </section>
                ) : null}
              </div>

              <div className="shrink-0 border-t border-border px-6 py-4">
                <Button className="w-full sm:w-auto" onClick={() => setImportResult(null)}>
                  Close
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="max-w-xl">
          <SheetHeader>
            <SheetTitle>{editingId ? 'Edit question' : 'Add question'}</SheetTitle>
          </SheetHeader>
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              saveMut.mutate();
            }}
          >
            <SheetBody className="space-y-4">
              <div className="space-y-2">
                <Label>Question text</Label>
                <Textarea
                  required
                  value={form.text}
                  onChange={(e) => setForm({ ...form, text: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label>Type</Label>
                <Select
                  value={form.type}
                  onValueChange={(v) => setForm((f) => mapOptionsOnTypeChange(f, v))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {QUESTION_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              {form.type === 'comprehension_mcq' ? (
                <div className="space-y-3 rounded-lg border border-border p-3">
                  <Label>Shared passage</Label>
                  <div className="flex gap-4 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="passage-mode"
                        checked={!form.useExistingPassage}
                        onChange={() => setForm((f) => ({ ...f, useExistingPassage: false, passageId: '' }))}
                      />
                      New passage
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="passage-mode"
                        checked={form.useExistingPassage}
                        onChange={() => setForm((f) => ({ ...f, useExistingPassage: true }))}
                      />
                      Existing passage
                    </label>
                  </div>
                  {form.useExistingPassage ? (
                    <Select
                      value={form.passageId || undefined}
                      onValueChange={(id) => {
                        const selected = passages.data?.passages.find((p) => p.id === id);
                        setForm((f) => ({
                          ...f,
                          passageId: id,
                          passageTitle: selected?.title ?? '',
                          passageBody: selected?.body ?? f.passageBody,
                        }));
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Choose a passage" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {(passages.data?.passages ?? []).map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {(p.title || p.body.slice(0, 48)) + ` (${p._count.questions} Q)`}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input
                      placeholder="Passage title (optional)"
                      value={form.passageTitle}
                      onChange={(e) => setForm({ ...form, passageTitle: e.target.value })}
                    />
                  )}
                  <Textarea
                    required={!form.useExistingPassage}
                    className="min-h-32"
                    placeholder="Passage students will read"
                    value={form.passageBody}
                    onChange={(e) => setForm({ ...form, passageBody: e.target.value })}
                  />
                  <p className="text-xs text-muted-foreground">
                    This passage stays visible while students answer each related question.
                  </p>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label>Question image (optional)</Label>
                <Input
                  placeholder="https://… or /uploads/…"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                />
                <p className="text-xs text-muted-foreground">
                  Images up to {formatMb(UPLOAD_LIMITS.questionImageBytes)}. Prefer JPG/PNG/WebP.
                </p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" variant="outline" disabled={uploading} onClick={() => uploadTo('stem')}>
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    Upload
                  </Button>
                  {form.imageUrl ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => setForm({ ...form, imageUrl: '' })}
                    >
                      <Trash2 className="h-4 w-4" />
                      Clear
                    </Button>
                  ) : null}
                </div>
                {previewUrl ? (
                  <img src={previewUrl} alt="Preview" className="max-h-36 rounded-lg border border-border object-contain" />
                ) : null}
              </div>

              {choiceTypes.includes(form.type) ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Answer options</Label>
                    {form.type !== 'true_false' && form.type !== 'comprehension_mcq' ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setForm((f) => ({ ...f, options: [...f.options, newOption()] }))}
                      >
                        <Plus className="h-4 w-4" />
                        Add option
                      </Button>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    {form.options.map((opt, index) => (
                      <div key={opt.id} className="rounded-lg border border-border p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            type={multiCorrect ? 'checkbox' : 'radio'}
                            name="correct-option"
                            checked={opt.correct}
                            onChange={() => (multiCorrect ? toggleMultiCorrect(index) : setSingleCorrect(index))}
                            className="h-4 w-4 shrink-0"
                            title="Mark as correct"
                          />
                          <Input
                            value={opt.text}
                            placeholder={
                              form.type === 'comprehension_mcq'
                                ? `Option ${String.fromCharCode(65 + index)}`
                                : `Option ${index + 1}`
                            }
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                options: f.options.map((o, i) => (i === index ? { ...o, text: e.target.value } : o)),
                              }))
                            }
                          />
                          {form.type !== 'true_false' && form.type !== 'comprehension_mcq' && form.options.length > 2 ? (
                            <Button
                              type="button"
                              size="icon"
                              variant="destructive"
                              onClick={() =>
                                setForm((f) => ({
                                  ...f,
                                  options: f.options.filter((_, i) => i !== index),
                                }))
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          ) : null}
                        </div>
                        {isImageSelection ? (
                          <div className="flex flex-wrap items-center gap-2 pl-6">
                            <Input
                              className="flex-1"
                              placeholder="Image URL"
                              value={opt.imageUrl ?? ''}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  options: f.options.map((o, i) =>
                                    i === index ? { ...o, imageUrl: e.target.value } : o,
                                  ),
                                }))
                              }
                            />
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={uploading}
                              onClick={() => uploadTo(index)}
                              title={`Max ${formatMb(UPLOAD_LIMITS.questionImageBytes)}`}
                            >
                              <ImagePlus className="h-4 w-4" />
                              Upload
                            </Button>
                            {opt.imageUrl ? (
                              <img
                                src={resolveMediaUrl(opt.imageUrl) ?? ''}
                                alt=""
                                className="h-10 w-10 rounded object-cover"
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {multiCorrect
                      ? 'Check all correct answers.'
                      : 'Select the radio next to the correct answer.'}
                  </p>
                </div>
              ) : null}

              {form.type === 'numerical' ? (
                <div className="space-y-2">
                  <Label>Correct number</Label>
                  <Input
                    type="number"
                    value={form.numericalAnswer}
                    onChange={(e) => setForm({ ...form, numericalAnswer: e.target.value })}
                  />
                </div>
              ) : null}

              {form.type === 'short_text' ? (
                <div className="space-y-2">
                  <Label>Reference answer</Label>
                  <Input
                    value={form.textAnswer}
                    onChange={(e) => setForm({ ...form, textAnswer: e.target.value })}
                  />
                </div>
              ) : null}

              {form.type === 'long_text' ? (
                <div className="space-y-2">
                  <Label>Reference answer</Label>
                  <Textarea
                    value={form.textAnswer}
                    onChange={(e) => setForm({ ...form, textAnswer: e.target.value })}
                  />
                </div>
              ) : null}

              <p className="rounded-lg bg-secondary/60 px-3 py-2 text-xs text-muted-foreground">
                Saved under {assessment.data?.assessment.grade.label} · {subjectName}. Other grades/subjects will not
                see this question.
              </p>
            </SheetBody>
            <SheetFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saveMut.isPending}>
                {saveMut.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                {editingId ? 'Save' : 'Create'}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <PasswordConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (deleteMut.isPending) return;
          if (!open) {
            setDeleteTarget(null);
            setDeletePassword('');
          }
        }}
        title="Delete question?"
        description={
          <>
            <p>This permanently removes the question. Enter your admin password to confirm.</p>
            {deleteTarget ? (
              <p className="font-medium">{String(deleteTarget.content.text ?? '').slice(0, 120)}</p>
            ) : null}
          </>
        }
        password={deletePassword}
        onPasswordChange={setDeletePassword}
        confirmLabel="Delete"
        loading={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <ConfirmDialog
        open={sampleConfirmOpen}
        onOpenChange={setSampleConfirmOpen}
        title="Download sample Excel?"
        description="Download the questions import template (includes an Instructions sheet)."
        confirmLabel="Download"
        onConfirm={() => {
          const a = document.createElement('a');
          a.href = `${API_URL}/api/questions/samples/xlsx`;
          a.click();
          setSampleConfirmOpen(false);
        }}
      />
    </div>
  );
}
