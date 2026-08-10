import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, QuestionType } from '@prisma/client';

const prisma = new PrismaClient();

type SampleQuestion = {
  subjectIdx: number;
  type: QuestionType;
  text: string;
  options?: string[];
  images?: { id: string; label: string; url: null }[];
  imageUrl?: null;
  answer: unknown;
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Build a varied bank of `count` questions, covering all subjects when possible. */
function buildRandomQuestions(count: number, subjectCount: number, gradeLevel: number): SampleQuestion[] {
  const types: QuestionType[] = [
    'single_mcq',
    'multiple_mcq',
    'true_false',
    'numerical',
    'short_text',
    'long_text',
    'image_mcq',
    'image_selection',
  ];
  const questions: SampleQuestion[] = [];

  for (let n = 1; n <= count; n++) {
    const subjectIdx = (n - 1) % subjectCount;
    const type = pick(types);
    const label = `G${gradeLevel} Q${n}`;

    switch (type) {
      case 'single_mcq': {
        const options = shuffle(['Alpha', 'Beta', 'Gamma', 'Delta']);
        questions.push({
          subjectIdx,
          type,
          text: `${label}: Which option is correct for this single-choice item?`,
          options,
          answer: options[0],
        });
        break;
      }
      case 'multiple_mcq': {
        const options = ['Red', 'Blue', 'Green', 'Yellow'];
        const answer = shuffle(options).slice(0, 2).sort();
        questions.push({
          subjectIdx,
          type,
          text: `${label}: Select all correct options.`,
          options,
          answer,
        });
        break;
      }
      case 'true_false': {
        const answer = pick(['True', 'False']);
        questions.push({
          subjectIdx,
          type,
          text: `${label}: This statement is accurate for Grade ${gradeLevel}.`,
          options: ['True', 'False'],
          answer,
        });
        break;
      }
      case 'numerical': {
        const a = 10 + (n % 20);
        const b = 3 + (gradeLevel % 5);
        questions.push({
          subjectIdx,
          type,
          text: `${label}: What is ${a} + ${b}?`,
          answer: a + b,
        });
        break;
      }
      case 'short_text': {
        questions.push({
          subjectIdx,
          type,
          text: `${label}: Write a short answer for this Grade ${gradeLevel} prompt.`,
          answer: `answer-${gradeLevel}-${n}`,
        });
        break;
      }
      case 'long_text': {
        questions.push({
          subjectIdx,
          type,
          text: `${label}: Explain your reasoning in a few sentences.`,
          answer: `Sample long answer for grade ${gradeLevel} question ${n}.`,
        });
        break;
      }
      case 'image_mcq': {
        const options = shuffle(['Cell', 'Atom', 'Planet', 'Circuit']);
        questions.push({
          subjectIdx,
          type,
          text: `${label}: What does this diagram represent? (placeholder image)`,
          imageUrl: null,
          options,
          answer: options[0],
        });
        break;
      }
      case 'image_selection': {
        const images = [
          { id: 'a', label: 'Option A', url: null },
          { id: 'b', label: 'Option B', url: null },
          { id: 'c', label: 'Option C', url: null },
          { id: 'd', label: 'Option D', url: null },
        ];
        questions.push({
          subjectIdx,
          type,
          text: `${label}: Select all matching images (placeholder).`,
          images,
          answer: shuffle(images.map((img) => img.id)).slice(0, 2).sort(),
        });
        break;
      }
      default:
        break;
    }
  }

  return questions;
}

async function main() {
  await prisma.attemptResponse.deleteMany();
  await prisma.subjectAttempt.deleteMany();
  await prisma.assessmentSubject.deleteMany();
  await prisma.assessment.deleteMany();
  await prisma.question.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.authSession.deleteMany();
  await prisma.trustedDevice.deleteMany();
  await prisma.student.deleteMany();
  await prisma.user.deleteMany();
  await prisma.subject.deleteMany();
  await prisma.grade.deleteMany();
  await prisma.school.deleteMany();

  const school = await prisma.school.create({
    data: { name: 'Demo School', code: 'DEMO' },
  });

  const grades = await Promise.all(
    [5, 6, 7, 8].map((level, i) =>
      prisma.grade.create({
        data: {
          schoolId: school.id,
          label: `Grade ${level}`,
          level,
          sortOrder: i + 1,
        },
      }),
    ),
  );

  const subjectDefs = [
    { code: 'english', name: 'English', sortOrder: 1 },
    { code: 'mathematics', name: 'Mathematics', sortOrder: 2 },
    { code: 'science', name: 'Science', sortOrder: 3 },
    { code: 'social_science', name: 'Social Science', sortOrder: 4 },
  ];
  const subjects = await Promise.all(
    subjectDefs.map((s) =>
      prisma.subject.create({
        data: { schoolId: school.id, ...s },
      }),
    ),
  );

  const passwordHash = await bcrypt.hash('Admin@123', 10);
  await prisma.user.create({
    data: {
      email: 'admin@levelup.local',
      passwordHash,
      name: 'Demo Admin',
      role: 'admin',
      schoolId: school.id,
    },
  });
  await prisma.user.create({
    data: {
      email: 'master@levelup.local',
      passwordHash,
      name: 'Demo Master',
      role: 'master',
      schoolId: school.id,
    },
  });

  const studentNamesByGrade: Record<number, string[]> = {
    5: ['Asha Verma', 'Rohan Patel', 'Meera Singh'],
    6: ['Kabir Nair', 'Diya Sharma', 'Arjun Rao'],
    7: ['Isha Gupta', 'Vivaan Mehta', 'Ananya Iyer'],
    8: ['Neha Joshi', 'Kabir Khan', 'Sara Ali'],
  };

  const demoSchoolNames = ['Greenwood Public School', 'Riverside Academy'];

  const students = (
    await Promise.all(
      grades.flatMap((grade) =>
        (studentNamesByGrade[grade.level] ?? []).map((name, i) => {
          const registrationId = `REG${grade.level}00${i + 1}`;
          return prisma.student.create({
            data: {
              schoolId: school.id,
              gradeId: grade.id,
              registrationId,
              name,
              email: `${registrationId.toLowerCase()}@demo.school`,
              phone: '9000000000',
              schoolName: demoSchoolNames[i % demoSchoolNames.length],
            },
          });
        }),
      ),
    )
  );

  // Curated starter bank (Grade 5) plus random banks for every grade.
  const curatedBank: SampleQuestion[] = [
    {
      subjectIdx: 0,
      type: 'single_mcq',
      text: 'Which word is a noun?',
      options: ['quickly', 'happiness', 'run', 'blue'],
      answer: 'happiness',
    },
    {
      subjectIdx: 0,
      type: 'true_false',
      text: 'A verb describes an action.',
      options: ['True', 'False'],
      answer: 'True',
    },
    {
      subjectIdx: 0,
      type: 'short_text',
      text: 'Write a synonym for "happy".',
      answer: 'joyful',
    },
    {
      subjectIdx: 1,
      type: 'single_mcq',
      text: 'What is 7 × 8?',
      options: ['54', '56', '63', '64'],
      answer: '56',
    },
    {
      subjectIdx: 1,
      type: 'numerical',
      text: 'What is 15 + 27?',
      answer: 42,
    },
    {
      subjectIdx: 1,
      type: 'multiple_mcq',
      text: 'Select all even numbers.',
      options: ['2', '3', '4', '5'],
      answer: ['2', '4'],
    },
    {
      subjectIdx: 2,
      type: 'single_mcq',
      text: 'Water freezes at what Celsius temperature?',
      options: ['0', '10', '32', '100'],
      answer: '0',
    },
    {
      subjectIdx: 2,
      type: 'true_false',
      text: 'The Sun is a star.',
      options: ['True', 'False'],
      answer: 'True',
    },
    {
      subjectIdx: 2,
      type: 'long_text',
      text: 'Explain why plants need sunlight.',
      answer: 'Photosynthesis',
    },
    {
      subjectIdx: 3,
      type: 'single_mcq',
      text: 'Which is a continent?',
      options: ['Pacific', 'Asia', 'Amazon', 'Sahara'],
      answer: 'Asia',
    },
    {
      subjectIdx: 3,
      type: 'true_false',
      text: 'India is in Asia.',
      options: ['True', 'False'],
      answer: 'True',
    },
    {
      subjectIdx: 3,
      type: 'single_mcq',
      text: 'Who is the head of a state government in India?',
      options: ['President', 'Chief Minister', 'Mayor', 'Speaker'],
      answer: 'Chief Minister',
    },
  ];

  const QUESTIONS_PER_GRADE = 20;
  // 5 per subject × 4 subjects = 20 questions drawn randomly at attempt time
  const QUESTIONS_PER_SUBJECT = 5;

  const assessmentTemplates = [
    {
      suffix: 'Practice Quiz',
      timerMinutes: 45,
      warningMinutes: 5,
      status: 'published' as const,
      passingScore: 40,
      showScoresToStudent: true,
    },
    {
      suffix: 'Midterm Assessment',
      timerMinutes: 60,
      warningMinutes: 5,
      status: 'published' as const,
      passingScore: 40,
      showScoresToStudent: true,
    },
    {
      suffix: 'Final Assessment',
      timerMinutes: 90,
      warningMinutes: 10,
      status: 'draft' as const,
      passingScore: 50,
      showScoresToStudent: false,
    },
  ];

  const createdAssessments: string[] = [];
  let totalQuestions = 0;

  for (const grade of grades) {
    const bank =
      grade.level === 5
        ? [...curatedBank, ...buildRandomQuestions(QUESTIONS_PER_GRADE, subjects.length, grade.level)]
        : buildRandomQuestions(QUESTIONS_PER_GRADE, subjects.length, grade.level);

    for (const item of bank) {
      await prisma.question.create({
        data: {
          schoolId: school.id,
          gradeId: grade.id,
          subjectId: subjects[item.subjectIdx].id,
          type: item.type,
          content: {
            text: item.text,
            ...(item.options ? { options: item.options } : {}),
            ...(item.images ? { images: item.images } : {}),
            ...(item.type === 'image_mcq' ? { imageUrl: item.imageUrl ?? null } : {}),
          },
          correctAnswer: item.answer as object,
          status: 'active',
        },
      });
      totalQuestions += 1;
    }

    for (const template of assessmentTemplates) {
      const assessment = await prisma.assessment.create({
        data: {
          schoolId: school.id,
          name: `Grade ${grade.level} ${template.suffix}`,
          gradeId: grade.id,
          questionsPerSubject: QUESTIONS_PER_SUBJECT,
          timerMinutes: template.timerMinutes,
          warningMinutes: template.warningMinutes,
          shuffleQuestions: true,
          shuffleOptions: true,
          passingScore: template.passingScore,
          showScoresToStudent: template.showScoresToStudent,
          instructions:
            'Answer each question carefully. You cannot go back. The timer will auto-submit when time runs out.',
          status: template.status,
          subjects: {
            create: subjects.map((s, i) => ({
              subjectId: s.id,
              sortOrder: i + 1,
            })),
          },
        },
      });
      createdAssessments.push(assessment.name);
    }
  }

  console.log('Seed complete');
  console.log({
    school: school.code,
    admin: 'admin@levelup.local / Admin@123',
    master: 'master@levelup.local / Admin@123',
    students: students.map((s) => s.registrationId),
    questions: totalQuestions,
    assessments: createdAssessments,
    note: `${QUESTIONS_PER_SUBJECT} questions/subject × ${subjects.length} subjects = ${QUESTIONS_PER_SUBJECT * subjects.length} questions per attempt (random from bank)`,
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
