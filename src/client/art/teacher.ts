/**
 * Cartoon teachers who peek in from the right edge. One shared construction (face,
 * expressions, outline weight, bubble); each teacher varies hair, skin, clothes, one prop.
 * Built as SVG, rasterised once per mode into an overlay canvas (just the part of the
 * 360x640 screen that pose covers) with the speech bubble (or "Footsteps...") on top.
 */
import type { ClassroomId } from '../../shared/day.ts';
import { C, H, HAND, rad, res, W, worldCanvas, type Ctx } from './core.ts';

export type TeacherMode = 'warning' | 'over' | 'caught';

const INK = C.ink;
const SW = 'stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"';
const OL = `stroke="${INK}" ${SW}`;
const TH = `stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"`;
const BODY = 'M362 370C334 366 288 372 262 388C244 398 236 416 236 440L242 642H362Z';
const NECK = 'M292 360h30v24q-15 10 -30 0Z';
const HANDP = [312, 506] as const;
const UPPER = 'M244 404C234 440 236 492 246 532C252 548 270 546 274 530C268 490 266 448 272 412Z';
const FORE = 'M250 528C254 556 278 562 290 548L318 516L302 500L270 530Z';
const CAPS = 'M244 404C238 426 237 446 239 462Q256 470 270 458C268 440 268 424 272 412Z';

type Look = { skin: string; skinSh: string; hc: string };

const neckS = (P: Look) => `<path d="${NECK}" fill="${P.skinSh}" ${OL}/>`;
const bodyS = (fill: string) => `<path d="${BODY}" fill="${fill}" ${OL}/>`;

/** Upper arm down the near side, forearm across the body, hand holding the prop. */
function armS(P: Look, col: string, short: boolean): string {
  if (short)
    return `<path d="${FORE}" fill="${P.skin}" ${OL}/><path d="${UPPER}" fill="${P.skin}" ${OL}/><path d="${CAPS}" fill="${col}" ${OL}/>`;
  return `<path d="${FORE}" fill="${col}" ${OL}/><path d="${UPPER}" fill="${col}" ${OL}/><path d="M298 504l10 -2l12 12l-6 6Z" fill="${col}" ${OL}/>`;
}
function handS(P: Look): string {
  const [x, y] = HANDP;
  return `<ellipse cx="${x}" cy="${y}" rx="11" ry="10" fill="${P.skin}" ${OL}/><path d="M306 500q7 2 14 -1M305 506q8 2 15 -1" fill="none" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>`;
}
const lashS = `<path d="M268 312l-6 -4M270 306l-5 -6M344 312l6 -4M342 306l5 -6" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
const curls = (pts: [number, number, number][], col: string) =>
  `<g stroke="${INK}" stroke-width="5">${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`).join('')}</g><g>${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${col}"/>`).join('')}</g>`;

type Prop = { back: string; front: string };
const PROPS: Record<string, Prop> = {
  chalk: {
    back: `<rect x="309" y="474" width="7" height="24" rx="2.5" fill="#FBFAF4" ${OL} transform="rotate(28 312 488)"/><path d="M318 472l3 -4M324 478l4 -2" stroke="#E9E6DC" stroke-width="1.6" stroke-linecap="round"/>`,
    front: '',
  },
  mug: {
    back: '',
    front:
      `<path d="M330 486h-6q-12 0 -12 12t12 12h6" fill="none" stroke="${INK}" stroke-width="5"/><path d="M330 486h-6q-12 0 -12 12t12 12h6" fill="none" stroke="#F4F1E8" stroke-width="2"/>` +
      `<path d="M328 474h30v40q0 8 -8 8h-14q-8 0 -8 -8Z" fill="#F4F1E8" ${OL}/><path d="M328 482h30v8h-30Z" fill="#B23A48"/><path d="M328 474h30" ${OL}/><path d="M335 466q-6 -7 0 -14t0 -14M347 466q-6 -7 0 -14t0 -14" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round"/><path d="M335 466q-6 -7 0 -14t0 -14M347 466q-6 -7 0 -14t0 -14" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`,
  },
  duster: {
    back: '',
    front: `<g transform="rotate(-14 330 500)"><rect x="300" y="490" width="50" height="12" rx="3" fill="#8A5A34" ${OL}/><rect x="302" y="502" width="46" height="9" rx="2" fill="#9CA1A6" ${OL}/><path d="M306 507h36" stroke="#E8E8E2" stroke-width="2" stroke-dasharray="3 3"/><path d="M308 495h34" stroke="#B07A4E" stroke-width="1.5"/></g>`,
  },
  none: { back: '', front: '' },
  redpen: {
    back: `<g transform="rotate(-38 314 500)"><rect x="296" y="497" width="40" height="7" rx="3" fill="#C0392B" ${OL}/><path d="M336 498l7 2.5l-7 2.5Z" fill="#F4F1E8" ${TH}/></g>`,
    front: '',
  },
  marker: {
    back: `<g transform="rotate(-38 314 500)"><rect x="294" y="496" width="44" height="9" rx="3" fill="#F4F1E8" ${OL}/><rect x="324" y="495" width="18" height="11" rx="3" fill="#1F5FAF" ${OL}/></g>`,
    front: '',
  },
};

