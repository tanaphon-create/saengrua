/* ภาพวาดกล้อง เลนส์ ไอคอน (SVG ทั้งหมด) */
const P = {
  flash:'<path d="M13 3 6 13.5h5L10 21l8-11h-5.5z"/>', noflash:'<path d="M13 3 6 13.5h5L10 21l8-11h-5.5zM4 4l16 16"/>',
  timer:'<circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9M9.5 3h5M12 3v3"/>', frame:'<path d="M7 3v14h14M3 7h14v14"/>',
  gear:'<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  flip:'<path d="M4 10a8 8 0 0 1 14-3l2 2M20 14a8 8 0 0 1-14 3l-2-2M20 4v5h-5M4 20v-5h5"/>',
  add:'<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M12 8.5v7M8.5 12h7"/>', dbl:'<circle cx="9" cy="12" r="5.5"/><circle cx="15" cy="12" r="5.5"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>', back:'<path d="M15 5l-7 7 7 7"/>', next:'<path d="M9 5l7 7-7 7"/>', check:'<path d="M5 12.5 10 17.5 19.5 7"/>',
  save:'<path d="M12 4v11M7.5 11 12 15.5 16.5 11M4 20h16"/>', share:'<path d="M12 15V4M8 7.5 12 3.5l4 4M6 11H5v9h14v-9h-1"/>', trash:'<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  edit:'<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>', pause:'<path d="M9 6v12M15 6v12"/>', play:'<path d="M8 5l11 7-11 7z"/>', zip:'<path d="M5 8h14v12H5zM4 4h16v4H4zM10 12h4"/>',
  reset:'<path d="M5 12a7 7 0 1 0 2.5-5.4L5 9M5 4v5h5"/>',  full:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>', unfull:'<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>',
  leak:'<rect x="3.500" y="5" width="17" height="14" rx="1.5"/><path d="M9 5c2.500 4-1.500 8 1 14M13 5c3 5-1 8 1.500 14"/>',
  polaroid:'<rect x="4.5" y="3" width="15" height="18" rx="1.5"/><path d="M7.500 6h9v9h-9z"/>',
  roll:'<path d="M4 6h9v13H4zM6.500 6V4h4v2M13 9h7v10h-7M16 12h1M16 16h1"/>',
};
export const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

