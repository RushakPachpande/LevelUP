import { z } from 'zod';

export const Role = {
  PLATFORM_ADMIN: 'platform_admin',
  SCHOOL_ADMIN: 'school_admin',
  STUDENT: 'student',
} as const;
export type Role = (typeof Role)[keyof typeof Role];

export const Grade = {
  G5: 5,
  G6: 6,
  G7: 7,
  G8: 8,
} as const;
export type Grade = (typeof Grade)[keyof typeof Grade];

export const SubjectCode = {
  ENGLISH: 'english',
  MATHEMATICS: 'mathematics',
  SCIENCE: 'science',
  SOCIAL_SCIENCE: 'social_science',
} as const;
export type SubjectCode = (typeof SubjectCode)[keyof typeof SubjectCode];

export const SUBJECT_ORDER: SubjectCode[] = [
  SubjectCode.ENGLISH,
  SubjectCode.MATHEMATICS,
  SubjectCode.SCIENCE,
  SubjectCode.SOCIAL_SCIENCE,
];

export const SUBJECT_LABELS: Record<SubjectCode, string> = {
  english: 'English',
  mathematics: 'Mathematics',
  science: 'Science',
  social_science: 'Social Science',
};

export const QuestionType = {
  SINGLE_MCQ: 'single_mcq',
  MULTIPLE_MCQ: 'multiple_mcq',
  TRUE_FALSE: 'true_false',
  NUMERICAL: 'numerical',
  SHORT_TEXT: 'short_text',
  LONG_TEXT: 'long_text',
  IMAGE_MCQ: 'image_mcq',
  IMAGE_SELECTION: 'image_selection',
} as const;
export type QuestionType = (typeof QuestionType)[keyof typeof QuestionType];

export const OBJECTIVE_TYPES: QuestionType[] = [
  QuestionType.SINGLE_MCQ,
  QuestionType.MULTIPLE_MCQ,
  QuestionType.TRUE_FALSE,
  QuestionType.NUMERICAL,
  QuestionType.IMAGE_MCQ,
  QuestionType.IMAGE_SELECTION,
];

export const SUBJECTIVE_TYPES: QuestionType[] = [
  QuestionType.SHORT_TEXT,
  QuestionType.LONG_TEXT,
];

export const AssessmentStatus = {
  DRAFT: 'draft',
  PUBLISHED: 'published',
  CLOSED: 'closed',
} as const;
export type AssessmentStatus = (typeof AssessmentStatus)[keyof typeof AssessmentStatus];

export const AttemptStatus = {
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  SUBMITTED: 'submitted',
  AUTO_SUBMITTED: 'auto_submitted',
} as const;
export type AttemptStatus = (typeof AttemptStatus)[keyof typeof AttemptStatus];

export const StudentAssessmentStatus = {
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
} as const;
export type StudentAssessmentStatus =
  (typeof StudentAssessmentStatus)[keyof typeof StudentAssessmentStatus];

export const Difficulty = {
  EASY: 'easy',
  MEDIUM: 'medium',
  HARD: 'hard',
} as const;
export type Difficulty = (typeof Difficulty)[keyof typeof Difficulty];

export const QuestionOptionSchema = z.object({
  id: z.string(),
  text: z.string().optional(),
  imageUrl: z.string().optional(),
});

export const QuestionContentSchema = z.object({
  text: z.string(),
  imageUrl: z.string().optional(),
  options: z.array(QuestionOptionSchema).optional(),
});

export const CorrectAnswerSchema = z.union([
  z.string(),
  z.array(z.string()),
  z.number(),
  z.boolean(),
  z.null(),
]);

export const AdminLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const StudentLoginSchema = z.object({
  schoolCode: z.string().min(1),
  registrationId: z.string().min(1),
});

export const CreateSchoolSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(2).max(32).regex(/^[a-z0-9-]+$/),
});

export const CreateStudentSchema = z.object({
  registrationId: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email().optional().nullable(),
  phone: z.string().optional().nullable(),
  grade: z.union([z.literal(5), z.literal(6), z.literal(7), z.literal(8)]),
});

export const CreateQuestionSchema = z.object({
  grade: z.union([z.literal(5), z.literal(6), z.literal(7), z.literal(8)]),
  subject: z.enum(['english', 'mathematics', 'science', 'social_science']),
  type: z.enum([
    'single_mcq',
    'multiple_mcq',
    'true_false',
    'numerical',
    'short_text',
    'long_text',
    'image_mcq',
    'image_selection',
  ]),
  difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
  content: QuestionContentSchema,
  correctAnswer: CorrectAnswerSchema.optional().nullable(),
  explanation: z.string().optional().nullable(),
  tags: z.array(z.string()).default([]),
  status: z.enum(['active', 'inactive']).default('active'),
});

export const CreateAssessmentSchema = z.object({
  name: z.string().min(1),
  grade: z.union([z.literal(5), z.literal(6), z.literal(7), z.literal(8)]),
  questionsPerSubject: z.number().int().min(1).max(100).default(10),
  timerMinutes: z.number().int().min(1).max(300).default(60),
  warningMinutes: z.number().int().min(1).max(60).default(5),
  shuffleQuestions: z.boolean().default(true),
  shuffleOptions: z.boolean().default(true),
  passingScore: z.number().min(0).max(100).default(40),
  instructions: z.string().optional().nullable(),
  startsAt: z.string().datetime().optional().nullable(),
  endsAt: z.string().datetime().optional().nullable(),
});

export const SubmitAnswerSchema = z.object({
  questionId: z.string().uuid(),
  answer: z.union([z.string(), z.array(z.string()), z.number(), z.boolean(), z.null()]),
  timeSpentMs: z.number().int().min(0),
  meta: z
    .object({
      browser: z.string().optional(),
      device: z.string().optional(),
      networkState: z.string().optional(),
    })
    .optional(),
});

export type AdminLoginInput = z.infer<typeof AdminLoginSchema>;
export type StudentLoginInput = z.infer<typeof StudentLoginSchema>;
export type CreateSchoolInput = z.infer<typeof CreateSchoolSchema>;
export type CreateStudentInput = z.infer<typeof CreateStudentSchema>;
export type CreateQuestionInput = z.infer<typeof CreateQuestionSchema>;
export type CreateAssessmentInput = z.infer<typeof CreateAssessmentSchema>;
export type SubmitAnswerInput = z.infer<typeof SubmitAnswerSchema>;