type Teacher = {
  id: ClassroomId;
  skin: string;
  skinSh: string;
  hair: string;
  cheek: string;
  cheekA: number;
  lashes?: boolean;
  glasses?: boolean;
  chain?: boolean;
  mous?: boolean;
  /** Their line while looking over the desk, as two bubble lines. */
  line: [string, string];
  prop: keyof typeof PROPS;
  /** Head shift for the warning peek. */
  warnDx?: number;
  back?: (P: Look) => string;
  /** Behind the body (bun, ponytail). */
  behind?: (P: Look) => string;
  /** Behind the head when only the head shows (warning peek). */
  behindHead?: (P: Look) => string;
  front: (P: Look) => string;
  top?: (P: Look) => string;
  extra?: (P: Look) => string;
  extra2?: (P: Look) => string;
  torso: (P: Look) => string;
};

const bunFlowers = (pts: [number, number][]) =>
  pts
    .map(
      ([x, y]) =>
        `<circle cx="${x}" cy="${y}" r="3.2" fill="#FFFDF3" stroke="${INK}" stroke-width="1.1"/>`
    )
    .join('');

const CAST: Teacher[] = [
  {
    id: 'in',
    skin: '#C89064',
    skinSh: '#A9734B',
    hair: '#1E1512',
    cheek: '#D9655F',
    cheekA: 0.38,
    lashes: true,
    glasses: true,
    line: ['Eyes on', 'the board!'],
    prop: 'chalk',
    back: (P) =>
      `<path d="M254 298C250 330 254 352 266 364H346C358 352 362 330 358 298Z" fill="${P.hc}" ${OL}/>`,
    behind: (P) =>
      `<ellipse cx="264" cy="378" rx="21" ry="15" fill="${P.hc}" ${OL}/><path d="M250 376q14 -7 28 0" fill="none" stroke="#3a2c26" stroke-width="1.5"/>` +
      bunFlowers([
        [245, 374],
        [249, 367],
        [256, 364],
        [264, 363],
      ]),
    // low bun tucked at the nape, mostly hidden behind the head
    behindHead: (P) =>
      `<ellipse cx="258" cy="352" rx="19" ry="14" fill="${P.hc}" ${OL}/><path d="M244 352q13 -6 26 0" fill="none" stroke="#3a2c26" stroke-width="1.5"/>` +
      bunFlowers([
        [241, 348],
        [245, 341],
        [252, 338],
      ]),
    warnDx: 40,
    front: (P) =>
      `<path d="M258 326C250 272 280 254 306 256C332 254 362 272 354 326C352 304 344 290 330 284C318 280 310 276 306 268C302 276 294 280 282 284C268 290 260 304 258 326Z" fill="${P.hc}" ${OL}/><path d="M306 259V269" stroke="#6d5f57" stroke-width="2" stroke-linecap="round"/>`,
    extra: () =>
      `<circle cx="306" cy="301" r="3.6" fill="#C8102E" stroke="${INK}" stroke-width="1"/><circle cx="261" cy="337" r="3" fill="#E2B13C" stroke="${INK}" stroke-width="1.2"/><circle cx="351" cy="337" r="3" fill="#E2B13C" stroke="${INK}" stroke-width="1.2"/>`,
    torso: (P) => {
      const sar = '#5E9C84';
      const bor = '#8E2338';
      const blo = '#8E2338';
      return (
        `<defs><clipPath id="inB"><path d="${BODY}"/></clipPath></defs>` +
        bodyS(sar) +
        `<g clip-path="url(#inB)"><path d="M232 330H300Q296 396 262 420L232 430Z" fill="${blo}"/>` +
        `<path d="M362 366L362 420L250 600L232 600L232 560Z" fill="${sar}" ${OL}/>` +
        `<path d="M362 366L232 560" stroke="${bor}" stroke-width="10"/><path d="M362 366L232 560" stroke="#E2B13C" stroke-width="2" stroke-dasharray="2 4"/>` +
        `<path d="M362 420L250 600" stroke="${bor}" stroke-width="10"/><path d="M362 420L250 600" stroke="#E2B13C" stroke-width="2" stroke-dasharray="2 4"/>` +
        `<path d="M300 520l6 6M324 486l6 6M276 560l6 6M338 452l6 6" stroke="#EAD9A6" stroke-width="2" stroke-linecap="round"/></g>` +
        `<path d="M362 366L232 560" fill="none" ${OL}/><path d="M362 420L250 600" fill="none" ${OL}/><path d="${BODY}" fill="none" ${OL}/>` +
        neckS(P) +
        `<path d="M290 378q16 16 34 0" fill="none" ${OL}/>` +
        armS(P, blo, true)
      );
    },
  },
  {
    id: 'jp',
    skin: '#F2D0AE',
    skinSh: '#DDB28C',
    hair: '#17141A',
    cheek: '#E88F8F',
    cheekA: 0.45,
    glasses: true,
    line: ['Eyes on', 'the board!'],
    prop: 'chalk',
    front: (P) =>
      `<path d="M259 314C254 264 290 252 312 254C340 254 356 280 352 312C346 290 330 280 304 282C284 284 270 294 259 314Z" fill="${P.hc}" ${OL}/><path d="M288 256C294 264 297 272 298 282" fill="none" stroke="#6b6560" stroke-width="2" stroke-linecap="round"/>`,
    torso: (P) => {
      const sh = '#FBFAF6';
      const tie = '#2C3550';
      return (
        bodyS(sh) +
        `<path d="M306 392V642" stroke="#D9D6CC" stroke-width="2"/>` +
        [430, 476, 522, 568]
          .map((y) => `<circle cx="312" cy="${y}" r="2.6" fill="#E9E6DC" stroke="${INK}" stroke-width="1.2"/>`)
          .join('') +
        `<path d="M326 422h26v30q-13 6 -26 0Z" fill="none" stroke="#C9C5BA" stroke-width="2"/><path d="M326 430h26" stroke="#C9C5BA" stroke-width="1.6"/>` +
        neckS(P) +
        `<path d="M300 382h14l-2 8h-10Z" fill="${tie}" ${OL}/><path d="M302 390L296 470L307 484L318 470L312 390Z" fill="${tie}" ${OL}/>` +
        `<path d="M288 366l12 24l7 -10Z M326 366l-12 6l5 18Z" fill="${sh}" ${OL}/>` +
        `<path d="M262 420q8 40 4 90M352 430q-6 40 -2 80" fill="none" stroke="#D9D6CC" stroke-width="2"/>` +
        armS(P, sh, true)
      );
    },
  },
  {
    id: 'us',
    skin: '#EDC2A0',
    skinSh: '#D6A57F',
    hair: '#6A4A30',
    cheek: '#E88F8F',
    cheekA: 0.45,
    line: ['Eyes up', 'front!'],
    prop: 'mug',
    front: (P) =>
      `<path d="M260 316C254 268 288 254 310 255C338 256 356 278 352 314C346 294 336 286 318 286C300 286 290 280 286 272C280 290 268 300 260 316Z" fill="${P.hc}" ${OL}/><path d="M286 258C288 264 288 268 286 272" fill="none" stroke="#9c7a5a" stroke-width="2" stroke-linecap="round"/>`,
    torso: (P) => {
      const sh = '#CFE0EE';
      const vest = '#3E5A8A';
      const tie = '#8E2F38';
      return (
        bodyS(sh) +
        neckS(P) +
        `<path d="M300 382h14l-2 8h-10Z" fill="${tie}" ${OL}/><path d="M302 390L298 452L307 464L316 452L312 390Z" fill="${tie}" ${OL}/>` +
        `<path d="M288 366l12 24l7 -10Z M326 366l-12 6l5 18Z" fill="${sh}" ${OL}/>` +
        `<path d="M262 392C272 386 282 384 290 384L307 448L326 380C340 378 352 380 362 382V642H246L240 440C240 418 248 400 262 392Z" fill="${vest}" ${OL}/>` +
        `<path d="M290 388L307 448L326 384" fill="none" stroke="#6E86B2" stroke-width="3"/>` +
        `<path d="M252 600H362M252 610H362M252 620H362" stroke="#2F4870" stroke-width="2"/>` +
        [480, 520, 560]
          .map((y) => `<circle cx="312" cy="${y}" r="2.6" fill="#E9E6DC" stroke="${INK}" stroke-width="1.2"/>`)
          .join('') +
        armS(P, sh, false)
      );
    },
  },
  {
    id: 'uk',
    skin: '#F4D0B6',
    skinSh: '#DFB394',
    hair: '#8A4A2B',
    cheek: '#E88F8F',
    cheekA: 0.5,
    lashes: true,
    glasses: true,
    chain: true,
    line: ['Eyes this', 'way!'],
    prop: 'redpen',
    back: (P) =>
      `<path d="M250 300C246 268 272 248 306 248C340 248 366 268 362 300L366 358Q352 366 338 356H274Q260 366 246 358Z" fill="${P.hc}" ${OL}/>`,
    front: (P) =>
      `<path d="M258 318C252 270 282 254 306 254C332 254 360 270 354 318C350 300 344 290 336 286C326 280 316 288 306 284C296 280 286 288 276 284C268 290 260 302 258 318Z" fill="${P.hc}" ${OL}/><path d="M292 262q-6 10 -8 20M318 262q4 10 4 20" fill="none" stroke="#a8673f" stroke-width="2" stroke-linecap="round"/>`,
    extra2: () =>
      `<path d="M261 332v6M351 332v6" stroke="${INK}" stroke-width="1.4"/><circle cx="261" cy="341" r="3.6" fill="#F7F3EA" stroke="${INK}" stroke-width="1.3"/><circle cx="351" cy="341" r="3.6" fill="#F7F3EA" stroke="${INK}" stroke-width="1.3"/>`,
    torso: (P) => {
      const bl = '#F4EEDD';
      const car = '#7A3B4E';
      return (
        bodyS(bl) +
        neckS(P) +
        `<path d="M288 378q6 10 18 10q12 0 18 -10" fill="none" ${OL}/>` +
        `<path d="M262 390C272 384 282 380 292 380L304 470L298 642H244L238 440C238 416 248 398 262 390Z" fill="${car}" ${OL}/><path d="M362 376C350 374 336 376 322 380L316 470L322 642H362Z" fill="${car}" ${OL}/>` +
        `<path d="M292 380L304 470L298 642M322 380L316 470L322 642" fill="none" stroke="#9A5468" stroke-width="3"/>` +
        [480, 520, 560, 600]
          .map((y) => `<circle cx="324" cy="${y}" r="3.2" fill="#E8D8B0" stroke="${INK}" stroke-width="1.2"/>`)
          .join('') +
        `<path d="M250 620H296M326 620H362" stroke="#5E2C3B" stroke-width="2"/>` +
        armS(P, car, false)
      );
    },
  },
  {
    id: 'br',
    skin: '#B98159',
    skinSh: '#9A6641',
    hair: '#3A2316',
    cheek: '#D9655F',
    cheekA: 0.38,
    lashes: true,
    line: ['Eyes on', 'the board!'],
    prop: 'none',
    back: (P) =>
      curls(
        [
          [254, 282, 18], [250, 310, 17], [254, 338, 16], [262, 360, 14], [268, 258, 17], [290, 244, 17],
          [316, 242, 17], [340, 252, 17], [356, 276, 18], [362, 304, 17], [358, 332, 16], [350, 358, 14],
        ],
        P.hc
      ),
    front: (P) =>
      curls(
        [
          [270, 284, 10], [282, 272, 11], [298, 266, 11], [315, 266, 11], [331, 272, 11], [343, 284, 10],
        ],
        P.hc
      ) +
      `<path d="M294 264q3 -4 7 -2M322 266q3 -4 7 -1M276 278q3 -4 7 -2" fill="none" stroke="#6a4630" stroke-width="1.6" stroke-linecap="round"/>`,
    extra: () =>
      `<circle cx="260" cy="342" r="6" fill="none" stroke="#E2B13C" stroke-width="2.4"/><circle cx="352" cy="342" r="6" fill="none" stroke="#E2B13C" stroke-width="2.4"/>`,
    torso: (P) => {
      const bl = '#E07A5F';
      const fl = (x: number, y: number, c: string) =>
        `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288]
          .map(
            (a) =>
              `<circle cx="${(4 * Math.cos(rad(a))).toFixed(1)}" cy="${(4 * Math.sin(rad(a))).toFixed(1)}" r="3" fill="${c}"/>`
          )
          .join('')}<circle r="2" fill="#F2C14E"/></g>`;
      const pts: [number, number][] = [
        [262, 420], [290, 402], [340, 404], [252, 470], [300, 446], [344, 450], [276, 500],
        [330, 486], [258, 560], [296, 590], [346, 540], [270, 620], [330, 610], [350, 590],
      ];
      return (
        `<defs><clipPath id="brB"><path d="${BODY}"/></clipPath></defs>` +
        bodyS(bl) +
        `<g clip-path="url(#brB)">${pts.map(([x, y], i) => fl(x, y, i % 2 ? '#FFF7E8' : '#F6D3E4')).join('')}</g>` +
        neckS(P) +
        `<path d="M286 378q20 22 40 0" fill="${bl}" ${OL}/>` +
        `<path d="M290 382q16 14 32 0" fill="none" stroke="#F6D3E4" stroke-width="2"/>` +
        `<g transform="rotate(-8 246 470)"><rect x="216" y="420" width="50" height="96" rx="3" fill="#2F5D50" ${OL}/><rect x="216" y="420" width="9" height="96" fill="#244A40" ${OL}/><rect x="226" y="440" width="16" height="30" rx="2" fill="#F3EEDC" stroke="${INK}" stroke-width="1.4"/><path d="M216 512h50" stroke="#F3EEDC" stroke-width="3"/></g>` +
        armS(P, bl, true)
      );
    },
  },
  {
    id: 'ng',
    skin: '#7B4A2C',
    skinSh: '#5F3620',
    hair: '#141010',
    cheek: '#B5483F',
    cheekA: 0.3,
    mous: true,
    line: ['Face your', 'front!'],
    prop: 'duster',
    front: (P) =>
      `<path d="M260 306C258 280 280 272 306 272C332 272 354 280 352 306C344 296 330 290 306 290C284 290 268 296 260 306Z" fill="${P.hc}" ${OL}/>`,
    top: () =>
      `<path d="M258 294C254 260 278 238 310 238C340 238 360 258 356 292C340 284 322 280 306 280C290 280 272 284 258 294Z" fill="#5C2A3A" ${OL}/>` +
      `<path d="M262 286C278 278 334 276 352 284" fill="none" stroke="#E2B13C" stroke-width="2.4"/><path d="M266 270C282 262 330 262 350 268" fill="none" stroke="#E2B13C" stroke-width="1.6" stroke-dasharray="3 3"/>` +
      `<path d="M296 242C314 228 344 230 358 248C360 260 352 266 344 266C340 252 324 244 296 242Z" fill="#6E3446" ${OL}/>`,
    torso: (P) => {
      const sh = '#2E7D74';
      return (
        `<defs><pattern id="ngP" width="46" height="46" patternUnits="userSpaceOnUse" patternTransform="translate(10 6)"><rect width="46" height="46" fill="${sh}"/><path d="M23 9L35 23L23 37L11 23Z" fill="#F2B33D"/><circle cx="23" cy="23" r="4" fill="#F6EBD0"/><circle cx="0" cy="0" r="4" fill="#F6EBD0"/><circle cx="46" cy="0" r="4" fill="#F6EBD0"/><circle cx="0" cy="46" r="4" fill="#F6EBD0"/><circle cx="46" cy="46" r="4" fill="#F6EBD0"/></pattern></defs>` +
        `<path d="${BODY}" fill="url(#ngP)" ${OL}/>` +
        neckS(P) +
        `<path d="M306 392V642" stroke="${INK}" stroke-width="2"/>` +
        [430, 476, 522, 568]
          .map((y) => `<circle cx="312" cy="${y}" r="2.8" fill="#F6EBD0" stroke="${INK}" stroke-width="1.2"/>`)
          .join('') +
        `<path d="M284 366l18 30l6 -14Z M330 366l-22 16l8 18Z" fill="#F2B33D" ${OL}/>` +
        armS(P, 'url(#ngP)', false)
      );
    },
  },
  {
    id: 'au',
    skin: '#F1C29C',
    skinSh: '#DAA47B',
    hair: '#C49456',
    cheek: '#E88F8F',
    cheekA: 0.5,
    lashes: true,
    line: ['Eyes up', 'here!'],
    prop: 'marker',
    behind: (P) =>
      `<path d="M336 352C352 360 360 378 356 404C352 412 342 410 342 400C344 384 338 372 326 364Z" fill="${P.hc}" ${OL}/><path d="M346 372q6 12 4 26" fill="none" stroke="#a87a40" stroke-width="2" stroke-linecap="round"/><rect x="330" y="352" width="12" height="9" rx="4" fill="#1F9E8E" ${OL} transform="rotate(30 336 356)"/>`,
    front: (P) =>
      `<path d="M258 318C250 268 284 252 308 254C336 254 360 272 354 316C348 298 336 288 318 286C300 284 288 290 278 300C270 304 262 310 258 318Z" fill="${P.hc}" ${OL}/><path d="M318 260q-14 12 -34 30" fill="none" stroke="#e3bd84" stroke-width="2" stroke-linecap="round"/>`,
    top: () =>
      `<path d="M300 264q6 -5 12 0" fill="none" ${OL}/><path d="M268 264q-6 0 -10 6M344 264q6 0 10 6" fill="none" ${OL}/><ellipse cx="285" cy="265" rx="16" ry="9" fill="#2A2C36" ${OL}/><ellipse cx="327" cy="265" rx="16" ry="9" fill="#2A2C36" ${OL}/><path d="M276 262l8 -3M318 262l8 -3" stroke="#8FA6C9" stroke-width="2.2" stroke-linecap="round"/>`,
    extra: () =>
      (
        [
          [272, 336], [278, 340], [268, 342], [340, 336], [334, 340], [344, 342], [300, 332], [312, 332],
        ] as [number, number][]
      )
        .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="#A8683F"/>`)
        .join(''),
    torso: (P) => {
      const po = '#26457A';
      return (
        bodyS(po) +
        neckS(P) +
        `<path d="M300 380V430h12V380" fill="${po}" ${OL}/><circle cx="306" cy="398" r="2.4" fill="#F4F1E8"/><circle cx="306" cy="416" r="2.4" fill="#F4F1E8"/>` +
        `<path d="M284 366l16 22l6 -10Z M330 366l-18 12l6 14Z" fill="${po}" ${OL}/><path d="M288 372l11 15M326 372l-12 9" stroke="#F4F1E8" stroke-width="2"/>` +
        `<path d="M294 384L296 452M320 384L318 452" stroke="#1F9E8E" stroke-width="6" stroke-linecap="round"/><path d="M294 384L296 452M320 384L318 452" stroke="${INK}" stroke-width="1" stroke-opacity=".4"/>` +
        `<rect x="290" y="448" width="34" height="44" rx="3" fill="#FBFAF4" ${OL}/><rect x="296" y="456" width="12" height="14" fill="#B9C8DA" stroke="${INK}" stroke-width="1.2"/><path d="M312 458h8M312 464h6M296 478h22M296 484h16" stroke="#8C9099" stroke-width="1.6"/><rect x="290" y="448" width="34" height="5" fill="#1F9E8E" ${TH}/>` +
        armS(P, po, true)
      );
    },
  },
];

const CHAIN = `<path d="M258 320C238 342 244 376 280 388M354 320C370 342 364 374 336 388" fill="none" stroke="${INK}" stroke-width="3.6" stroke-dasharray="0.1 5" stroke-linecap="round"/><path d="M258 320C238 342 244 376 280 388M354 320C370 342 364 374 336 388" fill="none" stroke="#E2B13C" stroke-width="2.2" stroke-dasharray="0.1 5" stroke-linecap="round"/>`;

function teacherFor(id: ClassroomId): Teacher {
  const t = CAST.find((c) => c.id === id) ?? CAST[0];
  if (!t) throw new Error('no teachers');
  return t;
}

export function teacherSVG(id: ClassroomId, mode: TeacherMode): string {
  const T = teacherFor(id);
  const P: Look = { skin: T.skin, skinSh: T.skinSh, hc: T.hair };
  const warn = mode === 'warning';
  let head = '';
  let face = '';
  head += T.back ? T.back(P) : '';
  head += `<ellipse cx="261" cy="322" rx="6.5" ry="10" fill="${T.skin}" ${OL}/><ellipse cx="351" cy="322" rx="6.5" ry="10" fill="${T.skin}" ${OL}/><ellipse cx="306" cy="318" rx="46" ry="52" fill="${T.skin}" ${OL}/>`;
  const gz = warn ? [-5, 5] : [-4, 4];
  face += `<circle cx="276" cy="346" r="7" fill="${T.cheek}" fill-opacity="${T.cheekA}"/><circle cx="338" cy="346" r="7" fill="${T.cheek}" fill-opacity="${T.cheekA}"/>`;
  if (T.extra) face += T.extra(P);
  if (T.lashes) face += lashS;
  for (const [x, y] of [
    [284, 322],
    [328, 322],
  ] as const) {
    const gx = x + (gz[0] ?? 0);
    const gy = y + (gz[1] ?? 0);
    face += `<circle cx="${x}" cy="${y}" r="17" fill="#fff" fill-opacity="${T.glasses ? 0.85 : 1}" ${OL}/><circle cx="${gx}" cy="${gy}" r="5" fill="${INK}"/><circle cx="${gx - 1.6}" cy="${gy - 1.8}" r="1.5" fill="#fff"/>`;
  }
  if (T.glasses) {
    face += `<path d="M301 320Q306 314 311 320" fill="none" ${OL}/><path d="M267 320L261 319M345 320L351 319" fill="none" ${OL}/>`;
    face += `<path d="M291 311L297 306M293 317L296 314" stroke="#fff" stroke-width="2.4" stroke-linecap="round" fill="none"/>`;
  }
  if (T.chain) face += CHAIN;
  if (T.extra2) face += T.extra2(P);
  if (mode === 'caught')
    face += `<path d="M268 288L298 302M316 302L346 288" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;
  else if (warn)
    face += `<path d="M268 296Q284 290 300 296M314 296Q330 290 346 296" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  else
    face += `<path d="M268 295Q284 280 300 292M314 292Q330 280 346 295" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  face += `<path d="M304 330Q298 343 308 345" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
  if (mode === 'caught')
    face += `<ellipse cx="307" cy="360" rx="11" ry="9" fill="#8B2E2E" ${OL}/><path d="M298 354h18" stroke="#fff" stroke-width="3"/>`;
  else if (warn)
    face += `<path d="M294 358Q306 352 320 358" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
  else
    face += `<path d="M289 351Q307 378 325 351Q307 357 289 351Z" fill="#8B2E2E" ${OL}/><path d="M293 353Q307 360 321 353L320 357Q307 364 294 357Z" fill="#fff"/>`;
  if (T.mous)
    face += `<path d="M289 346Q297 337 306 344Q315 337 324 346Q315 352 306 349Q297 352 289 346Z" fill="${T.hair}" ${OL}/>`;
  const beh = T.behind ? T.behind(P) : '';
  const behHead = T.behindHead ? T.behindHead(P) : beh;
  const headG = `<g>${warn ? behHead : ''}${head}${T.front(P)}${T.top ? T.top(P) : ''}${face}</g>`;
  const pr = PROPS[T.prop] ?? { back: '', front: '' };
  const torso = beh + T.torso(P) + pr.back + handS(P) + pr.front;
  const body = warn
    ? `<g transform="translate(${T.warnDx ?? 56} 34)">${headG}</g>`
    : `${torso}${headG}`;
  const R = res();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(W * R)}" height="${Math.round(H * R)}" viewBox="0 0 ${W} ${H}">${body}</svg>`;
}