/* ภาพวาดแบบเรียบ อิงทรงกล้องจริง ไม่มีโลโก้ */
const R = (x, y, w, h, f, r = 0, o = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${o}/>`;
const C = (x, y, r, f, o = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${o}/>`;
const lensG = (x, y, r, rim = '#111213', glass = '#2f4a68') => C(x, y, r, rim) + C(x, y, r * .8, '#1d1f21') + C(x, y, r * .58, glass) + C(x, y, r * .34, '#0a0c10') + C(x - r * .2, y - r * .22, r * .11, '#fff', 'opacity=".85"');
const win = (x, y, w, h) => R(x, y, w, h, '#14181b', 1.2) + R(x + 1.2, y + 1.2, w * .38, h - 2.4, '#8fa6b3', .8, 'opacity=".55"');
const fl = (x, y, w, h) => R(x, y, w, h, '#fbfbf8', 1.5) + R(x + 1.5, y + 1.5, w - 3, h - 3, '#dfe3e3', 1);
export function cameraArt(c) {
  const [t, b] = c.col, a = c.skin.acc, chrome = '#a9acac';
  const S = {
    range: () => R(20, 13, 13, 6, chrome, 1) + R(80, 14, 9, 5, chrome, 1) + R(92, 11, 12, 8, chrome, 1) + R(8, 18, 104, 56, t, 7) + R(8, 33, 104, 32, b) + win(17, 21, 12, 8) + win(50, 22, 14, 6) + win(85, 21, 18, 8) + lensG(60, 48, 20, '#c3c5c4') + C(41, 27, 2.6, '#e2231a'),
    slr: () => R(17, 15, 17, 8, chrome, 1.5) + R(82, 16, 10, 7, chrome, 1.5) + R(95, 18, 8, 5, chrome, 1) + `<path d="M40 24 46 8.500Q47 7 49 7h22q2 0 3 1.500L80 24z" fill="${t}"/>` + R(8, 21, 104, 54, t, 5) + R(8, 34, 104, 33, b) + R(8, 21, 104, 54, 'none', 5, 'stroke="#fff" stroke-opacity=".14"') + lensG(60, 49, 23),
    half: () => R(24, 12, 12, 5, chrome, 1) + R(82, 12, 11, 5, chrome, 1) + R(14, 16, 92, 58, t, 9) + R(14, 31, 92, 32, b) + win(54, 20, 8, 9) + lensG(60, 48, 19, '#d9d8d2', '#5a4a78') + `<circle cx="60" cy="48" r="16.500" fill="none" stroke="#9aa09c" stroke-width="2.500" stroke-dasharray="1.200 1.200"/>`,
    twin: () => `<path d="M38 12h44l-4-8H42z" fill="#0e0e0e"/>` + R(34, 11, 52, 68, t, 4) + R(40, 15, 40, 60, b, 3) + lensG(60, 30, 13, '#b9bab6', '#46406e') + lensG(60, 58, 14, '#b9bab6', '#6b4d25') + C(91, 44, 5.5, chrome) + C(29.5, 32, 4, chrome),
    box: () => `<path d="M42 16h36l4-9H46z" fill="#191a1b"/>` + R(34, 15, 52, 60, t, 3) + R(38, 19, 44, 52, b, 1.5) + lensG(60, 46, 23, '#d6d7d6', '#2d5a55') + `<circle cx="60" cy="46" r="20" fill="none" stroke="#777" stroke-width="1.500" stroke-dasharray="1 1.600"/>` + R(86, 38, 6, 12, chrome, 1.5),
    mless: () => `<path d="M44 20 48 10q.6-1.500 2-1.500h20q1.400 0 2 1.500l4 10z" fill="${t}"/>` + R(18, 14, 14, 6, a, 2) + R(84, 15.5, 20, 4, '#17191b', 1) + R(10, 18, 100, 58, t, 7) + R(10, 30, 25, 46, b, 6) + R(94, 30, 16, 46, b, 6) + R(10, 18, 100, 58, 'none', 7, 'stroke="#fff" stroke-opacity=".16"') + lensG(63, 48, 25, '#17181a', '#2f6f7d') + `<circle cx="63" cy="48" r="22.500" fill="none" stroke="#5c6063" stroke-width="1.600" stroke-dasharray="1 1.400"/>` + R(38, 66, 4, 4, a, .6),
    insta: () => `<path d="M22 36 31 9q.6-2 3-2h52q2.400 0 3 2l9 27z" fill="${t}"/>` + R(17, 34, 86, 44, b, 5) + fl(37, 13, 26, 11) + win(70, 13, 14, 11) + lensG(60, 44, 14) + R(25, 66, 70, 4, '#1b1c1d', 1) + ['#1fa2dc', '#3aae49', '#fdb913', '#f58220', '#e23a3e'].map((q, i) => R(89 + i * 1.9, 38, 1.9, 24, q)).join('') + C(28, 48, 4, a),
    instax: () => R(30, 5, 60, 76, t, 15) + R(30, 44, 60, 37, b, 13) + lensG(60, 48, 17, '#f4f8fa') + fl(38, 13, 17, 11) + win(68, 13, 11, 9) + C(40, 34, 3.5, a),
    toy: () => R(46, 9, 28, 12, t, 3) + R(12, 18, 96, 57, t, 10) + R(12, 33, 96, 30, b) + win(52, 12, 16, 6) + lensG(60, 49, 20, '#3a3c40', '#5a7382') + R(86, 14, 10, 5, a, 1.5),
    compact: () => R(23, 15, 11, 5, chrome, 1.5) + R(8, 19, 104, 55, t, 12) + R(74, 34, 38, 28, b) + fl(82, 23, 20, 8) + win(51, 22, 15, 8) + lensG(46, 50, 17, c.id === 'gr' ? '#111' : '#b9b09c') + C(96, 48, 2.4, a),
    dispo: () => R(20, 14, 13, 5, '#1c1c1c', 1.5) + R(9, 18, 102, 57, t, 4) + `<path d="M9 57 111 46v25a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill="${b}"/>` + fl(80, 23, 23, 13) + win(50, 22, 15, 9) + lensG(44, 50, 13) + `<text x="78" y="68" font-size="14" font-weight="700" fill="#fff" font-family="Anuphan">27</text>`,
    quad: () => R(84, 10, 12, 5, a, 1.5) + R(14, 14, 92, 62, t, 9) + R(38, 22, 44, 48, b, 6) + win(20, 19, 13, 8) + [[49, 35], [71, 35], [49, 57], [71, 57]].map(q => lensG(...q, 9.5)).join(''),
    pano: () => R(94, 20, 11, 5, chrome, 1.5) + R(3, 24, 114, 46, t, 6) + R(3, 37, 114, 25, b) + win(12, 27, 12, 7) + win(66, 27, 18, 7) + lensG(48, 49, 18, '#111213', '#26457a'),
    digi: () => R(80, 17, 14, 4, chrome, 1.5) + R(14, 20, 92, 54, t, 9) + R(14, 60, 92, 14, b, 7) + lensG(52, 47, 20, '#c2c5ca') + fl(80, 27, 18, 8) + win(62, 24, 9, 5) + C(89, 50, 2.4, a),
    cine: () => R(38, 56, 16, 25, '#111213', 4) + R(24, 17, 64, 44, t, 5) + R(24, 28, 64, 22, b) + R(14, 20, 13, 9, '#111213', 2) + R(88, 22, 13, 28, '#151617', 2) + R(101, 19, 7, 34, '#2c2e30', 2) + C(44, 39, 7, t) + C(44, 39, 2, chrome) + C(72, 39, 3, a),
    dv: () => R(38, 13, 36, 9, '#2a2d34', 3) + R(18, 22, 70, 44, t, 9) + R(26, 34, 42, 24, b, 3) + R(88, 27, 15, 31, '#1a1c21', 3) + R(101, 25, 6, 35, '#34373f', 2) + R(9, 25, 12, 11, '#1f2228', 3) + C(78, 45, 3.5, a),
  };
  return `<svg viewBox="0 0 120 86" aria-hidden="true">${S[c.art]()}</svg>`;
}
export const lensArt = (l) => `<svg viewBox="0 0 100 100" aria-hidden="true">${C(50, 50, 46, '#1a1b1c')}${C(50, 50, 36, '#2a2c2e')}${C(50, 50, 28, l.coat)}${C(50, 50, Math.max(8, 17 - l.zoom * 2.5), '#0a0b0e')}${C(40, 40, 5, '#fff', 'opacity=".85"')}</svg>`;
