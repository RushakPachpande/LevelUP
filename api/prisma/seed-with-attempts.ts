
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import {
  PrismaClient,
  QuestionType,
  AttemptStatus,
} from '@prisma/client';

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

type ComprehensionSet = {
  subjectIdx: number;
  title: string;
  body: string;
  questions: {
    text: string;
    options: [string, string, string, string];
    answer: string;
  }[];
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

/**
 * Generate a varied question bank.
 * Questions are distributed across all subjects.
 */
function buildRandomQuestions(
  count: number,
  subjectCount: number,
  gradeLevel: number,
): SampleQuestion[] {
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
        const options = shuffle([
          'Alpha',
          'Beta',
          'Gamma',
          'Delta',
        ]);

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
        const options = [
          'Red',
          'Blue',
          'Green',
          'Yellow',
        ];

        const answer = shuffle(options)
          .slice(0, 2)
          .sort();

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
        const options = shuffle([
          'Cell',
          'Atom',
          'Planet',
          'Circuit',
        ]);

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
          answer: shuffle(
            images.map((img) => img.id),
          ).slice(0, 2).sort(),
        });

        break;
      }

      default:
        break;
    }
  }

  return questions;
}

const ENGLISH_SOLAR: ComprehensionSet = {
  subjectIdx: 0,
  title: 'Solar Energy',
  body:
    'Solar energy is a renewable source of energy. It comes from the Sun and can be used to generate electricity without burning coal. Many homes use solar panels on their roofs to capture sunlight during the day. Unlike oil, solar energy does not produce smoke when it is used. The main challenge is that solar panels work best when the Sun is shining and produce less power at night.',
  questions: [
    {
      text: 'What is the main advantage of solar energy?',
      options: [
        'It requires coal',
        'It is renewable',
        'It produces oil',
        'It works only at night',
      ],
      answer: 'It is renewable',
    },
    {
      text: 'According to the passage, solar energy comes from:',
      options: [
        'Wind',
        'Water',
        'The Sun',
        'Coal',
      ],
      answer: 'The Sun',
    },
    {
      text: 'Why do solar panels produce less power at night?',
      options: [
        'They need oil to run',
        'They work best when the Sun is shining',
        'They burn coal after dark',
        'They produce smoke at night',
      ],
      answer: 'They work best when the Sun is shining',
    },
  ],
};

const SCIENCE_WATER: ComprehensionSet = {
  subjectIdx: 2,
  title: 'The Water Cycle',
  body:
    'The water cycle moves water around the Earth. Heat from the Sun causes water in rivers, lakes, and oceans to evaporate and become water vapour. When this vapour cools high in the air, it condenses into tiny droplets that form clouds. If the droplets grow heavy enough, they fall back to Earth as rain or snow. This water then flows back into rivers and the sea, and the cycle begins again.',
  questions: [
    {
      text: 'What causes water to evaporate in the water cycle?',
      options: [
        'Wind only',
        'Heat from the Sun',
        'The Moon',
        'Soil',
      ],
      answer: 'Heat from the Sun',
    },
    {
      text: 'Clouds form when water vapour:',
      options: [
        'Burns',
        'Turns into oil',
        'Cools and condenses',
        'Sinks into coal',
      ],
      answer: 'Cools and condenses',
    },
  ],
};

/**
 * Delete existing demo data in foreign-key-safe order.
 */
async function clearDatabase() {
  await prisma.attemptResponse.deleteMany();
  await prisma.subjectAttempt.deleteMany();

  await prisma.assessmentSubject.deleteMany();

  await prisma.question.deleteMany();

  // IMPORTANT:
  // Passages reference Subject, Grade and School.
  // Delete passages before deleting any of these.
  await prisma.passage.deleteMany();

  await prisma.assessment.deleteMany();

  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();

  await prisma.authSession.deleteMany();
  await prisma.trustedDevice.deleteMany();

  await prisma.student.deleteMany();
  await prisma.user.deleteMany();

  await prisma.subject.deleteMany();
  await prisma.grade.deleteMany();

  await prisma.school.deleteMany();
}

/**
 * Create comprehension passages and their questions.
 */
