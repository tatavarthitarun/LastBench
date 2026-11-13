import { classroomFor, type ClassroomId } from '../shared/day.ts';

/** Pure data: one textbook page per country. No Phaser in here (the splash imports it too). */
export type FigureType = 'triangle' | 'circle' | 'rect' | 'numberline' | 'bars';
export type DoodleType = 'smiley' | 'star' | 'flower' | 'cat';

export type Panel = {
  title: string;
  lines: string[];
  /** Draw above the exercise lines instead of below. */
  first?: boolean;
};

export type Classroom = {
  id: ClassroomId;
  country: string;
  flag: string;
  /** Written on the desk above the book. */
  place: string;
  /** desk caption, in that country's words for maths class */
  period: string;
  /** Page paper tint and desk colour, as hex strings. */
  page: string;
  desk: string;
  grain: string;
  /** Splash cover and spine colours. */
  cover: string;
  spine: string;
  /** CSS font stack for the printed text. */
  printFont: string;
  /** Faint squared grid instead of plain paper. */
  grid: boolean;
  heading: string;
  sub: string;
  /**
   * Exercise lines. A line starting with whitespace continues the previous item.
   * A line starting with '#' is a small bold section heading.
   */
  lines: string[];
  panel?: Panel;
  /** Left and right figure in the lower half of the page. */
  figures: [FigureType, FigureType];
  doodle: DoodleType;
  /** What this country calls the teacher, and the red line when they catch you. */
  teacher: string;
  caughtLine: string;
};

const SERIF = 'Georgia, "Times New Roman", serif';

