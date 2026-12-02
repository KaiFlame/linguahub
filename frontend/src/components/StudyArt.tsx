import { languageIdentity } from "../types/languages";

export function StudyArt({ code = "de" }: { code?: string }) {
  const { greeting, locale } = languageIdentity(code);
  return (
    <svg
      className="study-art"
      viewBox="0 0 460 270"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path
        fill="var(--hero-mid)"
        d="M141-9h319v280H207c-58-35-102-68-91-116 9-48-54-74-27-115 13-19 35-30 52-49Z"
      />
      <path
        fill="var(--hero-soft)"
        d="M305-9h155v280h-88c-3-51-79-34-94-87-10-36 20-54 4-80-17-28-87-36-55-80 17-21 52-25 78-33Z"
      />
      <path
        d="M147 165c20-24 60-28 93-14 39 17 79 50 135 35 25-7 49-22 63-38"
        fill="none"
        stroke="var(--hero-orbit)"
        strokeWidth="1.5"
        strokeDasharray="3 8"
      />
      <circle cx="159" cy="70" r="27" fill="var(--hero-orb)" opacity=".72" />
      <circle cx="367" cy="197" r="10" fill="var(--hero-orb)" opacity=".88" />
      <circle cx="404" cy="92" r="4" fill="var(--hero-paper)" />
      <g transform="translate(207 102) rotate(-11)">
        <path
          d="M0 16Q26 6 59 22Q88 4 116 16v74Q86 82 59 96Q29 82 0 90Z"
          fill="var(--hero-mid)"
          stroke="var(--hero-paper)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <path
          d="M59 22v74M13 35q16-4 32 3m-32 13q16-4 32 3m26-16q15-7 30-3m-30 19q15-7 30-3m-30 19q15-7 23-4"
          fill="none"
          stroke="var(--hero-paper)"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity=".85"
        />
        <path
          d="M34 13v33l8-7 8 8V18"
          fill="var(--hero-paper)"
          stroke="var(--hero-paper)"
          strokeLinejoin="round"
        />
      </g>
      <g transform="translate(272 59) rotate(8)">
        <rect width="110" height="49" rx="12" fill="var(--hero-paper)" />
        <path d="m16 46 0 13 18-12" fill="var(--hero-paper)" />
        <text
          x="55"
          y="31"
          textAnchor="middle"
          fill="var(--wine)"
          fontWeight="750"
          fontSize="21"
          lang={locale}
        >
          {greeting}
        </text>
      </g>
      <path
        d="M185 106v13m-7-7h14m199 34v19m-10-10h20"
        stroke="var(--hero-paper)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
