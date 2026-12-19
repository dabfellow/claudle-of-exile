import { writeFileSync } from 'node:fs';
const out = [];
function put(P, L) {
  for (const [a, b] of L) out.push(`<line x1="${P[a][0].toFixed(1)}" y1="${P[a][1].toFixed(1)}" x2="${P[b][0].toFixed(1)}" y2="${P[b][1].toFixed(1)}" stroke="#8a6a32" stroke-width="4"/>`);
  for (const k in P) { const [x, y, t] = P[k]; out.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${t === 'g' ? 20 : t === 'n' ? 16 : 8}" fill="${t === 'g' ? '#D85A30' : t === 'n' ? '#EF9F27' : '#2b2f3a'}" stroke="#d8b46a" stroke-width="2.5"/>`); }
}
const A = { t: [130, 62, 'n'], t1: [148, 112, 's'], g: [165, 165, 'g'], h1: [183, 215, 's'], H1: [201, 262, 'n'], h2: [219, 310, 's'], H2: [237, 358, 'n'], h3: [255, 406, 's'], H3: [273, 454, 'n'], h4: [288, 500, 's'], u1: [104, 78, 's'], U: [58, 78, 'n'], e1: [38, 132, 's'], E: [30, 188, 'n'], e2: [40, 245, 's'], W: [70, 298, 'n'], l1: [112, 280, 's'], M: [152, 252, 'n'], i1: [122, 180, 's'], I: [78, 186, 'n'], b1: [212, 146, 's'], B: [258, 128, 'n'] };
Object.assign(A, { u1: [112, 78, 's'], U: [66, 52, 'n'], t: [154, 48, 'n'], e1: [38, 116, 's'], E: [28, 188, 'n'], e2: [38, 260, 's'], W: [72, 322, 'n'], l1: [104, 282, 's'], M: [140, 246, 'n'] });
A.t = [130, 34, 'n'];
A.u1 = [108, 92, 's'];
put(A, 't-t1 t1-g g-h1 h1-H1 H1-h2 h2-H2 H2-h3 h3-H3 H3-h4 t1-u1 u1-U U-e1 e1-E E-e2 e2-W W-l1 l1-M M-h1 g-i1 i1-I I-E g-b1 b1-B'.split(' ').map((x) => x.split('-')));
const C = {}, L = [];
let th = 0.4, i = 0;
while (th < 2 * Math.PI * 2.15) {
  const r = 26 + th * 9.6;
  C['n' + i] = [500 + r * Math.cos(th), 285 + r * Math.sin(th), i === 0 ? 'g' : i % 2 ? 's' : 'n'];
  if (i) L.push(['n' + (i - 1), 'n' + i]);
  th += 46 / r; i++;
}
for (const a of [4, 9, 14]) {
  let best = null;
  for (let b = a + 4; b < i; b++) { const d = Math.hypot(C['n' + a][0] - C['n' + b][0], C['n' + a][1] - C['n' + b][1]); if (d < 76 && (!best || d < best[1])) best = [b, d]; }
  if (best) L.push(['n' + a, 'n' + best[0]]);
}
const z = 'n' + (i - 1), p = 'n' + (i - 2), m = Math.hypot(C[z][0] - C[p][0], C[z][1] - C[p][1]);
const ux = (C[z][0] - C[p][0]) / m, uy = (C[z][1] - C[p][1]) / m, hx = C[z][0] + ux * 46, hy = C[z][1] + uy * 46;
C.h = [hx, hy, 'n']; C.j1 = [hx + ux * 32 - uy * 30, hy + uy * 32 + ux * 30, 's']; C.j2 = [hx + ux * 32 + uy * 30, hy + uy * 32 - ux * 30, 's'];
L.push([z, 'h'], ['h', 'j1'], ['h', 'j2']);
put(C, L);
for (const [x, n] of [[160, 'Ravager: axe'], [500, 'Plaguewright: serpent']]) out.push(`<text x="${x}" y="568" text-anchor="middle" fill="#eadfc8" font-family="sans-serif" font-size="18">${n}</text>`);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 590" width="1050" height="885"><rect width="700" height="590" fill="#15171d"/>${out.join('')}</svg>`;
writeFileSync(process.argv[2] + '/ascendancy-shapes.svg', svg);
