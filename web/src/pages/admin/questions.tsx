import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ImagePlus, Loader2, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useDebounce } from '@/hooks/use-debounce';
import { QUESTION_TYPES, questionTypeLabel } from '@/lib/question-types';
import { resolveMediaUrl } from '@/lib/media';
import { PageHeader } from '@/components/admin/page-header';
import { DataTable, RetryBlock, type Column } from '@/components/admin/data-table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

type Question = {
  id: string;
  type: string;
  status: string;
  content: { text?: string; options?: string[]; imageUrl?: string | null; images?: string[] };
  correctAnswer?: unknown;
  gradeId: string;
  subjectId: string;
  grade: { label: string; isActive?: boolean };
  subject: { name: string; isActive?: boolean };
};

type FormState = {
  text: string;
  type: string;
  options: string;
  correctAnswer: string;
  gradeId: string;
  subjectId: string;
  imageUrl: string;
  images: string;
};

const emptyForm: FormState = {
  text: '',
  type: 'single_mcq',
  options: 'A|B|C|D',
  correctAnswer: 'A',
  gradeId: '',
  subjectId: '',
  imageUrl: '',
  images: '',
};

export function QuestionsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const debouncedQ = useDebounce(q, 400);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [importing, setImporting] = useState(false);
  const [uploading, setUploading] = useState(false);

  const meta = useQuery({
    queryKey: ['q-meta'],
    enabled: !!token,
    queryFn: async () => {
      const [grades, subjects] = await Promise.all([
        api<{ grades: { id: string; label: string; isActive: boolean }[] }>('/api/settings/grades', { token }),
        api<{ subjects: { id: string; name: string; isActive: boolean }[] }>('/api/settings/subjects', { token }),
      ]);
      return { grades: grades.grades, subjects: subjects.subjects };
    },
  });

  const activeGrades = useMemo(
    () => (meta.data?.grades ?? []).filter((g) => g.isActive !== false),
    [meta.data?.grades],
  );
  const activeSubjects = useMemo(
    () => (meta.data?.subjects ?? []).filter((s) => s.isActive !== false),
    [meta.data?.subjects],
  );

  const questions = useQuery({
    queryKey: ['questions'],
    enabled: !!token,
    queryFn: () => api<{ questions: Question[] }>('/api/questions', { token }),
  });

  const filtered = useMemo(() => {
    const list = questions.data?.questions ?? [];
    if (!debouncedQ) return list;
    const needle = debouncedQ.toLowerCase();
    return list.filter(
      (item) =>
        (item.content.text ?? '').toLowerCase().includes(needle) ||
        questionTypeLabel(item.type).toLowerCase().includes(needle) ||
        item.type.includes(needle) ||
        item.subject.name.toLowerCase().includes(needle),
    );
  }, [questions.data, debouncedQ]);

  const saveMut = useMutation({
    mutationFn: () => {
      const opts = form.options
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      const imageUrls = form.images
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean);
      let answer: unknown = form.correctAnswer;
      if (form.type === 'multiple_mcq') {
        answer = form.correctAnswer.split('|').map((s) => s.trim());
      } else if (form.type === 'image_selection') {
        answer = form.correctAnswer
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (form.type === 'numerical') {
        answer = Number(form.correctAnswer);
      }

      const content: Record<string, unknown> = { text: form.text };
      if (form.imageUrl.trim()) content.imageUrl = form.imageUrl.trim();
      else content.imageUrl = null;

      if (form.type === 'image_selection') {
        content.images = opts.map((label, i) => ({
          id: String.fromCharCode(97 + i),
          label,
          url: imageUrls[i] || null,
        }));
      } else {
        content.options = opts;
      }

      const body = {
        gradeId: form.gradeId,
        subjectId: form.subjectId,
        type: form.type,
        content,
        correctAnswer: answer,
      };
      if (editingId) {
        return api(`/api/questions/${editingId}`, { method: 'PATCH', token, body: JSON.stringify(body) });
      }
      return api('/api/questions', { method: 'POST', token, body: JSON.stringify(body) });
    },
    onSuccess: () => {
      toast.success(editingId ? 'Question updated' : 'Question added');
      qc.invalidateQueries({ queryKey: ['questions'] });
      setOpen(false);
      setEditingId(null);
      setForm(emptyForm);
    },
    onError: (e: Error) => toast.error(e.message || 'Save failed'),
  });

  async function importFile(file: File) {
    setImporting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/questions/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Import failed');
      toast.success(`Imported ${data.created} questions`);
      qc.invalidateQueries({ queryKey: ['questions'] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  async function uploadImage(file: File, target: 'imageUrl' | 'images') {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_URL}/api/questions/upload-image`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');
      const url = data.url as string;
      if (target === 'imageUrl') {
        setForm((f) => ({ ...f, imageUrl: url }));
      } else {
        setForm((f) => ({
          ...f,
          images: f.images ? `${f.images}|${url}` : url,
        }));
      }
      toast.success('Image uploaded');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  function openEdit(row: Question) {
    setEditingId(row.id);
    const imageItems = (row.content.images ?? []) as Array<string | { id?: string; label?: string; url?: string | null }>;
    const optionLabels =
      row.type === 'image_selection'
        ? imageItems.map((img, i) => (typeof img === 'string' ? `Option ${i + 1}` : img.label || img.id || `Option ${i + 1}`))
        : (row.content.options ?? []);
    const imageUrlList = imageItems.map((img) => (typeof img === 'string' ? img : img.url || '')).filter(Boolean);
    setForm({
      text: row.content.text ?? '',
      type: row.type,
      options: optionLabels.join('|'),
      correctAnswer: Array.isArray(row.correctAnswer)
        ? row.correctAnswer.join('|')
        : String(row.correctAnswer ?? ''),
      gradeId: row.gradeId,
      subjectId: row.subjectId,
      imageUrl: row.content.imageUrl ?? '',
      images: imageUrlList.join('|'),
    });
    setOpen(true);
  }

  const columns = useMemo<Column<Question>[]>(
    () => [
      {
        key: 'text',
        header: 'Question',
        cell: (row) => <span className="line-clamp-2 max-w-md font-medium">{row.content.text}</span>,
      },
      { key: 'meta', header: 'Grade / Subject', cell: (row) => `${row.grade.label} · ${row.subject.name}` },
      {
        key: 'type',
        header: 'Type',
        cell: (row) => <Badge tone="default">{questionTypeLabel(row.type)}</Badge>,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (row) => <Badge tone={row.status === 'active' ? 'success' : 'danger'}>{row.status}</Badge>,
      },
      {
        key: 'actions',
        header: '',
        cell: (row) => (
          <Button size="sm" variant="outline" onClick={() => openEdit(row)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
        ),
      },
    ],
    [],
  );

  function onSave(e: FormEvent) {
    e.preventDefault();
    saveMut.mutate();
  }

  const previewUrl = resolveMediaUrl(form.imageUrl);
  const needsOptions = !['short_text', 'long_text', 'numerical'].includes(form.type);

  return (
    <div>
      <PageHeader
        title="Question bank"
        description="Create, edit, and bulk-import questions for every grade and subject."
        actions={
          <>
            <Button variant="outline" asChild>
              <a href={`${API_URL}/api/questions/samples/csv`}>
                <Download className="h-4 w-4" />
                Sample CSV
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={`${API_URL}/api/questions/samples/xlsx`}>
                <Download className="h-4 w-4" />
                Sample Excel
              </a>
            </Button>
            <label>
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
                setForm(emptyForm);
                setOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add question
            </Button>
          </>
        }
      />

      <div className="mb-4 max-w-md">
        <Input placeholder="Search questions…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {questions.isError ? (
        <RetryBlock
          message={questions.error instanceof Error ? questions.error.message : 'Failed to load questions.'}
          onRetry={() => questions.refetch()}
        />
      ) : (
        <DataTable
          columns={columns}
          rows={filtered}
          loading={questions.isPending}
          emptyTitle="No questions yet"
          emptyDescription="Add a question or import a sample file."
        />
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="max-w-xl">
          <SheetHeader>
            <SheetTitle>{editingId ? 'Edit question' : 'Add question'}</SheetTitle>
          </SheetHeader>
          <form onSubmit={onSave}>
            <SheetBody className="space-y-4">
              <div className="space-y-2">
                <Label>Question text</Label>
                <Textarea required value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Type</Label>
                <select
                  className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  {QUESTION_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <Label>Question image (optional)</Label>
                <Input
                  placeholder="https://… or /uploads/…"
                  value={form.imageUrl}
                  onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                />
                <div className="flex flex-wrap gap-2">
                  <label>
                    <Button type="button" size="sm" variant="outline" asChild disabled={uploading}>
                      <span>
                        {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                        Upload image
                      </span>
                    </Button>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0], 'imageUrl')}
                    />
                  </label>
                  {form.imageUrl ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setForm({ ...form, imageUrl: '' })}
                    >
                      <Trash2 className="h-4 w-4" />
                      Clear
                    </Button>
                  ) : null}
                </div>
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt="Preview"
                    className="mt-2 max-h-40 rounded-lg border border-border object-contain"
                  />
                ) : null}
              </div>

              {needsOptions || form.type === 'image_selection' ? (
                <div className="space-y-2">
                  <Label>
                    {form.type === 'image_selection'
                      ? 'Option labels (Cat|Car|Dog) — answers use a|b|c…'
                      : 'Options (separated by |)'}
                  </Label>
                  <Input value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />
                </div>
              ) : null}

              {form.type === 'image_selection' ? (
                <div className="space-y-2">
                  <Label>Option image URLs (same order, separated by |)</Label>
                  <Input
                    value={form.images}
                    onChange={(e) => setForm({ ...form, images: e.target.value })}
                    placeholder="/uploads/a.png|https://example.com/b.png"
                  />
                  <label>
                    <Button type="button" size="sm" variant="outline" asChild disabled={uploading}>
                      <span>
                        <ImagePlus className="h-4 w-4" />
                        Add uploaded option image
                      </span>
                    </Button>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => e.target.files?.[0] && uploadImage(e.target.files[0], 'images')}
                    />
                  </label>
                </div>
              ) : null}

              <div className="space-y-2">
                <Label>
                  Correct answer
                  {form.type === 'image_selection' ? ' (option ids, e.g. a|c)' : ''}
                </Label>
                <Input
                  value={form.correctAnswer}
                  onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Grade</Label>
                  <select
                    required
                    className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                    value={form.gradeId}
                    onChange={(e) => setForm({ ...form, gradeId: e.target.value })}
                  >
                    <option value="">Select</option>
                    {activeGrades.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-2">
                  <Label>Subject</Label>
                  <select
                    required
                    className="flex h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                    value={form.subjectId}
                    onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                  >
                    <option value="">Select</option>
                    {activeSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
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
    </div>
  );
}
