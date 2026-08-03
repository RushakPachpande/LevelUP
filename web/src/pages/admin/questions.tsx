import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { API_URL, api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const TYPES = [
  'single_mcq',
  'multiple_mcq',
  'true_false',
  'numerical',
  'short_text',
  'long_text',
  'image_mcq',
  'image_selection',
];

export function QuestionsPage() {
  const { token } = useAuth();
  const qc = useQueryClient();
  const [text, setText] = useState('');
  const [type, setType] = useState('single_mcq');
  const [options, setOptions] = useState('A|B|C|D');
  const [correctAnswer, setCorrectAnswer] = useState('A');
  const [gradeId, setGradeId] = useState('');
  const [subjectId, setSubjectId] = useState('');

  const meta = useQuery({
    queryKey: ['q-meta'],
    queryFn: async () => {
      const [grades, subjects] = await Promise.all([
        api<{ grades: { id: string; label: string }[] }>('/api/settings/grades', { token }),
        api<{ subjects: { id: string; name: string }[] }>('/api/settings/subjects', { token }),
      ]);
      return { grades: grades.grades, subjects: subjects.subjects };
    },
  });

  const questions = useQuery({
    queryKey: ['questions'],
    queryFn: () =>
      api<{
        questions: {
          id: string;
          type: string;
          content: { text?: string };
          grade: { label: string };
          subject: { name: string };
          status: string;
        }[];
      }>('/api/questions', { token }),
  });

  const createMut = useMutation({
    mutationFn: () => {
      const opts = options.split('|').map((s) => s.trim()).filter(Boolean);
      let answer: unknown = correctAnswer;
      if (type === 'multiple_mcq' || type === 'image_selection') {
        answer = correctAnswer.split('|').map((s) => s.trim());
      } else if (type === 'numerical') {
        answer = Number(correctAnswer);
      }
      return api('/api/questions', {
        method: 'POST',
        token,
        body: JSON.stringify({
          gradeId,
          subjectId,
          type,
          content: { text, options: opts },
          correctAnswer: answer,
        }),
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['questions'] }),
  });

  async function importFile(file: File) {
    const fd = new FormData();
    fd.append('file', file);
    await fetch(`${API_URL}/api/questions/import`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: fd,
    });
    qc.invalidateQueries({ queryKey: ['questions'] });
  }

  function onCreate(e: FormEvent) {
    e.preventDefault();
    createMut.mutate();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Question bank</h2>
        <div className="flex flex-wrap gap-2 text-sm">
          <a className="text-brand-700 underline" href={`${API_URL}/api/questions/samples/csv`}>
            Sample CSV
          </a>
          <a className="text-brand-700 underline" href={`${API_URL}/api/questions/samples/xlsx`}>
            Sample Excel
          </a>
          <label className="cursor-pointer rounded-lg border border-black/10 bg-white px-3 py-2">
            Import
            <input
              type="file"
              className="hidden"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
            />
          </label>
        </div>
      </div>

      <Card>
        <form className="grid gap-3" onSubmit={onCreate}>
          <textarea
            className="min-h-24 rounded-lg border border-black/10 p-3"
            placeholder="Question text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            required
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <select className="rounded-lg border border-black/10 px-3 py-2" value={type} onChange={(e) => setType(e.target.value)}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Input placeholder="Options A|B|C|D" value={options} onChange={(e) => setOptions(e.target.value)} />
            <Input placeholder="Correct answer (use | for multi)" value={correctAnswer} onChange={(e) => setCorrectAnswer(e.target.value)} />
            <select className="rounded-lg border border-black/10 px-3 py-2" value={gradeId} onChange={(e) => setGradeId(e.target.value)} required>
              <option value="">Grade</option>
              {(meta.data?.grades ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
            <select className="rounded-lg border border-black/10 px-3 py-2" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} required>
              <option value="">Subject</option>
              {(meta.data?.subjects ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <Button type="submit">Add question</Button>
        </form>
      </Card>

      <Card>
        <div className="space-y-3">
          {(questions.data?.questions ?? []).map((q) => (
            <div key={q.id} className="border-b border-black/5 pb-3">
              <p className="font-medium">{q.content.text}</p>
              <p className="text-sm text-muted">
                {q.grade.label} · {q.subject.name} · {q.type} · {q.status}
              </p>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
