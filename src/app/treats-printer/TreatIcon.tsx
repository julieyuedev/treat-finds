/**
 * The treat sticker icons on printed receipts, drawn in the house style the
 * flan established: plum outlines, flat fills, palette-true colors with the
 * food's own hue where it needs one. One 24x24 viewBox each, kept simple
 * enough to read inside the custard sticker dot.
 */
export type TreatKind =
  | "dumpling"
  | "corndog"
  | "mooncake"
  | "donut"
  | "croissant"
  | "cinnamonroll"
  | "cake"
  | "cookie"
  | "icecream"
  | "mochi"
  | "bread"
  | "pretzel"
  | "coffee"
  | "boba"
  | "chocolate"
  | "fruit"
  | "pie"
  | "popcorn"
  | "candy"
  | "noodles"
  | "rice"
  | "soda"
  | "swirl";

const S = "#4a1230";
const W = 1.5;

const ICONS: Record<TreatKind, JSX.Element> = {
  dumpling: (
    <g>
      <path d="M4 16 q0 -9 8 -9 q8 0 8 9 q-3 3 -8 3 q-5 0 -8 -3 z" fill="#fff2d6" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M9 8.5 q1 3 0 5 M12 7.5 q0 3.5 0 5.5 M15 8.5 q-1 3 0 5" fill="none" stroke={S} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  ),
  corndog: (
    <g>
      <rect x="11" y="15" width="2" height="6" rx="1" fill="#e0aa5a" stroke={S} strokeWidth="1.1" />
      <path d="M8 3 q4 -2 8 0 q2 5 0 10 q-4 2 -8 0 q-2 -5 0 -10 z" fill="#f2a93b" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M9 5.5 q3 2 6 0 M9 9 q3 2 6 0" fill="none" stroke="#e34a6f" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  ),
  mooncake: (
    <g>
      <circle cx="12" cy="12" r="8" fill="#f2a93b" stroke={S} strokeWidth={W} />
      <circle cx="12" cy="12" r="4.5" fill="none" stroke={S} strokeWidth="1.1" />
      <path d="M12 4 l1 3 M12 20 l0 -3 M4 12 l3 0 M20 12 l-3 0 M6.5 6.5 l2 2 M17.5 6.5 l-2 2 M6.5 17.5 l2 -2 M17.5 17.5 l-2 -2" stroke={S} strokeWidth="1" strokeLinecap="round" />
    </g>
  ),
  donut: (
    <g>
      <circle cx="12" cy="12" r="8" fill="#f2a93b" stroke={S} strokeWidth={W} />
      <path d="M4.5 11 q2 2.5 4 0.5 q2 2.5 3.5 0.5 q2 2 3.5 0 q2 2 4 0.5 q0.4 -0.5 0.5 -1 q-1 -7 -8 -7 q-7 0 -8 7 q0.2 0.3 0.5 -0.5 z" fill="#f2b9b3" stroke={S} strokeWidth="1.1" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.6" fill="#fff7ef" stroke={S} strokeWidth="1.2" />
      <circle cx="8.5" cy="8" r="0.7" fill="#ffc93c" /><circle cx="14" cy="7" r="0.7" fill="#3fbf9a" /><circle cx="17" cy="9.5" r="0.7" fill="#ca47cb" />
    </g>
  ),
  croissant: (
    <g>
      <path d="M4 15 q-1 -4 3 -6 q2 -4 5 -4 q3 0 5 4 q4 2 3 6 q-2 3 -5 2 q-3 2 -6 0 q-3 1 -5 -2 z" fill="#f2a93b" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M8.5 6.5 q0.5 5 0 9.5 M15.5 6.5 q-0.5 5 0 9.5" fill="none" stroke={S} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  ),
  cake: (
    <g>
      <path d="M5 19 l3.5 -13 q7 2 10 8 l-4 8 q-5 1 -9.5 -3 z" fill="#fff2d6" stroke={S} strokeWidth={W} strokeLinejoin="round" transform="rotate(-8 12 12)" />
      <path d="M8.8 11.2 q3.4 1.3 6.2 3.8" fill="none" stroke="#f2b9b3" strokeWidth="1.6" strokeLinecap="round" transform="rotate(-8 12 12)" />
      <circle cx="9.5" cy="6" r="2" fill="#e34a6f" stroke={S} strokeWidth="1.1" />
    </g>
  ),
  cinnamonroll: (
    <g>
      <rect x="4.5" y="8.5" width="15" height="11" rx="4" fill="#e0aa5a" stroke={S} strokeWidth={W} />
      <path d="M7.5 16.2 q4.5 2 9 0" fill="none" stroke={S} strokeWidth="1" strokeLinecap="round" opacity="0.5" />
      <path
        d="M5 11.5 q0 -6 7 -6 q7 0 7 6 q-1.4 1.8 -3 0.7 q-1.4 1.7 -3.6 0.5 q-1.9 1.5 -3.6 -0.4 q-1.9 1.1 -3.8 -0.8 z"
        fill="#fff7ef"
        stroke={S}
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M9.5 8.6 q2.5 1.4 5 0" fill="none" stroke={S} strokeWidth="0.9" strokeLinecap="round" opacity="0.45" />
    </g>
  ),
  cookie: (
    <g>
      <circle cx="12" cy="12" r="8" fill="#e0aa5a" stroke={S} strokeWidth={W} />
      <circle cx="9" cy="9.5" r="1.2" fill={S} /><circle cx="14.5" cy="8.5" r="1" fill={S} />
      <circle cx="15.5" cy="14" r="1.2" fill={S} /><circle cx="9.5" cy="15" r="1" fill={S} /><circle cx="12.5" cy="11.8" r="0.9" fill={S} />
    </g>
  ),
  icecream: (
    <g>
      <path d="M8 12 h8 l-4 10 z" fill="#f2a93b" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M9.5 14.5 l5 0 M10.8 17.5 l2.4 0" stroke={S} strokeWidth="0.9" strokeLinecap="round" />
      <path d="M7.5 12 q-1.5 -8 4.5 -9 q6 1 4.5 9 z" fill="#f2b9b3" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M9.8 6.6 q2.2 1.2 4.4 0" fill="none" stroke="#fff7ef" strokeWidth="1.4" strokeLinecap="round" />
    </g>
  ),
  mochi: (
    <g>
      <rect x="11.2" y="4" width="1.6" height="17" rx="0.8" fill="#e0aa5a" stroke={S} strokeWidth="0.9" />
      <circle cx="12" cy="6.5" r="3" fill="#f2b9b3" stroke={S} strokeWidth={W} />
      <circle cx="12" cy="12.5" r="3" fill="#fff7ef" stroke={S} strokeWidth={W} />
      <circle cx="12" cy="18.5" r="3" fill="#3fbf9a" stroke={S} strokeWidth={W} />
    </g>
  ),
  bread: (
    <g>
      <path d="M4 13 q0 -6 8 -6 q8 0 8 6 l0 4 q0 2 -2 2 h-12 q-2 0 -2 -2 z" fill="#f2a93b" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M4.5 13.5 q7.5 -3 15 0" fill="none" stroke="#fff2d6" strokeWidth="2" strokeLinecap="round" />
    </g>
  ),
  pretzel: (
    <g>
      {/* Ribbon drawn twice: plum underlay, tan overlay = outlined dough. */}
      <g fill="none" strokeLinecap="round">
        <path d="M5.5 17.5 q-2.8 -9.5 6.5 -11.5 q9.3 2 6.5 11.5 M8.5 10.5 q3 6 9.5 7 M15.5 10.5 q-3 6 -9.5 7" stroke={S} strokeWidth="4.6" />
        <path d="M5.5 17.5 q-2.8 -9.5 6.5 -11.5 q9.3 2 6.5 11.5 M8.5 10.5 q3 6 9.5 7 M15.5 10.5 q-3 6 -9.5 7" stroke="#e0aa5a" strokeWidth="2.6" />
      </g>
      <circle cx="9.5" cy="7.6" r="0.6" fill="#fff7ef" /><circle cx="14.8" cy="8.2" r="0.6" fill="#fff7ef" /><circle cx="12.2" cy="14" r="0.6" fill="#fff7ef" />
    </g>
  ),
  coffee: (
    <g>
      <path d="M6 8 h10 l-1.5 12 h-7 z" fill="#fff2d6" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M16 10 q3 0 2.5 3 q-0.5 2.5 -3 2.5" fill="none" stroke={S} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M8.2 11 h6.6" stroke="#e0aa5a" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M10 5.5 q0.5 -1.5 0 -2.5 M13 5.5 q0.5 -1.5 0 -2.5" fill="none" stroke={S} strokeWidth="1" strokeLinecap="round" opacity="0.6" />
    </g>
  ),
  boba: (
    <g>
      <path d="M7 8 h10 l-1.5 13 h-7 z" fill="#f7ddc2" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M13.3 3 l-2.9 5" stroke="#e34a6f" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="9.5" cy="18" r="1" fill={S} /><circle cx="12" cy="18.6" r="1" fill={S} /><circle cx="14.4" cy="18" r="1" fill={S} />
      <circle cx="10.5" cy="15.6" r="1" fill={S} /><circle cx="13.4" cy="15.8" r="1" fill={S} />
    </g>
  ),
  chocolate: (
    <g>
      <rect x="5" y="4.5" width="14" height="15" rx="1.5" fill="#8a5738" stroke={S} strokeWidth={W} transform="rotate(-6 12 12)" />
      <path d="M11.2 4.2 l1.6 15.3 M4.8 12.4 l14.2 -1.5" stroke={S} strokeWidth="1" strokeLinecap="round" transform="rotate(-6 12 12)" />
      <rect x="5" y="4.5" width="14" height="5" fill="#f2b9b3" stroke={S} strokeWidth="1.1" transform="rotate(-6 12 12)" />
    </g>
  ),
  fruit: (
    <g>
      <circle cx="12" cy="13.5" r="7.5" fill="#f2b9b3" stroke={S} strokeWidth={W} />
      <path d="M12 7 q0.5 4 0 6.5" fill="none" stroke={S} strokeWidth="1" strokeLinecap="round" opacity="0.55" />
      <path d="M12 6 q0 -2.5 2 -3.5 M12 6 q3.5 -2 5 0.5 q-2.5 1.8 -5 -0.5 z" fill="#3fbf9a" stroke={S} strokeWidth="1.1" strokeLinejoin="round" />
    </g>
  ),
  pie: (
    <g>
      <path d="M4 14 q8 -3 16 0 l-1 4 q-7 2.5 -14 0 z" fill="#f2a93b" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M4 14 q2 -2.5 4 0 q2 -2.5 4 0 q2 -2.5 4 0 q2 -2.5 4 0" fill="none" stroke={S} strokeWidth="1.1" strokeLinecap="round" />
      <path d="M9.5 8 q0.6 -1.6 0 -3 M14.5 8 q0.6 -1.6 0 -3" fill="none" stroke={S} strokeWidth="1" strokeLinecap="round" opacity="0.6" />
    </g>
  ),
  popcorn: (
    <g>
      <path d="M6.5 10 l1.5 11 h8 l1.5 -11 z" fill="#fff7ef" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M9.2 11.3 l0.85 8.6 M12 11.3 l0 8.6 M14.8 11.3 l-0.85 8.6" stroke="#e34a6f" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="9" cy="8" r="2.2" fill="#fff2d6" stroke={S} strokeWidth="1.1" />
      <circle cx="15" cy="8" r="2.2" fill="#fff2d6" stroke={S} strokeWidth="1.1" />
      <circle cx="12" cy="6.5" r="2.4" fill="#fff7ef" stroke={S} strokeWidth="1.1" />
    </g>
  ),
  candy: (
    <g>
      <circle cx="12" cy="12" r="5" fill="#ca47cb" stroke={S} strokeWidth={W} />
      <path d="M12 9 q2.5 1.5 0 3 q-2.5 1.5 0 3" fill="none" stroke="#fff7ef" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M7.2 10.5 l-3.7 -2 l1.2 3.5 l-1.2 3.5 l3.7 -2 z" fill="#f2b9b3" stroke={S} strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M16.8 10.5 l3.7 -2 l-1.2 3.5 l1.2 3.5 l-3.7 -2 z" fill="#f2b9b3" stroke={S} strokeWidth="1.1" strokeLinejoin="round" />
    </g>
  ),
  noodles: (
    <g>
      <path d="M4.5 12 h15 l-2 8 q-5.5 2 -11 0 z" fill="#fff2d6" stroke={S} strokeWidth={W} strokeLinejoin="round" />
      <path d="M7 12 q0.5 -5 2 -7 M11 12 q0 -5.5 1 -8 M15.5 12 q0 -5 -1 -7.5" fill="none" stroke="#f2a93b" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M6.4 15.5 q5.6 1.4 11.2 0" fill="none" stroke="#e34a6f" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  ),
  rice: (
    <g>
      <ellipse cx="12" cy="17.5" rx="9" ry="3" fill="#fff7ef" stroke={S} strokeWidth={W} />
      <path
        d="M6 16.5 q-0.5 -3 2 -4 q0 -3 3 -3 q0.5 -2.5 3.5 -2 q3 0.5 3 3 q2.5 1 2 3.5 q1 1.5 0.5 2.5 q-7 2 -14 0 z"
        fill="#fffdf7"
        stroke={S}
        strokeWidth={W}
        strokeLinejoin="round"
      />
      <path d="M9 12.5 l1.2 0.5 M13 10.5 l1.2 0.5 M11 15 l1.2 0.4 M15.5 13.5 l1.1 0.5" stroke={S} strokeWidth="0.8" strokeLinecap="round" opacity="0.4" />
      <path d="M3.8 15.5 q1.6 -2.2 3.6 -0.4 q-1.4 2.4 -3.6 0.4 z" fill="#f2a93b" stroke={S} strokeWidth="1" strokeLinejoin="round" />
      <path d="M17 16.8 q1.4 -2.4 3.4 -0.8 q-1 2.6 -3.4 0.8 z" fill="#f2a93b" stroke={S} strokeWidth="1" strokeLinejoin="round" />
    </g>
  ),
  soda: (
    <g>
      <rect x="7.5" y="6" width="9" height="13.5" rx="2" fill="#3fbf9a" stroke={S} strokeWidth={W} />
      <path d="M8 7.8 q4 1.2 8 0" fill="none" stroke={S} strokeWidth="0.9" opacity="0.5" />
      <rect x="7.5" y="11" width="9" height="4.2" fill="#fff7ef" stroke={S} strokeWidth="0.9" />
      <circle cx="12" cy="13.1" r="1" fill="#e34a6f" />
      <path d="M10.8 4.2 q1.2 -1 2.4 0" fill="none" stroke={S} strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="17.8" cy="4" r="0.8" fill="#ffc93c" /><circle cx="19.4" cy="6.4" r="0.6" fill="#ffc93c" /><circle cx="16.6" cy="2" r="0.5" fill="#ffc93c" />
    </g>
  ),
  swirl: (
    <g>
      <circle cx="12" cy="12" r="8" fill="#fff7ef" stroke={S} strokeWidth={W} />
      <path d="M12 7.5 q4.5 0.5 4 4.5 q-0.5 4 -4 4 q-3.5 0 -3.5 -3.5 q0 -3 3 -3 q2.3 0 2.3 2.3" fill="none" stroke="#e34a6f" strokeWidth="1.6" strokeLinecap="round" />
    </g>
  ),
};

export function TreatIcon({ kind, className }: { kind: TreatKind; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {ICONS[kind] ?? ICONS.swirl}
    </svg>
  );
}
