// WS10 — small hand-made animations laid over an entry's illustration, where the entry tells a
// little story the picture can act out (the sun going down, a boat crossing, steam, a fire).
// Scenery only, like the pictures themselves (docs/images.md): no people and no cultural objects.
// Coordinates are the picture's own 960 × 960 pixels; Diary.tsx crops the overlay as it crops the
// picture. The movement itself is in journal.css (`scene-*`), so pausing is one CSS rule.
import type { CSSProperties, ReactNode } from 'react';

export interface Scene {
  /** Completes "Movement added to follow the entry: …". */
  story: string;
  layers: SceneLayer[];
}
export interface SceneLayer {
  /** How the layer is mixed with the pencil drawing under it. */
  blend: 'normal' | 'multiply' | 'screen' | 'color-dodge';
  /** `uid` keeps gradient and mask ids unique: a page is drawn more than once while it turns. */
  /** `src` is the picture itself, for scenes that reuse a piece of the drawing. */
  draw: (uid: string, src: string) => ReactNode;
}
const layer = (blend: SceneLayer['blend'], draw: SceneLayer['draw']): SceneLayer => ({
  blend,
  draw,
});

const delay = (s: number, extra?: CSSProperties): CSSProperties => ({
  animationDelay: `${s}s`,
  ...extra,
});