/** Size of the leaning-in teacher, against the drawn art (anchored bottom-right). */
const LEAN_SCALE = 0.9;

/** The speech bubble from the top of the page down to the teacher's head. */
function bubble(ctx: Ctx, lines: [string, string], col: string): void {
  ctx.font = `700 20px ${HAND}`;
  const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const w = Math.min(200, tw + 26);
  const cx = Math.min(290, 352 - w / 2);
  const x = cx - w / 2;
  const y = 170;
  const h = 58;
  // points at the top of the head (the leaning pose is scaled about the bottom-right)
  const tip = [W - (W - 304) * LEAN_SCALE, H - (H - 250) * LEAN_SCALE] as const;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.fillStyle = '#FFFDF6';
  ctx.beginPath();
  ctx.moveTo(cx - 12, y + h - 1);
  ctx.lineTo(tip[0], tip[1]);
  ctx.lineTo(cx + 8, y + h - 1);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#FFFDF6';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 10.5, y + h);
  ctx.lineTo(cx + 6.5, y + h);
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  lines.forEach((l, i) => {
    let s = 20;
    ctx.font = `700 ${s}px ${HAND}`;
    while (s > 15 && ctx.measureText(l).width > w - 16) {
      s -= 0.5;
      ctx.font = `700 ${s}px ${HAND}`;
    }
    ctx.fillText(l, cx, y + 23 + i * 23);
  });
  ctx.restore();
}

