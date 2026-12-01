import { writeFileSync } from 'node:fs';
const D = process.argv[2];
const STEP = 46;
const circle = (cx, cy, r, from = 0) => ({ circle: [cx, cy, r, from] });
const S = (...p) => ({ pts: p, smooth: true });
const C = (...p) => ({ pts: p, smooth: true, closed: true });
const P = (...p) => ({ pts: p });
const Z = (...p) => ({ pts: p, closed: true });
/** each: name, gate point, tilt degrees, paths in order; path ends snap onto nodes already there */
const pics = {
  'Anvil: anvil and hammer': { gate: [165, 212], paths: [
    Z([22, 152], [95, 132], [165, 132], [295, 132], [292, 178], [215, 198], [206, 246], [256, 292], [165, 292], [74, 292], [124, 246], [115, 198]),
    P([165, 132], [165, 212], [165, 292]), Z([92, 30], [172, 30], [172, 84], [92, 84]), P([172, 57], [315, 57]), P([132, 84], [132, 132])] },
  'Warlord: war horn': { gate: [196, 236], paths: [
    S([42, 88], [48, 188], [110, 262], [200, 276], [264, 220], [296, 130]), S([42, 88], [90, 165], [140, 204], [190, 196], [222, 158], [232, 108]),
    P([296, 130], [266, 106], [232, 108]), P([42, 88], [30, 40]), P([112, 262], [135, 204]), P([200, 276], [190, 196])] },
  'Matador: cape and sword': { gate: [158, 168], paths: [
    S([158, 72], [92, 88], [52, 150], [20, 240], [50, 296], [104, 268], [160, 300]), S([158, 72], [224, 84], [262, 140], [308, 220], [290, 290], [220, 262], [160, 300]),
    P([158, 72], [158, 168], [160, 300]), P([160, 300], [162, 350]), P([104, 34], [158, 34], [212, 34]), P([158, 34], [158, 72]), P([158, 34], [158, -10])] },
  'Vanguard: shield and spear': { gate: [150, 190], paths: [
    circle(150, 190, 105, -45), P([150, 190], [150, 85]), P([150, 190], [255, 190]), P([150, 190], [45, 190]), P([150, 190], [150, 295]),
    P([224, 116], [258, 82]), Z([258, 82], [262, 36], [308, 22], [300, 70]), P([76, 264], [40, 300], [8, 332])] },
  'Bloodletter: dripping dagger': { gate: [240, 92], paths: [
    P([196, 48], [240, 92], [286, 138]), S([218, 70], [150, 96], [80, 150], [36, 238]), S([264, 116], [210, 190], [130, 232], [36, 238]),
    P([240, 92], [278, 54], [312, 20]), P([36, 238], [36, 284]), P([128, 230], [128, 272]), Z([128, 272], [108, 312], [128, 344], [148, 312]), P([240, 92], [172, 146], [104, 192])] },
  'Longshot: drawn bow': { gate: [228, 175], paths: [
    S([112, 8], [178, 48], [216, 108], [228, 175]), S([228, 175], [216, 242], [178, 302], [112, 342]), P([112, 8], [34, 175]), P([112, 342], [34, 175]),
    P([34, 175], [228, 175]), P([228, 175], [272, 175], [316, 175]), P([272, 175], [276, 136]), P([272, 175], [276, 214]), P([276, 136], [316, 175]), P([276, 214], [316, 175])] },
  'Falconer: diving hawk': { gate: [196, 208], paths: [
    S([306, 300], [282, 244], [196, 208], [120, 140], [50, 50]), S([50, 50], [44, 96], [100, 190], [170, 262], [250, 290], [306, 300]), P([50, 50], [22, 22]), P([50, 50], [84, 18]),
    S([196, 208], [226, 140], [206, 70], [176, 0]), S([176, 0], [160, 66], [150, 120], [142, 162]), S([170, 262], [112, 272], [60, 296], [4, 340]), S([4, 340], [40, 262], [74, 214], [100, 190])] },
  'Marksman: struck target': { gate: [140, 200], paths: [
    circle(140, 200, 118, -45), circle(140, 200, 58, -45), P([140, 200], [181, 159], [223, 117]), P([223, 117], [258, 82], [292, 48]), P([292, 48], [298, 8]), P([292, 48], [330, 44]), P([258, 82], [264, 40]), P([258, 82], [300, 78]),
    P([99, 241], [57, 283])] },
  'Wellspring: breaking wave': { gate: [166, 210], paths: [
    S([4, 310], [58, 250], [96, 160], [160, 74], [244, 56], [300, 108], [290, 168]), S([290, 168], [262, 122], [216, 112], [176, 148], [166, 210], [212, 276], [312, 310]), P([4, 310], [312, 310]), P([290, 168], [292, 214]), P([256, 152], [248, 188])] },
  'Alchemist: pouring flask': { gate: [112, 214], paths: [
    S([146, 142], [84, 136], [36, 176], [32, 240], [76, 290], [140, 286], [182, 242], [182, 184]), P([146, 142], [186, 98], [222, 58]), P([182, 184], [226, 142], [260, 96]), P([206, 44], [242, 78], [276, 110]),
    P([36, 220], [112, 214], [186, 218]), S([276, 110], [298, 150], [302, 200], [296, 250]), Z([296, 250], [272, 296], [296, 330], [320, 296]), P([112, 214], [90, 252]), P([112, 214], [138, 250])] },
  'Stormcaller: storm and bolt': { gate: [160, 130], spiral: true, paths: [
    S(...Array.from({ length: 12 }, (_, i) => { const t = 0.2 + i * 0.6; return [160 + (i * 10.5) * Math.cos(t), 130 + (i * 10.5) * Math.sin(t)]; })),
    S(...Array.from({ length: 12 }, (_, i) => { const t = 3.34 + i * 0.6; return [160 + (i * 10.5) * Math.cos(t), 130 + (i * 10.5) * Math.sin(t)]; })),
    P([160, 238], [118, 282], [166, 290], [120, 350]), ] },
  'Flagellant: lashing whip': { gate: [152, 226], paths: [
    S([20, 336], [62, 284], [104, 248], [152, 226]), S([152, 226], [224, 232], [278, 190], [268, 118], [204, 92], [146, 130], [152, 226]), S([104, 248], [40, 216], [34, 150], [80, 110], [146, 130]),
    S([268, 118], [300, 66], [262, 16], [186, 22], [120, 46]), P([120, 46], [78, 22]), P([120, 46], [80, 66])] },
  'Lightkeeper: hanging lantern': { gate: [160, 226], paths: [
    circle(160, 22, 26, 90), P([160, 48], [160, 86]), P([96, 112], [160, 86], [224, 112]), P([96, 112], [224, 112]), S([96, 112], [72, 188], [96, 264]), S([224, 112], [248, 188], [224, 264]), P([96, 264], [224, 264]),
    P([96, 264], [80, 306], [240, 306], [224, 264]), C([160, 226], [128, 196], [160, 146], [192, 196]), P([160, 226], [160, 264])] },
  'Arbiter: tipped scales': { gate: [160, 78], paths: [
    P([44, 122], [160, 78], [276, 34]), P([160, 78], [160, 306]), P([98, 330], [160, 306], [222, 330]), P([98, 330], [222, 330]), P([160, 78], [160, 34]),
    P([44, 122], [6, 202]), P([44, 122], [84, 202]), P([6, 202], [84, 202]), S([6, 202], [44, 244], [84, 202]), P([276, 34], [238, 116]), P([276, 34], [314, 116]), P([238, 116], [314, 116]), S([238, 116], [276, 158], [314, 116])] },
  'Headsman: executioner’s mask': { gate: [160, 196], tilt: 8, paths: [
    S([160, 4], [92, 44], [56, 120], [54, 214], [30, 300]), S([160, 4], [228, 44], [264, 120], [266, 214], [290, 300]), P([30, 300], [96, 306], [160, 346], [224, 306], [290, 300]),
    P([160, 196], [160, 100], [160, 4]), Z([130, 150], [84, 140], [94, 180]), Z([190, 150], [236, 140], [226, 180]), P([130, 150], [160, 196]), P([190, 150], [160, 196]), P([160, 196], [160, 346])] },
  'Hexer: weeping eye': { gate: [160, 130], paths: [
    S([4, 140], [76, 72], [160, 50], [244, 72], [316, 140]), S([4, 140], [76, 196], [160, 214], [244, 196], [316, 140]), circle(160, 130, 48, 90), P([160, 130], [160, 178], [160, 214]), P([160, 82], [160, 50]), P([112, 130], [4, 140]),
    P([76, 72], [54, 30]), P([160, 50], [160, 8]), P([244, 72], [268, 30]), P([80, 198], [80, 240]), Z([80, 240], [60, 284], [80, 318], [100, 284]), P([216, 206], [216, 248], [216, 292])] },
};
Object.assign(pics, (await import('./over.mjs')).default({ S, C, P, Z, circle }));
const catmull = (p, closed) => {
  const out = [], n = p.length, at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  out.push(closed ? p[0] : p[n - 1]);
  return out;
};
const even = (line) => {
  const len = [0];
  for (let i = 1; i < line.length; i++) len.push(len[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const T = len.at(-1), n = Math.max(1, Math.round(T / STEP)), out = [];
  for (let k = 0; k <= n; k++) { const want = (T * k) / n; let i = len.findIndex((l) => l >= want - 1e-6); if (i < 1) i = 1; const f = (want - len[i - 1]) / (len[i] - len[i - 1] || 1); out.push([0, 1].map((j) => line[i - 1][j] + (line[i][j] - line[i - 1][j]) * f)); }
  return out;
};
const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const side = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
const cells = [], report = [];
Object.entries(pics).forEach(([name, pic], idx) => {
  const N = [], E = new Set();
  const node = (p, snap) => { let best = -1, bd = snap; N.forEach((q, i) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = i; } }); if (best >= 0) return best; N.push(p); return N.length - 1; };
  for (const path of pic.paths) {
    let pts;
    if (path.circle) { const [cx, cy, r, f] = path.circle, n = Math.max(6, Math.round((2 * Math.PI * r) / STEP / 2) * 2); const m = n + ((4 - (n % 4)) % 4 === 2 && f !== 90 ? 2 : 0); pts = Array.from({ length: m + 1 }, (_, i) => { const a = ((f + (360 * i) / m) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }); }
    else if (path.smooth) pts = even(catmull(path.pts, path.closed));
    else { const v = path.closed ? [...path.pts, path.pts[0]] : path.pts; pts = [v[0]]; for (let i = 1; i < v.length; i++) pts.push(...even([v[i - 1], v[i]]).slice(1)); }
    let prev = -1;
    pts.forEach((p, i) => { const end = i === 0 || i === pts.length - 1; const id = node(p, end ? 24 : 16); if (prev >= 0 && prev !== id) E.add([Math.min(prev, id), Math.max(prev, id)].join()); prev = id; });
  }
  let edges = [...E].map((e) => e.split(',').map(Number));
  let g = 0; N.forEach((q, i) => { if (Math.hypot(q[0] - pic.gate[0], q[1] - pic.gate[1]) < Math.hypot(N[g][0] - pic.gate[0], N[g][1] - pic.gate[1])) g = i; });
  const dep = N.map(() => Infinity); dep[g] = 0;
  for (const q = [g]; q.length;) { const c = q.shift(); for (const [a, b] of edges) { const o = a === c ? b : b === c ? a : -1; if (o >= 0 && dep[o] === Infinity) { dep[o] = dep[c] + 1; q.push(o); } } }
  const kind = N.map((_, i) => (i === g ? 'g' : dep[i] % 2 ? 's' : 'n'));
  const R = { g: 18, n: 14, s: 7 }, bad = [];
  N.forEach((p, i) => { if (dep[i] === Infinity) bad.push('loose'); N.forEach((q, j) => { if (j > i && Math.hypot(p[0] - q[0], p[1] - q[1]) < R[kind[i]] + R[kind[j]] + 5) bad.push(`close ${p.map(Math.round)}/${q.map(Math.round)}`); }); for (const [a, b] of edges) if (a !== i && b !== i && seg(p, N[a], N[b]) < R[kind[i]] + 3) bad.push(`under ${p.map(Math.round)}`); });
  edges.forEach(([a, b], x) => edges.slice(x + 1).forEach(([c, d]) => { if (new Set([a, b, c, d]).size === 4 && side(N[a], N[b], N[c]) * side(N[a], N[b], N[d]) < 0 && side(N[c], N[d], N[a]) * side(N[c], N[d], N[b]) < 0) bad.push(`cross ${N[a].map(Math.round)}`); }));
  const gl = edges.filter(([a, b]) => a === g || b === g).length;
  report.push(`${name}: ${kind.filter((k) => k === 'n').length} large, ${kind.filter((k) => k === 's').length} small, ways out of gate ${gl} ${bad.join('; ')}`);
  const ox = 45 + (idx % 4) * 420, oy = 60 + Math.floor((idx % 8) / 4) * 480, t = pic.tilt ? ` rotate(${pic.tilt} 160 180)` : '';
  let s = `<g transform="translate(${ox} ${oy})${t}">`;
  for (const [a, b] of edges) s += `<line x1="${N[a][0]}" y1="${N[a][1]}" x2="${N[b][0]}" y2="${N[b][1]}" stroke="#8a6a32" stroke-width="4"/>`;
  N.forEach((p, i) => { s += `<circle cx="${p[0]}" cy="${p[1]}" r="${R[kind[i]]}" fill="${{ g: '#D85A30', n: '#EF9F27', s: '#2b2f3a' }[kind[i]]}" stroke="#d8b46a" stroke-width="2.5"/>`; });
  s += `</g><text x="${ox + 160}" y="${oy + 395}" text-anchor="middle" fill="#eadfc8" font-family="sans-serif" font-size="20">${name}</text>`;
  (cells[Math.floor(idx / 8)] ??= []).push(s);
});
cells.forEach((c, i) => writeFileSync(`${D}/pics${i + 1}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1700 1000" width="1700" height="1000"><rect width="1700" height="1000" fill="#15171d"/>${c.join('')}</svg>`));
console.log(report.join('\n'));