/** Repeatable "random" number in 0–1, so the vapour is the same on every visit and in every copy. */
const rand = (seed: number, n: number): number => {
  const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/**
 * Vapour from an opening `spread` wide at (x, y): soft puffs that leave one after another, slow as
 * they climb about `rise`, swell, lean with the air and thin away. The filter on the layer (see
 * `vapour`) then tears them into wisps.
 */
function plume(x: number, y: number, spread: number, rise: number, seed: number): ReactNode {
  const count = 12;
  return Array.from({ length: count }, (_, i) => {
    const r = (n: number) => rand(seed + i * 1.7, n);
    const seconds = 4.6 + r(1) * 2.4;
    return (
      <g key={`${seed}-${i}`} transform={`translate(${x + (r(2) - 0.5) * spread} ${y})`}>
        <g
          className="scene-sway"
          style={{ animationDuration: `${2.4 + r(3) * 2}s`, animationDelay: `${-r(4) * 4}s` }}
        >
          <circle
            className="scene-steam"
            r={spread / 3 + 7 + r(5) * 5}
            style={
              {
                animationDuration: `${seconds}s`,
                // Negative: the plume is already rising when the page opens.
                animationDelay: `${-(i / count + r(6) * 0.08) * seconds}s`,
                '--dx': `${(r(7) - 0.3) * 54}px`,
                '--rise': `${-rise * (0.75 + r(8) * 0.5)}px`,
                '--grow': 2.3 + r(9) * 1.7,
                '--peak': 0.7 + r(10) * 0.3,
              } as CSSProperties
            }
          />
        </g>
      </g>
    );
  });
}

/** One layer of the breakfast steam, in `colour`: all three plumes, torn and softened together. */
const vapour =
  (colour: string, strength: number, shift = 0): SceneLayer['draw'] =>
  (u) => (
    <>
      <defs>
        <radialGradient id={`${u}-puff`}>
          <stop offset="0" stopColor={colour} stopOpacity={strength} />
          <stop offset=".55" stopColor={colour} stopOpacity={strength * 0.45} />
          <stop offset="1" stopColor={colour} stopOpacity="0" />
        </radialGradient>
        <filter id={`${u}-air`} filterUnits="userSpaceOnUse" x="0" y="120" width="960" height="720">
          <feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="3" seed="11" />
          <feDisplacementMap
            in="SourceGraphic"
            scale="30"
            xChannelSelector="R"
            yChannelSelector="G"
          />
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
      </defs>
      <g
        fill={`url(#${u}-puff)`}
        filter={`url(#${u}-air)`}
        transform={`translate(${shift} ${shift})`}
      >
        {plume(290, 530, 40, 130, 1)}
        {plume(656, 527, 40, 125, 2)}
        {plume(474, 482, 8, 165, 3)}
      </g>
    </>
  );

/** Ripples leaving the brig: [x, y, drift x, drift y, seconds, start]. */
const WAKE: [number, number, number, number, number, number][] = [
  [716, 586, 70, 4, 5, 0],
  [712, 594, 86, 10, 6, -1.6],
  [720, 600, 64, 16, 5.4, -3.1],
  [708, 590, 96, 7, 6.6, -4.4],
  [436, 590, -34, 9, 4.6, -0.8],
  [444, 597, -26, 15, 5.2, -2.7],
  [520, 603, -8, 18, 5.8, -3.6],
  [620, 604, 10, 18, 6.2, -1.2],
];

/**
 * Trees round the cove, each lifted from the drawing inside a soft outline and swayed about the foot
 * of its trunk: [outline, pivot x, pivot y, seconds, start].
 */
const TREES: [string, number, number, number, number][] = [
  [
    'M-30 345 -10 150 110 80 265 90 360 185 355 315 255 350 175 340 125 425 55 440z',
    90,
    480,
    4.6,
    0,
  ],
  ['M250 400 268 345 330 325 388 350 394 420 370 470 280 470z', 322, 485, 3.7, -1.4],
  ['M775 430 800 350 880 320 975 350 975 470 930 505 820 500z', 902, 520, 4.1, -2.6],
];

/**
 * Corners of the map lying in the case: [outline of the corner, hinge x, hinge y, how it lifts,
 * seconds, start]. Each folds up along a line through its hinge, towards the middle of the sheet.
 */
const CORNERS: [string, number, number, string, number, number][] = [
  ['640.9 588.4 692.7 601.7 640.9 618.9', 640.9, 604, 'skewY(-11deg) scaleX(.8)', 6.5, 0],
  ['432.8 656 529.1 656 466.7 676.7', 480, 656, 'skewX(-9deg) scaleY(.45)', 7.5, -2.8],
  ['385 588.6 338.3 598.3 385 626.8', 385, 606, 'skewY(10deg) scaleX(.8)', 8.5, -5.5],
];

/** Ducks in a loose line, far off: [x, y, size, bob seconds, start] within the moving group. */
const DUCKS: [number, number, number, number, number][] = [
  [0, 0, 1, 1.5, 0],
  [-30, 5, 0.9, 1.3, -0.5],
  [-52, -2, 0.82, 1.7, -0.9],
  [-84, 6, 0.86, 1.4, -0.2],
];

/** The grazing horse's head and neck, traced from the drawing, cut across the neck at the shoulder. */
const HORSE_HEAD =
  'M538 506 552 513 556 508 561 497 568 484 577 472 588 461 596 455 594 521 588 524 585 531 584 542 581 553 575 564 569 574 565 583 560 590 549 590 543 585 540 576 540 560 541 545 542 533 544 523 541 515z';

/** Where bare ground is painted behind the head: the same outline, stopping short of the hinge. */
const HORSE_GROUND = HORSE_HEAD.replace('588 461 596 455 594 521 588 524 585 531', '581 500');

const SPARKS: [x: number, y: number, after: number, drift: number][] = [
  [446, 500, 0, 14],
  [454, 492, 0.6, -10],
  [440, 506, 1.3, 22],
  [450, 496, 1.9, -18],
  [444, 502, 2.6, 6],
  [458, 498, 3.1, 26],
];

export const SCENES: Readonly<Record<string, Scene>> = {
  // "we encountered a severe gale of Wind from the N.W., & the Vessel laid too for 3 nights & 2 days"
  'gellibrand-1836-01-17': {
    story: 'the ship lies to in the gale, rolling and pitching on the swell',
    layers: [
      // The ship is lifted from the drawing with a margin of sky and sea round her, and rocked about
      // her waterline. The margin is wider than she ever moves, so the ship as drawn stays hidden.
      layer('normal', (u, src) => (
        <>
          <defs>
            <filter id={`${u}-feather`} x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur stdDeviation="11" />
            </filter>
            <mask id={`${u}-ship`} maskUnits="userSpaceOnUse" x="0" y="0" width="760" height="700">
              <path
                d="M70 575 78 400 150 150 250 10 430 40 500 190 655 350 650 410 575 560 545 622 150 626z"
                fill="#fff"
                filter={`url(#${u}-feather)`}
              />
            </mask>
          </defs>
          <g className="scene-ship">
            <image href={src} width="960" height="960" mask={`url(#${u}-ship)`} />
          </g>
        </>
      )),
    ],
  },

  // "the little Brig was dispatch'd to Batavia"
  'macarthur-letter-1791-03-07': {
    story:
      'the little brig stands out of the cove, her reflection and wake moving on the water, the trees stirring ashore',
    layers: [
      layer('normal', (u, src) => (
        <>
          <defs>
            <filter id={`${u}-edge`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="9" />
            </filter>
            {TREES.map(([outline], i) => (
              <mask
                key={i}
                id={`${u}-tree${i}`}
                maskUnits="userSpaceOnUse"
                width="960"
                height="960"
              >
                <path d={outline} fill="#fff" filter={`url(#${u}-edge)`} />
              </mask>
            ))}
          </defs>
          {TREES.map(([, x, y, seconds, after], i) => (
            <g
              key={i}
              className="scene-tree"
              style={{
                transformOrigin: `${x}px ${y}px`,
                animationDuration: `${seconds}s`,
                animationDelay: `${after}s`,
              }}
            >
              <image href={src} width="960" height="960" mask={`url(#${u}-tree${i})`} />
            </g>
          ))}
        </>
      )),
      // The water under her, lifted from the drawing and set gently rocking.
      layer('normal', (u, src) => (
        <>
          <defs>
            <filter id={`${u}-feather`} x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="14" />
            </filter>
            <mask
              id={`${u}-water`}
              maskUnits="userSpaceOnUse"
              x="340"
              y="560"
              width="480"
              height="180"
            >
              <ellipse
                cx="578"
                cy="648"
                rx="160"
                ry="38"
                fill="#fff"
                filter={`url(#${u}-feather)`}
              />
            </mask>
          </defs>
          <g mask={`url(#${u}-water)`}>
            <image className="scene-shimmer" href={src} width="960" height="960" />
          </g>
        </>
      )),
      layer('multiply', (u) => (
        <>
          <defs>
            <filter
              id={`${u}-hand`}
              filterUnits="userSpaceOnUse"
              x="340"
              y="540"
              width="520"
              height="160"
            >
              <feTurbulence type="fractalNoise" baseFrequency=".05" numOctaves="2" seed="4" />
              <feDisplacementMap
                in="SourceGraphic"
                scale="5"
                xChannelSelector="R"
                yChannelSelector="G"
              />
            </filter>
          </defs>
          <g
            fill="none"
            stroke="#4a453d"
            strokeWidth="2.4"
            strokeLinecap="round"
            filter={`url(#${u}-hand)`}
          >
            {WAKE.map(([x, y, dx, dy, seconds, after], i) => (
              <g key={i} transform={`translate(${x} ${y})`}>
                <path
                  className="scene-wake"
                  d="M-16 0q8-4 16 0t16 0"
                  style={
                    {
                      animationDuration: `${seconds}s`,
                      animationDelay: `${after}s`,
                      '--dx': `${dx}px`,
                      '--dy': `${dy}px`,
                    } as CSSProperties
                  }
                />
              </g>
            ))}
          </g>
        </>
      )),
    ],
  },

  // "as the Sun was about setting, pointing to it, said come to morrow"
  'thomas-1839-01-14': {
    story: 'the sun goes down across the river, and comes back for “to morrow”',
    // First a patch of paper over the sun as drawn. Then the dusk, with the moving sun as a hole in
    // it: inside the hole the drawing shows through untouched, so the trees on the far bank stay in
    // front of the sun as it sinks.
    layers: [
      layer('normal', (u) => (
        <>
          <defs>
            {/* The sky as it would be behind the sun: the drawing's glow, brighter up and left. */}
            <radialGradient
              id={`${u}-paper`}
              gradientUnits="userSpaceOnUse"
              cx="353.5"
              cy="362.5"
              r="34"
              fx="347"
              fy="356"
            >
              <stop offset="0" stopColor="#f0e8da" />
              <stop offset=".75" stopColor="#e7ddcd" />
              <stop offset="1" stopColor="#e2d7c6" />
            </radialGradient>
            <filter id={`${u}-soft`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          </defs>
          <circle
            className="scene-patch"
            cx="353.5"
            cy="362.5"
            r="29"
            fill={`url(#${u}-paper)`}
            filter={`url(#${u}-soft)`}
          />
        </>
      )),
      // The sun itself: a disc that bleaches the paper under it to white but leaves pencil lines
      // dark, so it is there from the first moment and still passes behind the trees.
      layer('color-dodge', (u) => (
        <>
          <defs>
            <clipPath id={`${u}-above`}>
              <rect width="960" height="453" />
            </clipPath>
          </defs>
          <g clipPath={`url(#${u}-above)`}>
            <circle className="scene-sun" cx="353.5" cy="362.5" r="21.5" fill="#181818" />
          </g>
        </>
      )),
      layer('multiply', (u) => (
        <>
          <defs>
            <clipPath id={`${u}-sky`}>
              <rect width="960" height="453" />
            </clipPath>
            <mask id={`${u}-sun`} maskUnits="userSpaceOnUse" x="0" y="0" width="960" height="960">
              <rect width="960" height="960" fill="#fff" />
              <g clipPath={`url(#${u}-sky)`}>
                <circle className="scene-sun" cx="353.5" cy="362.5" r="21.5" />
              </g>
            </mask>
            <linearGradient
              id={`${u}-dusk`}
              gradientUnits="userSpaceOnUse"
              x2="0"
              y1="120"
              y2="840"
            >
              <stop offset="0" stopColor="#8f96bd" />
              <stop offset=".4" stopColor="#f0ae7c" />
              <stop offset=".47" stopColor="#d2b9a6" />
              <stop offset="1" stopColor="#a39fa8" />
            </linearGradient>
            <filter id={`${u}-blur`} x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
          </defs>
          <g mask={`url(#${u}-sun)`}>
            <rect
              className="scene-dusk"
              y="120"
              width="960"
              height="720"
              fill={`url(#${u}-dusk)`}
            />
            <ellipse
              className="scene-dusk"
              cx="352"
              cy="503"
              rx="22"
              ry="44"
              fill="#c9c1b8"
              filter={`url(#${u}-blur)`}
            />
          </g>
        </>
      )),
    ],
  },

  // "Went out on Horseback on my new Saddle — to see the Allotment on the Yarra"
  'mccrae-1841-03-10': {
    story: 'the saddle horse, tethered on the allotment, nibbles at the grass',
    layers: [
      // Only the head and neck move: they are lifted from the drawing along their own outline and
      // hinged where the neck meets the shoulder. Bare ground is painted where the head was drawn,
      // so nothing shows behind it when it lifts.
      layer('normal', (u, src) => (
        <>
          <defs>
            <filter id={`${u}-soften`}>
              <feGaussianBlur stdDeviation=".6" />
            </filter>
            <mask
              id={`${u}-head`}
              maskUnits="userSpaceOnUse"
              x="520"
              y="440"
              width="100"
              height="160"
            >
              <path d={HORSE_HEAD} fill="#fff" filter={`url(#${u}-soften)`} />
            </mask>
          </defs>
          <path d={HORSE_GROUND} fill="#e5dbc9" />
          <g className="scene-nibble">
            <image href={src} width="960" height="960" mask={`url(#${u}-head)`} />
          </g>
        </>
      )),
    ],
  },

  // "a case wth sundry presents … 39 Bks of great importance … wth a Map of Australia"
  'thomas-letter-1839-09-08-2': {
    story: 'the map lying in the opened case lifts at its corners in the wind',
    layers: [
      layer('normal', (u, src) =>
        CORNERS.map(([outline, x, y, lift, seconds, after], i) => {
          const timing = { animationDuration: `${seconds}s`, animationDelay: `${after}s` };
          return (
            <g key={i}>
              <clipPath id={`${u}-corner${i}`}>
                <polygon points={outline} />
              </clipPath>
              {/* What the lifted corner uncovers: its own shadow on the books. */}
              <polygon
                className="scene-flick-shadow"
                points={outline}
                fill="#5a544b"
                style={timing}
              />
              <g
                className="scene-flick"
                style={
                  { ...timing, transformOrigin: `${x}px ${y}px`, '--lift': lift } as CSSProperties
                }
              >
                <image href={src} width="960" height="960" clipPath={`url(#${u}-corner${i})`} />
              </g>
            </g>
          );
        }),
      ),
    ],
  },

  // "Banks of the Yarra Port Phillip"
  'thomas-letter-1839-09-10': {
    story: 'ducks paddle along the Yarra beyond the tent',
    layers: [
      // Small and soft, as pencil would put them at that distance: a dark body, a paler back, a
      // smudge of reflection and a scratch or two of wake.
      layer('multiply', (u) => (
        <>
          <defs>
            <filter id={`${u}-hand`} x="-30%" y="-60%" width="160%" height="220%">
              <feTurbulence type="fractalNoise" baseFrequency=".18" numOctaves="2" seed="9" />
              <feDisplacementMap
                in="SourceGraphic"
                scale="1.6"
                xChannelSelector="R"
                yChannelSelector="G"
              />
              <feGaussianBlur stdDeviation=".35" />
            </filter>
          </defs>
          <g className="scene-ducks">
            {DUCKS.map(([x, y, size, seconds, after], i) => (
              <g
                key={i}
                transform={`translate(${x} ${y}) scale(${size})`}
                filter={`url(#${u}-hand)`}
              >
                <path
                  d="M-9 5.5h17M-6 7.5h11"
                  stroke="#4a453d"
                  strokeOpacity=".45"
                  strokeWidth="1.2"
                />
                <path
                  d="M-12 4h-9M-11 6.5h-12M-13 1.5h-6"
                  stroke="#4a453d"
                  strokeOpacity=".4"
                  strokeWidth=".7"
                  strokeLinecap="round"
                />
                <g
                  className="scene-paddle"
                  style={{ animationDuration: `${seconds}s`, animationDelay: `${after}s` }}
                >
                  <path
                    d="M-9 1q-2-3-4-3q3 5 8 6q6 1 10-2q1-2 0-3q1-4 3-4q2 0 2 2l3 1l-3 .7q-1 3-3 4q-6-3-16-1.700z"
                    fill="#3f3a33"
                    fillOpacity=".8"
                  />
                  <path
                    d="M-6 .5q5-2 10 0"
                    fill="none"
                    stroke="#fbf6ea"
                    strokeWidth="1.1"
                    strokeOpacity=".5"
                  />
                </g>
              </g>
            ))}
          </g>
        </>
      )),
    ],
  },

  // "he called a Boat we crossed the Yarra together"
  'thomas-1839-01-22': {
    story: 'a boat crosses the Yarra to the far bank',
    layers: [
      // The boat is the artist's own: the one drawn on the bank, cut out of the picture and shown
      // small on the water, so it is in the same pencil as everything round it.
      layer('normal', (u, src) => (
        <>
          <defs>
            <filter id={`${u}-feather`}>
              <feGaussianBlur stdDeviation="2.5" />
            </filter>
            <mask
              id={`${u}-hull`}
              maskUnits="userSpaceOnUse"
              x="600"
              y="480"
              width="320"
              height="160"
            >
              <path
                d="M624 549l32-7 119-13 109-25 11 5-3 22-13 34-30 29-50 15-80 7-68-2-16-15-9-28z"
                fill="#fff"
                filter={`url(#${u}-feather)`}
              />
            </mask>
            <filter id={`${u}-smudge`} x="-50%" y="-100%" width="200%" height="300%">
              <feGaussianBlur stdDeviation="7" />
            </filter>
          </defs>
          <g className="scene-boat">
            <g className="scene-bob">
              {/* Its reflection and the water it disturbs, as soft graphite. */}
              <ellipse
                cx="6"
                cy="46"
                rx="120"
                ry="13"
                fill="#4a453d"
                fillOpacity=".4"
                filter={`url(#${u}-smudge)`}
              />
              <path
                d="M-150 52q22-7 44 0M96 34q26-8 52 0M-60 66q30-8 60 0M150 50q20-6 40 0M40 70q24-7 48 0"
                fill="none"
                stroke="#4a453d"
                strokeOpacity=".5"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <image
                href={src}
                width="960"
                height="960"
                transform="translate(-760 -562)"
                mask={`url(#${u}-hull)`}
              />
            </g>
          </g>
        </>
      )),
    ],
  },

  // "Mrs T— made each a pint of good warm Milk Water and Sugar"
  'thomas-1839-01-24': {
    story: 'steam rises from the kettle and the pint mugs',
    layers: [
      // Steam is seen two ways: as shadow against the bright paper, as light against the dark tent.
      layer('multiply', vapour('#7d766b', 0.8, 3)),
      layer('normal', vapour('#fffdf8', 1)),
    ],
  },

  // "the Fire shinning … a very dark night … not without having a light all night"
  'thomas-1839-02-05': {
    story: 'the fire burns through the dark night, and a light is kept in the tent',
    layers: [
      layer('screen', (u) => (
        <>
          <defs>
            <radialGradient id={`${u}-fire`}>
              <stop offset="0" stopColor="#ffc477" stopOpacity=".95" />
              <stop offset=".35" stopColor="#ff9d3c" stopOpacity=".4" />
              <stop offset="1" stopColor="#ff9d3c" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`${u}-lamp`}>
              <stop offset="0" stopColor="#ffe9b0" stopOpacity=".9" />
              <stop offset="1" stopColor="#ffe9b0" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle className="scene-glow" cx="442" cy="545" r="180" fill={`url(#${u}-fire)`} />
          <circle className="scene-lamp" cx="620" cy="462" r="46" fill={`url(#${u}-lamp)`} />
          <path
            className="scene-flame"
            d="M446 552c-17-14-13-35-3-47c2 10 8 9 8-25c13 18 23 45 6 72z"
            fill="#ffe2a6"
          />
          <path
            className="scene-flame scene-flame--b"
            d="M440 552c-11-10-8-24-1-33c1 8 6 7 7-12c9 12 14 30 3 45z"
            fill="#fff6dc"
          />
          {SPARKS.map(([x, y, after, drift]) => (
            <circle
              key={after}
              className="scene-spark"
              cx={x}
              cy={y}
              r="2"
              fill="#ffd9a0"
              style={delay(after, { '--drift': `${drift}px` } as CSSProperties)}
            />
          ))}
        </>
      )),
    ],
  },
};
