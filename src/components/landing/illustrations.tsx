/** Custom SVG illustrations used by the landing page. Decorative: always aria-hidden. */

const stroke = "hsl(var(--border))";
const primary = "hsl(var(--primary))";

export const StepWriteArt = () => (
  <svg viewBox="0 0 320 170" className="h-full w-full" aria-hidden="true">
    <rect x="20" y="16" width="280" height="138" rx="10" fill="hsl(var(--background))" stroke={stroke} />
    <rect x="20" y="16" width="280" height="24" rx="10" fill="hsl(var(--card))" />
    <circle cx="36" cy="28" r="3.5" fill="#ef5350" />
    <circle cx="48" cy="28" r="3.5" fill="#ffb300" />
    <circle cx="60" cy="28" r="3.5" fill="#43a047" />
    <rect x="36" y="56" width="70" height="8" rx="4" fill={primary} />
    <rect x="36" y="76" width="120" height="6" rx="3" fill={stroke} />
    <rect x="36" y="92" width="96" height="6" rx="3" fill={stroke} />
    <rect x="36" y="108" width="108" height="6" rx="3" fill={stroke} />
    <rect x="36" y="124" width="60" height="6" rx="3" fill={stroke} />
    <line x1="168" y1="48" x2="168" y2="142" stroke={stroke} />
    <rect x="184" y="52" width="78" height="10" rx="5" fill="hsl(var(--foreground))" opacity="0.85" />
    <rect x="184" y="74" width="100" height="6" rx="3" fill={stroke} />
    <rect x="184" y="90" width="84" height="6" rx="3" fill={stroke} />
    <rect x="184" y="108" width="100" height="22" rx="4" fill="hsl(var(--card))" stroke={stroke} />
    <rect x="192" y="116" width="52" height="6" rx="3" fill={primary} opacity="0.8" />
  </svg>
);

export const StepShareArt = () => (
  <svg viewBox="0 0 320 170" className="h-full w-full" aria-hidden="true">
    <rect x="40" y="26" width="240" height="118" rx="10" fill="hsl(var(--background))" stroke={stroke} />
    <rect x="58" y="48" width="130" height="8" rx="4" fill="hsl(var(--foreground))" opacity="0.8" />
    <rect x="58" y="68" width="190" height="6" rx="3" fill={stroke} />
    <rect x="58" y="84" width="160" height="6" rx="3" fill={stroke} />
    <rect x="58" y="100" width="176" height="6" rx="3" fill={stroke} />
    <rect x="58" y="116" width="90" height="6" rx="3" fill={stroke} />
    <line x1="150" y1="96" x2="150" y2="112" stroke="#e5603a" strokeWidth="2" />
    <path d="M150 112 l0 10 l5 -3 l4 8 l3 -1.5 l-4 -8 l6 -1 z" fill="#e5603a" />
    <rect x="156" y="124" width="38" height="12" rx="6" fill="#e5603a" />
    <line x1="214" y1="70" x2="214" y2="86" stroke="#2fb86b" strokeWidth="2" />
    <rect x="218" y="60" width="34" height="12" rx="6" fill="#2fb86b" />
    <rect x="96" y="8" width="128" height="26" rx="13" fill={primary} />
    <text x="160" y="25" textAnchor="middle" fontFamily="JetBrains Mono, monospace" fontSize="11" fill="#fff">
      /team-notes
    </text>
  </svg>
);

export const StepExportArt = () => (
  <svg viewBox="0 0 320 170" className="h-full w-full" aria-hidden="true">
    <g transform="translate(70 22)">
      <rect width="96" height="126" rx="6" fill="#f4f5f7" />
      <rect x="12" y="16" width="52" height="8" rx="4" fill="#1f2430" />
      <rect x="12" y="34" width="72" height="5" rx="2.5" fill="#c5cad3" />
      <rect x="12" y="46" width="64" height="5" rx="2.5" fill="#c5cad3" />
      <rect x="12" y="58" width="70" height="5" rx="2.5" fill="#c5cad3" />
      <rect x="12" y="76" width="72" height="30" rx="3" fill="#e3e6eb" />
      <text x="48" y="120" textAnchor="middle" fontSize="9" fontFamily="Inter, sans-serif" fontWeight="600" fill="#d93025">
        PDF
      </text>
    </g>
    <g transform="translate(190 52)">
      <circle cx="40" cy="40" r="40" fill="hsl(var(--card))" stroke={stroke} />
      <path d="M40 14 l11 9 v7 l-11 -6 l-11 6 v-7 z" fill="none" />
      <rect x="28" y="30" width="24" height="26" rx="5" fill="none" stroke={primary} strokeWidth="3" />
      <rect x="35" y="39" width="10" height="9" rx="2" fill={primary} />
      <path d="M33 30 v-5 a7 7 0 0 1 14 0 v5" fill="none" stroke={primary} strokeWidth="3" />
    </g>
    <path d="M172 85 h14" stroke={stroke} strokeWidth="2" strokeDasharray="3 4" />
  </svg>
);

/** Soft leaf/blob shapes behind the hero, echoing the reference layout. */
export const HeroGlow = () => (
  <svg className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] w-full" viewBox="0 0 1440 640" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
    <defs>
      <radialGradient id="glow-a" cx="50%" cy="0%" r="70%">
        <stop offset="0%" stopColor={primary} stopOpacity="0.28" />
        <stop offset="100%" stopColor={primary} stopOpacity="0" />
      </radialGradient>
      <linearGradient id="leaf" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor={primary} stopOpacity="0.35" />
        <stop offset="100%" stopColor={primary} stopOpacity="0" />
      </linearGradient>
    </defs>
    <rect width="1440" height="640" fill="url(#glow-a)" />
    <path d="M250 250 C 330 150 460 160 470 190 C 430 290 340 330 250 250 Z" fill="url(#leaf)" transform="rotate(-18 360 240)" />
    <path d="M1190 250 C 1110 150 980 160 970 190 C 1010 290 1100 330 1190 250 Z" fill="url(#leaf)" transform="rotate(18 1080 240)" />
  </svg>
);
