import { PrismaClient, QuestionType, SubjectCode } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { SUBJECT_ORDER } from '@levelup/shared';

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash('admin123', 10);

  const platform = await prisma.user.upsert({
    where: { email: 'admin@levelup.local' },
    update: {},
    create: {
      email: 'admin@levelup.local',
      passwordHash,
      name: 'Platform Admin',
      role: 'platform_admin',
    },
  });

  const school = await prisma.school.upsert({
    where: { code: 'demo' },
    update: {},
    create: {
      name: 'Demo High School',
      code: 'demo',
    },
  });

  await prisma.user.upsert({
    where: { email: 'school@demo.local' },
    update: {},
    create: {
      email: 'school@demo.local',
      passwordHash,
      name: 'School Admin',
      role: 'school_admin',
      schoolId: school.id,
    },
  });

  const students = [
    { registrationId: 'STU5001', name: 'Aarav Sharma', grade: 5 },
    { registrationId: 'STU5002', name: 'Diya Patel', grade: 5 },
    { registrationId: 'STU6001', name: 'Rohan Mehta', grade: 6 },
  ];
  for (const s of students) {
    await prisma.student.upsert({
      where: {
        schoolId_registrationId: { schoolId: school.id, registrationId: s.registrationId },
      },
      update: {},
      create: { ...s, schoolId: school.id, email: `${s.registrationId.toLowerCase()}@demo.local` },
    });
  }

  const sampleQuestions: {
    subject: SubjectCode;
    type: QuestionType;
    text: string;
    options?: { id: string; text: string }[];
    correctAnswer: unknown;
  }[] = [];

  for (const subject of SUBJECT_ORDER as SubjectCode[]) {
    for (let i = 1; i <= 12; i++) {
      sampleQuestions.push({
        subject,
        type: QuestionType.single_mcq,
        text: `${subject} sample question ${i} for grade 5`,
        options: [
          { id: 'a', text: 'Option A' },
          { id: 'b', text: 'Option B' },
          { id: 'c', text: 'Option C' },
          { id: 'd', text: 'Option D' },
        ],
        correctAnswer: 'a',
      });
    }
    sampleQuestions.push({
      subject,
      type: QuestionType.true_false,
      text: `${subject} true/false sample`,
      options: [
        { id: 'true', text: 'True' },
        { id: 'false', text: 'False' },
      ],
      correctAnswer: true,
    });
    sampleQuestions.push({
      subject,
      type: QuestionType.numerical,
      text: `${subject} numerical sample: 2 + 2 = ?`,
      correctAnswer: 4,
    });
    sampleQuestions.push({
      subject,
      type: QuestionType.short_text,
      text: `${subject} short text sample`,
      correctAnswer: null,
    });
  }

  const existing = await prisma.question.count({ where: { schoolId: school.id, grade: 5 } });
  if (existing === 0) {
    for (const q of sampleQuestions) {
      await prisma.question.create({
        data: {
          schoolId: school.id,
          grade: 5,
          subject: q.subject,
          type: q.type,
          content: { text: q.text, options: q.options },
          correctAnswer: q.correctAnswer === null ? undefined : (q.correctAnswer as object),
          createdById: platform.id,
        },
      });
    }
  }

  let assessment = await prisma.assessment.findFirst({
    where: { schoolId: school.id, grade: 5, name: 'Grade 5 Demo Assessment' },
  });
  if (!assessment) {
    assessment = await prisma.assessment.create({
      data: {
        schoolId: school.id,
        name: 'Grade 5 Demo Assessment',
        grade: 5,
        questionsPerSubject: 5,
        timerMinutes: 60,
        warningMinutes: 5,
        instructions: 'Answer all questions. You cannot go back. Good luck!',
        status: 'published',
        subjects: {
          create: SUBJECT_ORDER.map((subject, index) => ({
            subject: subject as SubjectCode,
            sortOrder: index + 1,
          })),
        },
      },
    });
  } else if (assessment.status !== 'published') {
    await prisma.assessment.update({
      where: { id: assessment.id },
      data: { status: 'published' },
    });
  }

  console.log('Seed complete');
  console.log('Platform admin: admin@levelup.local / admin123');
  console.log('School admin: school@demo.local / admin123');
  console.log('Student login: schoolCode=demo registrationId=STU5001');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
