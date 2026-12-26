/* เก็บรูปในเครื่อง (IndexedDB) + บันทึกออก + ZIP */
let dbp;
const db = () => dbp || (dbp = new Promise((ok, no) => {
  const r = indexedDB.open('saengrua', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); r.result.createObjectStore('raws'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); };
}));
const tx = async (names, mode, fn) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(names, mode); const q = fn(t); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error('db')); }); };
export const all = () => tx(['items'], 'readonly', t => t.objectStore('items').getAll()).then(a => a.sort((x, y) => y.t - x.t));
export const raws = id => tx(['raws'], 'readonly', t => t.objectStore('raws').get(id));
export const put = (item, rawBlobs) => tx(['items', 'raws'], 'readwrite', t => { t.objectStore('items').put(item); if (rawBlobs) t.objectStore('raws').put(rawBlobs, item.id); });
export const del = ids => tx(['items', 'raws'], 'readwrite', t => { for (const i of ids) { t.objectStore('items').delete(i); t.objectStore('raws').delete(i); } });

export const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const p = n => String(n).padStart(2, '0');
export const nameOf = (it, i = 0) => { const d = new Date(it.t), ext = it.type === 'photo' ? 'jpg' : /mp4/.test(it.mime) ? 'mp4' : 'webm'; return `saengrua_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}_${p(i + 1)}.${ext}`; };
const file = (it, i) => new File([it.blob], nameOf(it, i), { type: it.mime.split(';')[0] });
export const canShare = items => { try { return !!navigator.canShare && navigator.canShare({ files: items.slice(0, 1).map(file) }); } catch { return false; } };
export async function share(items) {
  try { await navigator.share({ files: items.map(file) }); return 'ok'; }
  catch (e) { return e.name === 'AbortError' ? 'cancel' : e.name === 'NotAllowedError' ? 'again' : 'fail'; }
}
export function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
/* iPhone: เปิดหน้าต่างแชร์ของระบบเพื่อ "บันทึกลงรูปภาพ" ; เครื่องอื่น: ดาวน์โหลดไฟล์ตรง ๆ */
export async function save(items) {
  if (isIOS && canShare(items)) return share(items);
  for (let i = 0; i < items.length; i++) { download(items[i].blob, nameOf(items[i], i)); if (items.length > 1) await new Promise(r => setTimeout(r, 350)); }
  return 'ok';
}
const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
export async function zip(items) {
  const parts = [], cen = []; let off = 0;
  for (let i = 0; i < items.length; i++) {
    const b = new Uint8Array(await items[i].blob.arrayBuffer()), nm = new TextEncoder().encode(nameOf(items[i], i)), d = new Date(items[i].t);
    let c = ~0; for (let j = 0; j < b.length; j++) c = T[(c ^ b[j]) & 255] ^ (c >>> 8); c = ~c >>> 0;
    const tm = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, dt = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    const h = (cd) => { const v = new DataView(new ArrayBuffer(cd ? 46 : 30)); let q = 0; const u4 = x => { v.setUint32(q, x, true); q += 4; }, u2 = x => { v.setUint16(q, x, true); q += 2; };
      u4(cd ? 0x02014b50 : 0x04034b50); if (cd) u2(20); u2(20); u2(0x800); u2(0); u2(tm); u2(dt); u4(c); u4(b.length); u4(b.length); u2(nm.length); u2(0); if (cd) { u2(0); u2(0); u2(0); u4(0); u4(off); } return v; };
    cen.push(h(1), nm); const l = h(0); parts.push(l, nm, items[i].blob); off += 30 + nm.length + b.length;
  }
  const cs = cen.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, items.length, true); e.setUint16(10, items.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, e], { type: 'application/zip' });
}
