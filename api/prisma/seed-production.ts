/**
 * Production mock-test seed — questions transcribed from
 * questions/LevelUp_MockTest_G{5–8}.docx
 *
 * Run: npx tsx prisma/seed-production.ts
 * (Does not replace the demo seed at prisma/seed.ts)
 */
import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient, QuestionType } from '@prisma/client';

const prisma = new PrismaClient();

type SubjectCode = 'english' | 'mathematics' | 'science' | 'social_science';

type ProductionQuestion = {
  gradeLevel: number;
  subjectCode: SubjectCode;
  type: QuestionType;
  text: string;
  options?: string[];
  answer: unknown;
};

/** All 40 items from LevelUp mock assessments G5–G8 (answer keys included). */
const PRODUCTION_QUESTIONS: ProductionQuestion[] = [
  // ─── Grade 5 ───────────────────────────────────────────────────────────
  {
    gradeLevel: 5,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text: 'A bookshelf has 5 shelves. Each shelf holds 126 books. How many books does the bookshelf hold in total?',
    options: ['531', '630', '605', '720'],
    answer: '630',
  },
  {
    gradeLevel: 5,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text: 'A cloth merchant had 48.75 metres of fabric. He sold 29.4 metres. How much fabric does he have left?',
    options: ['18.35 m', '19.35 m', '20.25 m', '17.45 m'],
    answer: '19.35 m',
  },
  {
    gradeLevel: 5,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text: 'A rectangular garden has a length of 15 m and a width of 9 m. What is its perimeter?',
    options: ['135 m', '24 m', '48 m', '54 m'],
    answer: '48 m',
  },
  {
    gradeLevel: 5,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "Read the sentence: 'The ancient banyan tree stood silently at the edge of the village, its roots twisting into the dry earth like gnarled fingers.'\n\n" +
      "What does the word 'ancient' tell us about the banyan tree?",
    options: ['It is very tall', 'It is very old', 'It has many branches', 'It grows near water'],
    answer: 'It is very old',
  },
  {
    gradeLevel: 5,
    subjectCode: 'english',
    type: 'short_text',
    text:
      'Identify the verb in the sentence below and write it in the blank.\n\n' +
      "'The children laughed loudly at the funny clown.'\n\n" +
      'The verb is: ________',
    answer: 'laughed',
  },
  {
    gradeLevel: 5,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'Sunita places a glass of cold water on the table on a hot day. After some time, the outside of the glass is covered with tiny water droplets. Where do these droplets come from?',
    options: [
      'The water leaks through the glass',
      'Water vapour in the air condenses on the cold surface of the glass',
      'The glass produces water when it becomes cold',
      'The cold temperature creates new water molecules',
    ],
    answer: 'Water vapour in the air condenses on the cold surface of the glass',
  },
  {
    gradeLevel: 5,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A farmer notices that plants in a shaded corner of her field grow taller and have paler leaves than plants in full sunlight. What is the MOST LIKELY explanation?',
    options: [
      'Shaded plants receive more water from the soil',
      'Shaded plants grow taller to reach light, and have paler leaves because they have less chlorophyll due to low light',
      'Shaded plants are healthier because they are protected from the sun',
      'Tall growth and pale leaves are signs that the soil is too dry',
    ],
    answer:
      'Shaded plants grow taller to reach light, and have paler leaves because they have less chlorophyll due to low light',
  },
  {
    gradeLevel: 5,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A student drops a feather and a stone from the same height at the same time. The stone reaches the ground first. If the same experiment is done inside a vacuum (with no air), what would happen?',
    options: [
      'The stone would still fall faster — it is heavier',
      'The feather would fall faster — without air, light objects move more quickly',
      'Both would reach the ground at the same time — without air resistance, all objects fall at the same rate',
      'Neither would fall — objects do not fall in a vacuum',
    ],
    answer:
      'Both would reach the ground at the same time — without air resistance, all objects fall at the same rate',
  },
  {
    gradeLevel: 5,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      'A map has a scale of 1 cm = 50 km. On the map, the distance between two cities is 4.5 cm. What is the actual distance between the two cities?',
    options: ['200 km', '225 km', '250 km', '175 km'],
    answer: '225 km',
  },
  {
    gradeLevel: 5,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      'Archaeologists excavating a site find pottery, coins, and the remains of brick walls arranged in a regular grid pattern. What can they MOST REASONABLY conclude about the people who lived there?',
    options: [
      'They were nomadic people who moved from place to place',
      'They were organised settlers who had a planned settlement, used money, and made objects from clay',
      'They were hunters who had no permanent home',
      'The site was used only for religious ceremonies',
    ],
    answer:
      'They were organised settlers who had a planned settlement, used money, and made objects from clay',
  },

  // ─── Grade 6 ───────────────────────────────────────────────────────────
  {
    gradeLevel: 6,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text:
      'A school library has 12,48,375 books. A neighbouring school has 9,63,840 books. How many more books does the first school have?',
    options: ['2,84,535', '2,84,435', '2,94,535', '2,74,535'],
    answer: '2,84,535',
  },
  {
    gradeLevel: 6,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text:
      'A recipe for 8 servings needs 360 g of flour. Priya wants to make the same recipe for 14 servings. How much flour does she need?',
    options: ['600 g', '630 g', '580 g', '720 g'],
    answer: '630 g',
  },
  {
    gradeLevel: 6,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "Read the sentence: 'The abandoned factory was an eyesore in the middle of the new park.'\n\n" +
      "What does 'eyesore' mean in this sentence?",
    options: [
      'A building that is very old',
      'Something that is unpleasant to look at',
      'A dangerous structure',
      'A place where people work',
    ],
    answer: 'Something that is unpleasant to look at',
  },
  {
    gradeLevel: 6,
    subjectCode: 'english',
    type: 'single_mcq',
    text: 'Which sentence is in the SIMPLE PAST tense?',
    options: [
      'She is reading a book about butterflies.',
      'She reads a book about butterflies every evening.',
      'She read a book about butterflies last night.',
      'She will read a book about butterflies tomorrow.',
    ],
    answer: 'She read a book about butterflies last night.',
  },
  {
    gradeLevel: 6,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "A student writes this paragraph:\n\n" +
      "'Cycling is good exercise. It helps your heart. It helps your lungs. You use your legs. It is also fun.'\n\n" +
      'Which revision MOST improves this paragraph?',
    options: [
      "'Cycling is excellent exercise that strengthens the heart and lungs, builds leg muscles, and is enjoyable for people of all ages.'",
      "'Cycling is good. It is exercise. It helps. It is fun.'",
      "'Cycling is good exercise and it helps your heart and it helps your lungs and you use your legs.'",
      'Add more sentences about different types of cycles.',
    ],
    answer:
      "'Cycling is excellent exercise that strengthens the heart and lungs, builds leg muscles, and is enjoyable for people of all ages.'",
  },
  {
    gradeLevel: 6,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'Ravi leaves cooked daal uncovered in a warm kitchen overnight. The next morning it smells sour and has begun to spoil. Which of the following BEST explains what happened?',
    options: [
      'The daal absorbed moisture from the air and became heavier',
      'Microorganisms from the air settled on the warm daal, multiplied, and broke it down, producing gases that cause the sour smell',
      'The daal reacted with oxygen in the air and changed colour',
      'The warmth caused the water in the daal to boil, changing its taste',
    ],
    answer:
      'Microorganisms from the air settled on the warm daal, multiplied, and broke it down, producing gases that cause the sour smell',
  },
  {
    gradeLevel: 6,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A student mixes salt into water and stirs it until the salt disappears. She then tries to separate the salt using filter paper. The filtered liquid still tastes salty. Why?',
    options: [
      'The filter paper is too thick and absorbed the salt',
      'The salt dissolved in the water and forms a solution — dissolved substances cannot be separated by filtration',
      'The salt was destroyed when it was stirred',
      'Salt is lighter than water and floated to the top before filtering',
    ],
    answer:
      'The salt dissolved in the water and forms a solution — dissolved substances cannot be separated by filtration',
  },
  {
    gradeLevel: 6,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A torch bulb is connected to a battery using copper wires. The bulb lights up. The student then replaces one copper wire with a dry wooden stick of the same length. What happens to the bulb?',
    options: [
      'The bulb stays on — wood conducts electricity just as copper does',
      'The bulb becomes brighter — wood offers less resistance',
      'The bulb goes off — dry wood is an insulator and does not allow current to flow',
      'The bulb flickers but stays partially lit',
    ],
    answer: 'The bulb goes off — dry wood is an insulator and does not allow current to flow',
  },
  {
    gradeLevel: 6,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      'Kolkata is at approximately 22°N latitude and London is at approximately 51°N latitude. Based on latitude alone, which city receives more direct sunlight and is therefore generally warmer?',
    options: [
      'London — it is further from the Equator so it receives more sun',
      'Kolkata — it is closer to the Equator and receives more direct sunlight',
      'Both cities receive equal sunlight because the Earth is round',
      'London — it has longer summers',
    ],
    answer: 'Kolkata — it is closer to the Equator and receives more direct sunlight',
  },
  {
    gradeLevel: 6,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      'The Maurya Emperor Ashoka sent missionaries and carved edicts across a vast empire to spread the message of dhamma — compassion, tolerance, and non-violence. What does his use of inscriptions and messengers tell us about how he governed?',
    options: [
      'He relied on military force to keep his empire obedient',
      'He used communication and moral persuasion, not only law and force, as tools of governance',
      'He was unable to govern large areas without help from other kings',
      'He only cared about spreading religion and ignored economic issues',
    ],
    answer:
      'He used communication and moral persuasion, not only law and force, as tools of governance',
  },

  // ─── Grade 7 ───────────────────────────────────────────────────────────
  {
    gradeLevel: 7,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text: 'Evaluate: −12 + 7 − (−4) + 3',
    options: ['2', '−2', '8', '−8'],
    answer: '2',
  },
  {
    gradeLevel: 7,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text:
      'A garment shop offers two successive discounts on a jacket priced at ₹2,000: first 15% off, then a further 10% off the reduced price. What is the final selling price?',
    options: ['₹1,500', '₹1,530', '₹1,480', '₹1,550'],
    answer: '₹1,530',
  },
  {
    gradeLevel: 7,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text:
      'A cyclist covers 5 km in 20 minutes at a constant speed. How long will it take her to cover 17.5 km at the same speed?',
    options: ['60 minutes', '65 minutes', '70 minutes', '75 minutes'],
    answer: '70 minutes',
  },
  {
    gradeLevel: 7,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "Read this sentence: 'After years of working two jobs to put her children through school, the retired teacher felt not proud but quietly certain she had done what needed to be done.'\n\n" +
      "What does this sentence reveal about the teacher's character?",
    options: [
      'She is disappointed that her children did not thank her',
      'She has a quiet, duty-driven sense of purpose rather than a need for recognition',
      'She regrets spending so many years working hard',
      'She is proud but is too modest to say so openly',
    ],
    answer: 'She has a quiet, duty-driven sense of purpose rather than a need for recognition',
  },
  {
    gradeLevel: 7,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "Reema said, 'I will call you as soon as I reach the station.'\n\n" +
      'Which reported speech version is CORRECT?',
    options: [
      'Reema said that she will call me as soon as she reaches the station.',
      'Reema said that she would call me as soon as she reached the station.',
      'Reema told that she would call me as soon as she reaches the station.',
      'Reema said that she called me as soon as she had reached the station.',
    ],
    answer: 'Reema said that she would call me as soon as she reached the station.',
  },
  {
    gradeLevel: 7,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'In a food web: grass → rabbits → foxes → eagles. A disease wipes out the entire rabbit population. Predict the MOST LIKELY effect on the fox and grass populations.',
    options: [
      'Fox population increases; grass population decreases',
      'Fox population decreases (less food); grass population increases (less grazing)',
      'Fox population stays the same; grass population decreases',
      'Both fox and grass populations remain unaffected',
    ],
    answer: 'Fox population decreases (less food); grass population increases (less grazing)',
  },
  {
    gradeLevel: 7,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'Jayanti tests an unknown solution by dipping blue litmus paper into it. The paper turns red. She then adds a few drops of the solution to turmeric paper, which stays yellow. What can she conclude?',
    options: [
      'The solution is a base',
      'The solution is neutral',
      'The solution is acidic',
      'The solution is neither acidic nor basic — the tests contradict each other',
    ],
    answer: 'The solution is acidic',
  },
  {
    gradeLevel: 7,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A steel spoon and a wooden spoon are both left in a pot of hot soup for two minutes. When you pick them up, the steel spoon is too hot to hold but the wooden spoon is comfortable. Why?',
    options: [
      'Steel heats up faster because it is shinier',
      'Steel is a better conductor of heat than wood — heat travels from the soup through the steel to your hand much faster',
      'Wood repels heat, keeping the spoon cool',
      'The wooden spoon absorbs heat and stores it, releasing it slowly so it feels cooler',
    ],
    answer:
      'Steel is a better conductor of heat than wood — heat travels from the soup through the steel to your hand much faster',
  },
  {
    gradeLevel: 7,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      "In 2015, Chennai received unprecedented rainfall that caused severe flooding, damaging roads, homes, and infrastructure. A city planner says: 'This was a disaster caused not only by rain but by decades of poor urban planning.' What does she MOST LIKELY mean?",
    options: [
      'The city should have built more dams to prevent rain from falling',
      'Urban development had blocked natural drainage pathways, removed green cover, and allowed construction in low-lying flood-prone areas — making the city more vulnerable',
      "The city's population was too large, and fewer people would have prevented the flood",
      "Chennai's geography makes flooding completely unavoidable regardless of planning",
    ],
    answer:
      'Urban development had blocked natural drainage pathways, removed green cover, and allowed construction in low-lying flood-prone areas — making the city more vulnerable',
  },
  {
    gradeLevel: 7,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      'In many Indian villages, women collectively form self-help groups (SHGs) to pool savings, take small loans, and run micro-enterprises. A development economist argues these SHGs challenge traditional market structures. Why?',
    options: [
      'They allow women to avoid paying taxes',
      'They give small producers collective bargaining power and access to credit that individual farmers or artisans cannot get from formal banks',
      'They are controlled by banks and therefore part of the formal market',
      'They eliminate the need for any kind of market activity in rural areas',
    ],
    answer:
      'They give small producers collective bargaining power and access to credit that individual farmers or artisans cannot get from formal banks',
  },

  // ─── Grade 8 ───────────────────────────────────────────────────────────
  {
    gradeLevel: 8,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text: 'Simplify: (3²)³ × 3²',
    options: ['3¹²', '3⁸', '3¹⁰', '3¹⁴'],
    answer: '3⁸',
  },
  {
    gradeLevel: 8,
    subjectCode: 'mathematics',
    type: 'single_mcq',
    text:
      "A town's population grows at 12% per year. Its current population is 50,000. What will the population be after 2 years?",
    options: ['62,000', '62,720', '61,800', '63,500'],
    answer: '62,720',
  },
  {
    gradeLevel: 8,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "Read this passage:\n\n" +
      "'A photograph is never just a picture. It is a decision: where to stand, when to press the shutter, what to include in the frame and — crucially — what to leave out. Every photograph is, in this sense, an argument.'\n\n" +
      'What is the central claim the writer is making?',
    options: [
      'Photography is a technical skill that requires expensive equipment',
      'Photographs are objective records of reality and should be trusted completely',
      'Every photograph involves choices that reflect a perspective — making it a form of argument, not a neutral record',
      'Photographers are more powerful than writers because images are more persuasive than words',
    ],
    answer:
      'Every photograph involves choices that reflect a perspective — making it a form of argument, not a neutral record',
  },
  {
    gradeLevel: 8,
    subjectCode: 'english',
    type: 'single_mcq',
    text:
      "Identify the error and select the corrected sentence:\n\n" +
      "'Finishing the marathon, the medal was given to the runner by the officials.'",
    options: [
      "'Having finished the marathon, the medal was given to the runner.'",
      "'Finishing the marathon, the runner was given the medal by the officials.'",
      "'After the runner finished the marathon, the officials gave her the medal.'",
      "'The marathon being finished, the officials gave the medal.'",
    ],
    answer: "'After the runner finished the marathon, the officials gave her the medal.'",
  },
  {
    gradeLevel: 8,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A student wants to test whether a material is a conductor or an insulator. She builds a circuit with a battery, a bulb, and two terminals, then touches the material between the terminals. The bulb glows brightly. She tests four materials:\n\n' +
      '1. Aluminium foil — bulb glows\n' +
      '2. Rubber eraser — bulb does not glow\n' +
      '3. Graphite pencil tip — bulb glows dimly\n' +
      '4. Plastic ruler — bulb does not glow\n\n' +
      'Which conclusion is BEST supported by the evidence?',
    options: [
      'Only metals conduct electricity — graphite is a metal',
      'Aluminium and graphite conduct electricity, but graphite is a weaker conductor; rubber and plastic are insulators',
      'All materials conduct electricity to some extent — the differences are only in brightness',
      'Rubber and plastic are conductors but were defective in this test',
    ],
    answer:
      'Aluminium and graphite conduct electricity, but graphite is a weaker conductor; rubber and plastic are insulators',
  },
  {
    gradeLevel: 8,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'Two students debate whether a candle burning is a physical change or a chemical change. Student A says it is chemical because the wax is permanently changed. Student B says it is physical because the melted wax is still wax.\n\n' +
      'Who is correct, and why?',
    options: [
      'Student A — burning produces new substances (water vapour, CO₂, soot) that cannot be turned back into wax; it is a chemical change',
      'Student B — melting is the main change, and melted wax can be solidified again; it is physical',
      'Both are correct — burning is partly chemical and partly physical, and cannot be classified as one',
      'Neither is correct — burning is a biological process driven by microorganisms',
    ],
    answer:
      'Student A — burning produces new substances (water vapour, CO₂, soot) that cannot be turned back into wax; it is a chemical change',
  },
  {
    gradeLevel: 8,
    subjectCode: 'science',
    type: 'single_mcq',
    text:
      'A factory dumps untreated chemical waste into a river. Scientists test the river water 2 km downstream and find dissolved oxygen levels have fallen sharply and most fish have died. A further 10 km downstream, oxygen levels have partially recovered. Which explanation is MOST SCIENTIFICALLY ACCURATE?',
    options: [
      'Fish released oxygen before dying, which temporarily raised levels downstream',
      'Bacteria decomposing the chemical waste consumed oxygen near the dump site; downstream, dilution and aeration allowed partial recovery',
      'The chemicals destroyed oxygen molecules near the factory but had no effect downstream',
      'River water produces its own oxygen and automatically recovers after any pollution',
    ],
    answer:
      'Bacteria decomposing the chemical waste consumed oxygen near the dump site; downstream, dilution and aeration allowed partial recovery',
  },
  {
    gradeLevel: 8,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      "In 1919, the British passed the Rowlatt Act, allowing imprisonment without trial for people suspected of 'revolutionary activities.' Protests erupted across India. What does the strong public reaction to this law reveal?",
    options: [
      'Indians had no objection to British rule but disliked this specific law',
      'The denial of due process — the right to a fair trial — was seen as a fundamental injustice that united Indians across political groups against colonial authority',
      'Most Indians were unaware of the law and protested only because political leaders told them to',
      'The protests were mainly about economic concerns, not the law itself',
    ],
    answer:
      'The denial of due process — the right to a fair trial — was seen as a fundamental injustice that united Indians across political groups against colonial authority',
  },
  {
    gradeLevel: 8,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      "India's Constitution begins with the words: 'We, the People of India...' A student asks: 'What is the significance of these opening words?' Which answer is MOST ACCURATE?",
    options: [
      'It means the Constitution was written by ordinary citizens through a direct vote',
      'It establishes that the authority of the Constitution comes from the people — not from a king, colonial power, or religious institution',
      'It means every citizen was consulted before each article was written',
      'It is a formality borrowed from the American Constitution with no specific significance for India',
    ],
    answer:
      'It establishes that the authority of the Constitution comes from the people — not from a king, colonial power, or religious institution',
  },
  {
    gradeLevel: 8,
    subjectCode: 'social_science',
    type: 'single_mcq',
    text:
      'A district in Rajasthan with very low annual rainfall faces regular water scarcity. The district collector proposes two options:\n\n' +
      'Option 1: Build a pipeline to bring water from a river 200 km away.\n' +
      'Option 2: Restore traditional johads (earthen check dams) to harvest local rainwater.\n\n' +
      'A development expert recommends Option 2 alongside Option 1. What is the MOST LIKELY reason?',
    options: [
      'Johads are cheaper to build than pipelines and therefore always the better solution',
      'Rainwater harvesting through johads builds local resilience and recharges groundwater, reducing long-term dependence on distant water sources — complementing, not replacing, the pipeline',
      'Pipelines have never worked in Rajasthan and are therefore not worth building',
      'The expert prefers traditional methods over modern engineering for cultural reasons',
    ],
    answer:
      'Rainwater harvesting through johads builds local resilience and recharges groundwater, reducing long-term dependence on distant water sources — complementing, not replacing, the pipeline',
  },
];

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
    { code: 'english' as const, name: 'English', sortOrder: 1 },
    { code: 'mathematics' as const, name: 'Mathematics', sortOrder: 2 },
    { code: 'science' as const, name: 'Science', sortOrder: 3 },
    { code: 'social_science' as const, name: 'Social Science', sortOrder: 4 },
  ];
  const subjects = await Promise.all(
    subjectDefs.map((s) =>
      prisma.subject.create({
        data: { schoolId: school.id, ...s },
      }),
    ),
  );
  const subjectByCode = Object.fromEntries(subjects.map((s) => [s.code, s])) as Record<
    SubjectCode,
    (typeof subjects)[number]
  >;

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

  const students = await Promise.all(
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
  );

  const gradeByLevel = Object.fromEntries(grades.map((g) => [g.level, g]));

  let totalQuestions = 0;
  for (const item of PRODUCTION_QUESTIONS) {
    const grade = gradeByLevel[item.gradeLevel];
    const subject = subjectByCode[item.subjectCode];
    if (!grade || !subject) {
      throw new Error(`Missing grade ${item.gradeLevel} or subject ${item.subjectCode}`);
    }

    await prisma.question.create({
      data: {
        schoolId: school.id,
        gradeId: grade.id,
        subjectId: subject.id,
        type: item.type,
        content: {
          text: item.text,
          ...(item.options ? { options: item.options } : {}),
        },
        correctAnswer: item.answer as object,
        status: 'active',
      },
    });
    totalQuestions += 1;
  }

  const createdAssessments: string[] = [];
  for (const grade of grades) {
    const assessment = await prisma.assessment.create({
      data: {
        schoolId: school.id,
        name: `Grade ${grade.level} Mock Assessment`,
        gradeId: grade.id,
        questionsPerSubject: 3,
        timerMinutes: 30,
        warningMinutes: 5,
        shuffleQuestions: true,
        shuffleOptions: true,
        passingScore: 40,
        showScoresToStudent: true,
        instructions:
          'All questions carry 1 mark. Choose the best answer for each multiple-choice question. For fill-in-the-blank questions, write your answer clearly.',
        status: 'published',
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

  const byGrade = [5, 6, 7, 8].map((level) => ({
    grade: level,
    count: PRODUCTION_QUESTIONS.filter((q) => q.gradeLevel === level).length,
  }));

  console.log('Production seed complete');
  console.log({
    school: school.code,
    admin: 'admin@levelup.local / Admin@123',
    master: 'master@levelup.local / Admin@123',
    students: students.map((s) => s.registrationId),
    questions: totalQuestions,
    byGrade,
    assessments: createdAssessments,
    note: 'questionsPerSubject=3; banks have 2–3 items per subject (10 total per grade)',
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