async function seedComprehensionSets(
  schoolId: string,
  gradeId: string,
  subjects: { id: string }[],
  sets: ComprehensionSet[],
): Promise<number> {
  let count = 0;

  for (const set of sets) {
    const subjectId = subjects[set.subjectIdx].id;

    const passage = await prisma.passage.create({
      data: {
        schoolId,
        gradeId,
        subjectId,
        title: set.title,
        body: set.body,
      },
    });

    for (let i = 0; i < set.questions.length; i++) {
      const q = set.questions[i];

      await prisma.question.create({
        data: {
          schoolId,
          gradeId,
          subjectId,
          type: 'comprehension_mcq',
          content: {
            text: q.text,
            options: q.options,
          },
          correctAnswer: q.answer,
          status: 'active',
          passageId: passage.id,
          sortOrder: i,
        },
      });

      count++;
    }
  }

  return count;
}

async function main() {
  console.log('Clearing existing demo data...');

  await clearDatabase();

  console.log('Creating demo school...');

  const school = await prisma.school.create({
    data: {
      name: 'Demo School',
      code: 'DEMO',
    },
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
    {
      code: 'english',
      name: 'English',
      sortOrder: 1,
    },
    {
      code: 'mathematics',
      name: 'Mathematics',
      sortOrder: 2,
    },
    {
      code: 'science',
      name: 'Science',
      sortOrder: 3,
    },
    {
      code: 'social_science',
      name: 'Social Science',
      sortOrder: 4,
    },
  ];

  const subjects = await Promise.all(
    subjectDefs.map((subject) =>
      prisma.subject.create({
        data: {
          schoolId: school.id,
          ...subject,
        },
      }),
    ),
  );

  console.log('Creating demo accounts...');

  const passwordHash = await bcrypt.hash(
    'Admin@123',
    10,
  );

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
    5: [
      'Asha Verma',
      'Rohan Patel',
      'Meera Singh',
    ],
    6: [
      'Kabir Nair',
      'Diya Sharma',
      'Arjun Rao',
    ],
    7: [
      'Isha Gupta',
      'Vivaan Mehta',
      'Ananya Iyer',
    ],
    8: [
      'Neha Joshi',
      'Kabir Khan',
      'Sara Ali',
    ],
  };

  const demoSchoolNames = [
    'Greenwood Public School',
    'Riverside Academy',
  ];

  console.log('Creating demo students...');

  const students = (
    await Promise.all(
      grades.flatMap((grade) =>
        (studentNamesByGrade[grade.level] ?? []).map(
          (name, i) => {
            const registrationId =
              `REG${grade.level}00${i + 1}`;

            return prisma.student.create({
              data: {
                schoolId: school.id,
                gradeId: grade.id,
                registrationId,
                name,
                email:
                  `${registrationId.toLowerCase()}@demo.school`,
                phone: '9000000000',
                schoolName:
                  demoSchoolNames[
                    i % demoSchoolNames.length
                  ],
              },
            });
          },
        ),
      ),
    )
  );

  console.log(
    `Created ${students.length} demo students.`,
  );

  const curatedBank: SampleQuestion[] = [
    {
      subjectIdx: 0,
      type: 'single_mcq',
      text: 'Which word is a noun?',
      options: [
        'quickly',
        'happiness',
        'run',
        'blue',
      ],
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
      options: [
        'President',
        'Chief Minister',
        'Mayor',
        'Speaker',
      ],
      answer: 'Chief Minister',
    },
  ];

  const QUESTIONS_PER_GRADE = 20;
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

  const createdAssessments: {
    id: string;
    name: string;
    gradeId: string;
    status: string;
    passingScore: number;
    timerMinutes: number;
  }[] = [];

  const questionIdsByGradeSubject = new Map<
    string,
    string[]
  >();

  let totalQuestions = 0;
  let totalComprehension = 0;

  console.log('Creating question banks...');

  for (const grade of grades) {
    const bank =
      grade.level === 5
        ? [
            ...curatedBank,
            ...buildRandomQuestions(
              QUESTIONS_PER_GRADE,
              subjects.length,
              grade.level,
            ),
          ]
        : buildRandomQuestions(
            QUESTIONS_PER_GRADE,
            subjects.length,
            grade.level,
          );

    for (const item of bank) {
      const question = await prisma.question.create({
        data: {
          schoolId: school.id,
          gradeId: grade.id,
          subjectId: subjects[item.subjectIdx].id,
          type: item.type,
          content: {
            text: item.text,
            ...(item.options
              ? { options: item.options }
              : {}),
            ...(item.images
              ? { images: item.images }
              : {}),
            ...(item.type === 'image_mcq'
              ? { imageUrl: item.imageUrl ?? null }
              : {}),
          },
          correctAnswer: item.answer as object,
          status: 'active',
        },
      });

      const key =
        `${grade.id}:${subjects[item.subjectIdx].id}`;

      const existing =
        questionIdsByGradeSubject.get(key) ?? [];

      existing.push(question.id);

      questionIdsByGradeSubject.set(key, existing);

      totalQuestions++;
    }

    const comprehensionCount =
      await seedComprehensionSets(
        school.id,
        grade.id,
        subjects,
        [
          ENGLISH_SOLAR,
          SCIENCE_WATER,
        ],
      );

    totalComprehension += comprehensionCount;
    totalQuestions += comprehensionCount;

    // Add comprehension questions to the question pools.
    const comprehensionQuestions =
      await prisma.question.findMany({
        where: {
          schoolId: school.id,
          gradeId: grade.id,
          type: 'comprehension_mcq',
        },
        select: {
          id: true,
          subjectId: true,
        },
      });

    for (const question of comprehensionQuestions) {
      const key =
        `${grade.id}:${question.subjectId}`;

      const existing =
        questionIdsByGradeSubject.get(key) ?? [];

      existing.push(question.id);

      questionIdsByGradeSubject.set(key, existing);
    }

    for (const template of assessmentTemplates) {
      const assessment =
        await prisma.assessment.create({
          data: {
            schoolId: school.id,
            name:
              `Grade ${grade.level} ${template.suffix}`,
            gradeId: grade.id,
            questionsPerSubject:
              QUESTIONS_PER_SUBJECT,
            timerMinutes: template.timerMinutes,
            warningMinutes: template.warningMinutes,
            shuffleQuestions: true,
            shuffleOptions: true,
            passingScore: template.passingScore,
            showScoresToStudent:
              template.showScoresToStudent,
            instructions:
              'Answer each question carefully. You cannot go back. The timer will auto-submit when time runs out.',
            status: template.status,
            subjects: {
              create: subjects.map((subject, i) => ({
                subjectId: subject.id,
                sortOrder: i + 1,
              })),
            },
          },
        });

      createdAssessments.push({
        id: assessment.id,
        name: assessment.name,
        gradeId: grade.id,
        status: template.status,
        passingScore: template.passingScore,
        timerMinutes: template.timerMinutes,
      });
    }
  }

  console.log(
    `Created ${totalQuestions} questions.`,
  );

  console.log(
    `Created ${createdAssessments.length} assessments.`,
  );

  console.log('Generating demo assessment reports...');

  let totalAttempts = 0;
  let totalResponses = 0;

  const performanceLevels = [
    0.92,
    0.84,
    0.76,
    0.64,
    0.48,
    0.36,
  ];

  for (const assessment of createdAssessments) {
    if (assessment.status !== 'published') {
      continue;
    }

    const gradeStudents = students.filter(
      (student) =>
        student.gradeId === assessment.gradeId,
    );

    for (let studentIndex = 0;
      studentIndex < gradeStudents.length;
      studentIndex++
    ) {
      const student = gradeStudents[studentIndex];

      // Different students receive different scores.
      const accuracy =
        performanceLevels[
          (studentIndex + createdAssessments.indexOf(assessment)) %
          performanceLevels.length
        ];

      for (const subject of subjects) {
        const key =
          `${assessment.gradeId}:${subject.id}`;

        const questionPool =
          questionIdsByGradeSubject.get(key) ?? [];

        if (questionPool.length === 0) {
          continue;
        }

        const selectedQuestionIds = shuffle(
          questionPool,
        ).slice(
          0,
          Math.min(
            assessment.name.includes('Practice')
              ? QUESTIONS_PER_SUBJECT
              : QUESTIONS_PER_SUBJECT,
            questionPool.length,
          ),
        );

        const selectedQuestions =
          await prisma.question.findMany({
            where: {
              id: {
                in: selectedQuestionIds,
              },
            },
          });

        const now = new Date();

        const durationSeconds =
          Math.floor(
            assessment.timerMinutes *
            60 *
            (0.45 + Math.random() * 0.4),
          );

        const startedAt = new Date(
          now.getTime() -
          durationSeconds * 1000,
        );

        const deadlineAt = new Date(
          startedAt.getTime() +
          assessment.timerMinutes * 60 * 1000,
        );

        const correctCount = Math.round(
          selectedQuestions.length * accuracy,
        );

        const attempt =
          await prisma.subjectAttempt.create({
            data: {
              schoolId: school.id,
              assessmentId: assessment.id,
              studentId: student.id,
              subjectId: subject.id,
              status: AttemptStatus.submitted,
              questionOrder: selectedQuestionIds,
              currentIndex: selectedQuestionIds.length,
              startedAt,
              deadlineAt,
              submittedAt: new Date(
                startedAt.getTime() +
                durationSeconds * 1000,
              ),
              score: correctCount,
              maxScore: selectedQuestionIds.length,
              autoSubmitted: false,
              unansweredCount: 0,
            },
          });

        totalAttempts++;

        const responseData = selectedQuestions.map(
          (question, questionIndex) => {
            const content = question.content as {
              options?: string[];
              images?: {
                id: string;
                label: string;
                url: null;
              }[];
            };

            const correctAnswer =
              question.correctAnswer;

            const isCorrect =
              questionIndex < correctCount;

            let answer: unknown;

            if (isCorrect) {
              answer = correctAnswer;
            } else {
              // Use a deliberately incorrect answer.
              switch (question.type) {
                case 'single_mcq':
                case 'true_false':
                  answer = '__incorrect_answer__';
                  break;

                case 'multiple_mcq':
                  answer = ['__incorrect__'];
                  break;

                case 'numerical':
                  answer =
                    Number(correctAnswer) + 100;
                  break;

                case 'image_selection':
                  answer = ['__incorrect__'];
                  break;

                case 'comprehension_mcq':
                  answer = '__incorrect_answer__';
                  break;

                default:
                  answer = 'Incorrect demo response';
              }
            }

            return {
              attemptId: attempt.id,
              questionId: question.id,
              answer: answer as object,
              isCorrect,
              needsReview:
                question.type === 'short_text' ||
                question.type === 'long_text',
              timeSpentMs:
                Math.floor(
                  durationSeconds * 1000 /
                  selectedQuestions.length,
                ),
              answeredAt: new Date(
                startedAt.getTime() +
                (questionIndex + 1) *
                durationSeconds *
                1000 /
                selectedQuestions.length,
              ),
            };
          },
        );

        if (responseData.length > 0) {
          await prisma.attemptResponse.createMany({
            data: responseData,
          });

          totalResponses += responseData.length;
        }
      }
    }
  }

  console.log('\n===================================');
  console.log('        SEED COMPLETED');
  console.log('===================================\n');

  console.log({
    school: school.code,

    admin:
      'admin@levelup.local / Admin@123',

    master:
      'master@levelup.local / Admin@123',

    students: students.map((student) => ({
      name: student.name,
      registrationId: student.registrationId,
      gradeId: student.gradeId,
    })),

    grades: grades.map((grade) => grade.label),

    subjects: subjects.map(
      (subject) => subject.name,
    ),

    questions: totalQuestions,

    comprehensionQuestions:
      totalComprehension,

    assessments: createdAssessments.map(
      (assessment) => assessment.name,
    ),

    demoReports: {
      attempts: totalAttempts,
      responses: totalResponses,
    },

    note:
      `${QUESTIONS_PER_SUBJECT} questions per subject. ` +
      'Demo attempts and responses have been generated ' +
      'for published assessments.',
  });

  console.log('\nDemo seed finished successfully.');
}

main()
  .catch((error) => {
    console.error('\nSeed failed:');
    console.error(error);

    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
