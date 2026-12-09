// Renders PWA icons from the MoveMentor logo. Run: node scripts/make-icons.mjs
import sharp from 'sharp';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = new URL('../public/icons/', import.meta.url);
mkdirSync(out, { recursive: true });
const icon = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
// Full-bleed square version (no rounded tile) for maskable + Apple icons: bubble scaled to the safe zone.
const inner = icon.replace(/<rect x="0" y="0" width="512" height="512" rx="112" fill="#0f1a2b"\/>/, '');
const square = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#0f1a2b"/><g transform="translate(${256 - 256 * scale} ${256 - 256 * scale}) scale(${scale})">${inner.replace(/^[\s\S]*?<title>.*?<\/title>/, '').replace(/<\/svg>\s*$/, '')}</g></svg>`;
const jobs = [
  ['icon-192.png', icon, 192],
  ['icon-512.png', icon, 512],
  ['maskable-512.png', square(0.72), 512],
  ['apple-touch-icon.png', square(0.82), 180],
];
for (const [name, svg, size] of jobs) {
  await sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(fileURLToPath(new URL(name, out)));
}
console.log('icons written');