export const CLASSROOMS: Record<ClassroomId, Classroom> = {
  in: {
    id: 'in',
    country: 'India',
    flag: '🇮🇳',
    place: 'Hyderabad, 1998',
    period: 'Maths period: pen fight',
    page: '#f6f3ea',
    desk: '#6b4226',
    grain: '#573419',
    cover: '#2c4f3f',
    spine: '#3f6a56',
    printFont: SERIF,
    grid: false,
    heading: 'Exercise 6.2',
    sub: 'Fractions',
    lines: [
      '1. Simplify:  3/4 + 5/8',
      '2. A train covers 240 km in',
      '    4 hours. Find its speed.',
      '3. Ravi has Rs 50. He buys 3',
      '    pens at Rs 12 each. How',
      '    much money is left?',
    ],
    figures: ['triangle', 'circle'],
    doodle: 'smiley',
    teacher: "Ma'am",
    caughtLine: "Caught by Ma'am!",
  },
  us: {
    id: 'us',
    country: 'USA',
    flag: '🇺🇸',
    place: 'Columbus, 2003',
    period: 'Math class: pen fight',
    page: '#f7f4ea',
    desk: '#7a5230',
    grain: '#634125',
    cover: '#2b3f66',
    spine: '#3d5686',
    printFont: SERIF,
    grid: false,
    heading: 'Lesson 4-3',
    sub: 'Multiplying Fractions',
    panel: {
      title: 'Example',
      lines: ['1/2 × 3/4 = 3/8', 'Top × top, bottom × bottom.'],
      first: true,
    },
    lines: [
      'Practice',
      '1. 2/3 × 3/5 =',
      '2. 5/6 × 3/10 =',
      '3. Mia sells lemonade for',
      '    $0.75 a cup. She sells 12',
      '    cups. How much money?',
    ],
    figures: ['rect', 'bars'],
    doodle: 'star',
    teacher: 'Mr. Miller',
    caughtLine: 'Caught by Mr. Miller!',
  },
  jp: {
    id: 'jp',
    country: 'Japan',
    flag: '🇯🇵',
    place: 'Osaka, 2001',
    period: 'Maths class: pen fight',
    page: '#f4f5ee',
    desk: '#8a6a45',
    grain: '#725636',
    cover: '#8a2f3a',
    spine: '#a64452',
    printFont: '"Hiragino Sans", "Noto Sans JP", sans-serif',
    grid: true,
    heading: '第4章 分数',
    sub: '分数のかけ算とわり算',
    lines: [
      'れんしゅう',
      '① 3/4 × 2/3 =',
      '② 5/6 ÷ 5/12 =',
      '③ ノートは1さつ120円です。',
      '　 5さつ買うと、何円ですか。',
    ],
    figures: ['rect', 'numberline'],
    doodle: 'cat',
    teacher: 'Sensei',
    caughtLine: 'Caught by Sensei!',
  },
  uk: {
    id: 'uk',
    country: 'UK',
    flag: '🇬🇧',
    place: 'Leeds, 1999',
    period: 'Maths lesson: pen fight',
    page: '#f5f4ee',
    desk: '#5e4a36',
    grain: '#4a3a2a',
    cover: '#3a2f5a',
    spine: '#52457a',
    printFont: SERIF,
    grid: false,
    heading: 'Exercise 5B',
    sub: 'Fractions of amounts',
    panel: {
      title: 'Hint',
      lines: ['1/4 of 20 m: divide by 4'],
      first: true,
    },
    lines: [
      '1. Work out:',
      '    a) 1/2 of 18 kg',
      '    b) 3/4 of £20',
      '    c) 2/5 of 35 cm',
      '2. A coat costs £40. In a sale',
      '    it is 1/4 off. Find the price.',
    ],
    figures: ['triangle', 'circle'],
    doodle: 'flower',
    teacher: 'Miss',
    caughtLine: 'Caught by Miss!',
  },
  br: {
    id: 'br',
    country: 'Brazil',
    flag: '🇧🇷',
    place: 'Recife, 2002',
    period: 'Maths class: pen fight',
    page: '#f7f4e6',
    desk: '#6f4a2a',
    grain: '#593a20',
    cover: '#1f6b46',
    spine: '#2f8a5e',
    printFont: SERIF,
    grid: false,
    heading: 'Exercícios',
    sub: 'Frações e decimais',
    lines: [
      'Resolva:',
      '1. 3/4 + 1/8 =',
      '2. 2,5 + 3,75 =',
      'Calcule:',
      '3. 1/2 de 18 =',
      '4. Ana comprou 3 cadernos a',
      '    R$ 12,50 cada. Quanto ela',
      '    pagou no total?',
    ],
    figures: ['rect', 'circle'],
    doodle: 'star',
    teacher: 'the professora',
    caughtLine: 'Caught by the professora!',
  },
  ng: {
    id: 'ng',
    country: 'Nigeria',
    flag: '🇳🇬',
    place: 'Ibadan, 1997',
    period: 'Maths period: pen fight',
    page: '#f6f2e4',
    desk: '#5c3a22',
    grain: '#492c19',
    cover: '#1f5a3a',
    spine: '#2c7a52',
    printFont: SERIF,
    grid: false,
    heading: 'Exercise 7.1',
    sub: 'Simplify the following',
    lines: ['1. 18/24', '2. 2/3 + 1/6', '3. 5/6 − 1/3'],
    panel: {
      title: 'Revision exercise',
      lines: [
        '4. Mama Ada sells tomatoes',
        '    at the market for ₦500 a',
        '    basket. She sells 6 baskets.',
        '    How much does she collect?',
      ],
    },
    figures: ['bars', 'circle'],
    doodle: 'smiley',
    teacher: 'Teacher',
    caughtLine: 'Caught by Teacher!',
  },
  au: {
    id: 'au',
    country: 'Australia',
    flag: '🇦🇺',
    place: 'Perth, 2011',
    period: 'Maths class: pen fight',
    page: '#f6f4ec',
    desk: '#7c5a38',
    grain: '#654829',
    cover: '#a8532a',
    spine: '#c46a3a',
    printFont: SERIF,
    grid: false,
    heading: 'Exercise 4C',
    sub: 'Fractions and decimals',
    lines: [
      '#Understanding',
      '1. Write 3/4 as a decimal.',
      '#Fluency',
      '2. Find 2/5 of $60.',
      '3. Convert 2500 mL to L.',
      '#Problem-solving',
      '4. Sam rides 3/4 of 8 km.',
      '    How many metres is that?',
    ],
    figures: ['numberline', 'circle'],
    doodle: 'cat',
    teacher: 'Miss',
    caughtLine: 'Caught by Miss!',
  },
};

export function isClassroomId(s: string | null): s is ClassroomId {
  return s !== null && Object.prototype.hasOwnProperty.call(CLASSROOMS, s);
}

/**
 * Which classroom to show. Dev override `?room=uk` beats `?day=N`, which beats the
 * server's answer, which beats the local clock.
 */
export function pickClassroom(
  search: string,
  serverId: ClassroomId | null,
  day: number
): Classroom {
  const q = new URLSearchParams(search);
  const room = q.get('room');
  if (isClassroomId(room)) return CLASSROOMS[room];
  if (q.has('day')) return CLASSROOMS[classroomFor(day)];
  return CLASSROOMS[serverId ?? classroomFor(day)];
}
