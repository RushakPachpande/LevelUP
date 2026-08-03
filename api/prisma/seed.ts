import bcrypt from 'bcryptjs';
import { PrismaClient, QuestionType } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  await prisma.attemptResponse.deleteMany();
  await prisma.subjectAttempt.deleteMany();
  await prisma.assessmentSubject.deleteMany();
  await prisma.assessment.deleteMany();
  await prisma.question.deleteMany();
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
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
      role: 'school_admin',
      schoolId: school.id,
    },
  });

  const grade5 = grades[0];
  const students = await Promise.all(
    [
      { registrationId: 'REG5001', name: 'Asha Verma' },
      { registrationId: 'REG5002', name: 'Rohan Patel' },
      { registrationId: 'REG5003', name: 'Meera Singh' },
    ].map((s) =>
      prisma.student.create({
        data: {
          schoolId: school.id,
          gradeId: grade5.id,
          registrationId: s.registrationId,
          name: s.name,
          email: `${s.registrationId.toLowerCase()}@demo.school`,
          phone: '9000000000',
        },
      }),
    ),
  );

  const sampleBank: { subjectIdx: number; type: QuestionType; text: string; options?: string[]; answer: unknown }[] = [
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

  // Extra questions so each subject has enough for assessment
  for (const subject of subjects) {
    for (let i = 1; i <= 8; i++) {
      sampleBank.push({
        subjectIdx: subjects.indexOf(subject),
        type: 'single_mcq',
        text: `${subject.name} practice question ${i}?`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        answer: 'Option A',
      });
    }
  }

  for (const item of sampleBank) {
    await prisma.question.create({
      data: {
        schoolId: school.id,
        gradeId: grade5.id,
        subjectId: subjects[item.subjectIdx].id,
        type: item.type,
        difficulty: 'medium',
        content: { text: item.text, options: item.options ?? [] },
        correctAnswer: item.answer as object,
        status: 'active',
      },
    });
  }

  // Also seed a few image_mcq / image_selection placeholders (no file)
  await prisma.question.create({
    data: {
      schoolId: school.id,
      gradeId: grade5.id,
      subjectId: subjects[2].id,
      type: 'image_mcq',
      content: {
        text: 'What does this diagram represent? (placeholder image)',
        imageUrl: null,
        options: ['Cell', 'Atom', 'Planet', 'Circuit'],
      },
      correctAnswer: 'Cell',
    },
  });

  await prisma.question.create({
    data: {
      schoolId: school.id,
      gradeId: grade5.id,
      subjectId: subjects[0].id,
      type: 'image_selection',
      content: {
        text: 'Select all images that show animals (placeholder).',
        images: [
          { id: 'a', label: 'Cat', url: null },
          { id: 'b', label: 'Car', url: null },
          { id: 'c', label: 'Dog', url: null },
        ],
      },
      correctAnswer: ['a', 'c'],
    },
  });

  const assessment = await prisma.assessment.create({
    data: {
      schoolId: school.id,
      name: 'Grade 5 Midterm Assessment',
      gradeId: grade5.id,
      questionsPerSubject: 5,
      timerMinutes: 60,
      warningMinutes: 5,
      shuffleQuestions: true,
      shuffleOptions: true,
      passingScore: 40,
      showScoresToStudent: true,
      instructions:
        'Answer each question carefully. You cannot go back. The timer will auto-submit when time runs out.',
      status: 'published',
      subjects: {
        create: subjects.map((s, i) => ({
          subjectId: s.id,
          sortOrder: i + 1,
        })),
      },
    },
  });

  console.log('Seed complete');
  console.log({
    school: school.code,
    admin: 'admin@levelup.local / Admin@123',
    students: students.map((s) => s.registrationId),
    assessment: assessment.name,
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
