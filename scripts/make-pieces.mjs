// Generates the MoveMentor piece set (12 SVGs) into public/pieces.
// Own design: flat, bold, rounded. Run: node scripts/make-pieces.mjs
import { writeFileSync, mkdirSync } from 'node:fs';

const OUT = new URL('../public/pieces/', import.meta.url);
mkdirSync(OUT, { recursive: true });

const palette = {
  w: { fill: '#f6f8fb', shade: '#d5dde8', line: '#1a2233', detail: '#1a2233' },
  b: { fill: '#2b3854', shade: '#1d273c', line: '#080d17', detail: '#9fb3cf' },
};

const base = (c) =>
  `<rect x="22" y="77" width="56" height="12" rx="4.5" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>` +
  `<rect x="26" y="83" width="48" height="3" rx="1.5" fill="${c.shade}"/>`;

const shapes = {
  P: (c) => `
    <path d="M40 46 C40 58 33 66 29 78 H71 C67 66 60 58 60 46 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <rect x="36" y="40" width="28" height="8" rx="4" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    <circle cx="50" cy="27" r="13" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    ${base(c)}`,
  R: (c) => `
    <path d="M35 40 H65 L67 71 H33 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M27 16 H38 V24 H44.5 V16 H55.5 V24 H62 V16 H73 V35 H27 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <rect x="30" y="34" width="40" height="7" rx="2" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    <rect x="27" y="69" width="46" height="9" rx="3" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    ${base(c)}`,
  B: (c) => `
    <path d="M40 66 C40 72 33 74 30 78 H70 C67 74 60 72 60 66 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <rect x="35" y="59" width="30" height="8" rx="4" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    <path d="M50 19 C37 29 32 40 34 49 C36 57 43 60 50 60 C57 60 64 57 66 49 C68 40 63 29 50 19 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M56 31 L46 44" stroke="${c.detail}" stroke-width="3.6" stroke-linecap="round"/>
    <circle cx="50" cy="13" r="6" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    ${base(c)}`,
  N: (c) => `
    <path d="M50 20 C70 22 82 38 81 62 L80 78 H30 C30 64 50 62 50 46 C44 52 38 56 34 60 C29 64 24 66 20 63 C15 60 14 55 17 50 C21 42 26 36 28 30 C30 26 31 22 33 19 L31 8 L40 14.5 L45 7 L48.5 19.5 Z"
      fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M53 26 C66 30 73 43 73 62" fill="none" stroke="${c.detail}" stroke-width="3" stroke-linecap="round" opacity="0.55"/>
    <circle cx="36" cy="31" r="3" fill="${c.detail}"/>
    <circle cx="21.5" cy="56" r="1.8" fill="${c.detail}"/>
    ${base(c)}`,
  Q: (c) => `
    <path d="M30 64 L22 31 L33 47 L36 23 L44 43 L50 18 L56 43 L64 23 L67 47 L78 31 L70 64 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <circle cx="22" cy="29" r="5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="36" cy="21" r="5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="50" cy="15" r="5.5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="64" cy="21" r="5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <circle cx="78" cy="29" r="5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <path d="M30 64 H70 L73 78 H27 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M32 70 H68" stroke="${c.detail}" stroke-width="3" stroke-linecap="round" opacity="0.6"/>
    ${base(c)}`,
  K: (c) => `
    <path d="M37 44 H63 L69 71 H31 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <path d="M39 38 C37 28 43 23 50 23 C57 23 63 28 61 38 Z" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2" stroke-linejoin="round"/>
    <rect x="46.5" y="5" width="7" height="19" rx="1.5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <rect x="40.5" y="10.5" width="19" height="7" rx="1.5" fill="${c.fill}" stroke="${c.line}" stroke-width="3"/>
    <rect x="33" y="37" width="34" height="8" rx="4" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    <rect x="27" y="69" width="46" height="9" rx="3" fill="${c.fill}" stroke="${c.line}" stroke-width="3.2"/>
    ${base(c)}`,
};

for (const color of ['w', 'b']) {
  for (const [role, draw] of Object.entries(shapes)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100">${draw(palette[color])}</svg>\n`;
    writeFileSync(new URL(`${color}${role}.svg`, OUT), svg);
  }
}
console.log('pieces written');
