// Dev helper: renders all pieces on both square colours into one PNG (path from argv).
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
const out = process.argv[2];
const S = 120, roles = ['K','Q','R','B','N','P'];
const rows = [['w','#e3e9f0'],['w','#6f8fb3'],['b','#e3e9f0'],['b','#6f8fb3']];
const comps = [];
for (let r = 0; r < rows.length; r++) for (let c = 0; c < 6; c++) {
  const svg = readFileSync(new URL(`../public/pieces/${rows[r][0]}${roles[c]}.svg`, import.meta.url));
  const tile = await sharp({ create: { width: S, height: S, channels: 4, background: rows[r][1] } })
    .composite([{ input: await sharp(svg, { density: 300 }).resize(S, S).png().toBuffer() }]).png().toBuffer();
  comps.push({ input: tile, left: c * S, top: r * S });
}
await sharp({ create: { width: 6 * S, height: 4 * S, channels: 4, background: '#0f1a2b' } }).composite(comps).png().toFile(out);
console.log('preview at', out);