function exclaim(ctx: Ctx): void {
  ctx.save();
  ctx.fillStyle = C.red;
  ctx.font = `700 28px ${HAND}`;
  ctx.translate(244, 262);
  ctx.rotate(rad(-18));
  ctx.fillText('!', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.fillStyle = C.red;
  ctx.font = `700 28px ${HAND}`;
  ctx.translate(356, 262);
  ctx.rotate(rad(14));
  ctx.textAlign = 'end';
  ctx.fillText('!', 0, 0);
  ctx.restore();
}

/** "Caught by Ma'am!" as two bubble lines. */
export function caughtLines(caughtLine: string): [string, string] {
  const m = /^(Caught by)\s+(.+)$/.exec(caughtLine);
  if (m && m[1] && m[2]) return [m[1], m[2]];
  return [caughtLine, ''];
}

/** How long an SVG may take to decode before we give up on it. */
const SVG_TIMEOUT_MS = 1500;

function loadSvg(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const im = new Image();
    const timer = window.setTimeout(
      () => reject(new Error('teacher art timed out')),
      SVG_TIMEOUT_MS
    );
    im.onload = () => {
      window.clearTimeout(timer);
      resolve(im);
    };
    im.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('teacher art failed to load'));
    };
    im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

type Box = { x: number; y: number; w: number; h: number };

/**
 * The part of the 360x640 screen each pose can paint, in world units (measured over all
 * seven teachers and the longest caught line, plus a margin). The overlay canvas covers
 * only this box, not the whole screen: at render resolution 3 that is about 3.7 MB per
 * pose instead of 8 MB. Edges are multiples of 4 so they land on whole pixels at every
 * render resolution (always a multiple of 0.25).
 */
export const TEACHER_BOX: Record<TeacherMode, Box> = {
  // head peeking up at the right, "Footsteps..." along the bottom
  warning: { x: 96, y: 252, w: W - 96, h: H - 252 },
  // leaning in from the bottom-right, the bubble above
  over: { x: 144, y: 164, w: W - 144, h: H - 164 },
  caught: { x: 144, y: 164, w: W - 144, h: H - 164 },
};

/** Overlay for one teacher mode, with bubble or footsteps, covering TEACHER_BOX[mode]. */
export async function teacherCanvas(
  id: ClassroomId,
  mode: TeacherMode,
  caughtLine: string
): Promise<HTMLCanvasElement> {
  const im = await loadSvg(teacherSVG(id, mode));
  const b = TEACHER_BOX[mode];
  // drawn in world coordinates: the canvas origin sits at the box's top-left
  const [c, x] = worldCanvas(b.w, b.h, b.x, b.y);
  if (mode === 'warning') x.drawImage(im, 0, 0, W, H);
  else {
    // leaning in: a little smaller, anchored at the bottom-right corner, so the page's
    // exercise and figures stay clear of their shoulder
    x.save();
    x.translate(W, H);
    x.scale(LEAN_SCALE, LEAN_SCALE);
    x.translate(-W, -H);
    x.drawImage(im, 0, 0, W, H);
    x.restore();
  }
  if (mode === 'warning') {
    x.save();
    x.shadowColor = 'rgba(0,0,0,.6)';
    x.shadowBlur = 4 * res();
    x.fillStyle = C.paper;
    x.font = `600 26px ${HAND}`;
    x.textAlign = 'center';
    x.fillText('Footsteps…', 180, 624);
    x.restore();
  } else if (mode === 'over') {
    bubble(x, teacherFor(id).line, INK);
  } else {
    bubble(x, caughtLines(caughtLine), C.red);
    exclaim(x);
  }
  return c;
}
