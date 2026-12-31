import { FILMS, FILM_CATS, LENSES, FILTERS, CAMERAS, FRAMES, LEAKS, by } from './data.js';
import { Engine, SHUTTERS, evOf, crop, look, overlay, assemble, framed, leakMap, burn, FILMIC } from './engine.js';
import { icon, cameraArt, lensArt } from './art.js';
import * as store from './store.js';

const $ = id => document.getElementById(id), wait = ms => new Promise(r => setTimeout(r, ms)), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const root = document.documentElement;

/* ---------- ค่าที่ตั้งไว้ ---------- */
const TWEAK = { ev:0, con:0, sat:0, fade:0, str:100, grain:100, leak:0, vig:0, hal:100, dust:0 };
const MANUAL = { iso:200, sh:1/60, f:5.6, wb:5500, tint:0 };
const kitOf = (c, keep = 'film') => { const on = c.kit.frame !== 'none'; return { cam:c.id, orient:'auto', ...c.kit, frame: on ? c.kit.frame : keep, fon:on }; };
/* FILMIC = กรอบที่เป็นเนื้อฟิล์ม แสงรั่วจึงลามถึงขอบ */
const frameOf = s => s.fon === false ? 'none' : s.frame; /* fon = สวิตช์กรอบ, frame = แบบที่เลือกไว้ */
const DEF = { ...kitOf(CAMERAS[0]), ...TWEAK, ...MANUAL, leak:0, lk:'auto', dust:0, man:false, zoom:1, pan:[0,0], focus:[.5,.5], mirror:false, double:false, cap:'' };
const PREF = { facing:'environment', timer:0, grid:false, sound:true, mic:true, selfie:true, hi:false, hd:false, keepRaw:true, device:'', no:0, mode:'photo' };
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem('saengrua.' + k) || '{}') }; } catch { return { ...d }; } };
let live = load('set', DEF), pref = load('pref', PREF), S = live; if (live.frame === 'none') Object.assign(live, { frame:'instant', fon:false }); if (live.ratio === 'screen') live.ratio = live.rr || '3:2'; if (!pref.v6) { pref.v6 = 1; if (live.fon === false) live.frame = 'film'; } live.zoom = 1; live.pan = [0,0]; live.focus = [.5,.5];
let saveT; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('saengrua.set', JSON.stringify(live)); localStorage.setItem('saengrua.pref', JSON.stringify(pref)); } catch {} }, 250); };

const vid = $('vid'), view = $('view'), glass = $('glass'), finder = $('finder');
let eng, lab, stream, track, caps = {}, hwZoom = 0, camErr = '', opened = false, busy = false, seed = Math.random(), pending = [], room = null, rec = null, panel = '', sheet = '', flashOn = false, param = { m:'iso', look:'ev' }, freeze = false;
try { eng = new Engine(view); lab = new Engine(document.createElement('canvas')); } catch (e) { console.error(e); camErr = 'gl'; }
const cam = () => by(CAMERAS, S.cam), video = () => !room && pref.mode === 'video';

/* ---------- เสียง ---------- */
let ac; const audio = () => { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state !== 'running') ac.resume().catch(() => {}); return ac; };
function noise(t, d, fr, g, q = 1) { const n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * d, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 3; n.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q; const v = ac.createGain(); v.gain.value = g; n.connect(f).connect(v).connect(ac.destination); n.start(t); }
function click(kind) { if (!pref.sound) return; try { audio(); const t = ac.currentTime; if (kind === 'shut') { noise(t, .05, 2600, .8); noise(t + .055, .07, 1300, .7); for (let i = 0; i < 7; i++) noise(t + .28 + i * .045, .022, 3300 + i * 90, .16, 4); } else if (kind === 'tick') noise(t, .03, 2300, .35, 3); else noise(t, .04, 1700, .4, 2); } catch {} }
const buzz = n => { try { navigator.vibrate && navigator.vibrate(n); } catch {} };

/* ---------- ข้อความ ---------- */
let toT; function toast(m, ms = 2200) { $('toast').textContent = m; $('toast').hidden = false; clearTimeout(toT); toT = setTimeout(() => $('toast').hidden = true, ms); }
function ask(title, body, yes, danger) { return new Promise(r => { const d = $('ask'); d.innerHTML = `<b>${title}</b><p>${body}</p><div><button class="ghost" value="0">ยกเลิก</button><button class="${danger ? 'ghost warn' : 'big'}" value="1">${yes}</button></div>`; let v = false; d.querySelectorAll('button').forEach(b => b.onclick = () => { v = b.value === '1'; d.close(); }); d.onclose = () => r(v); d.showModal(); }); }

/* ---------- กล้องจริงของเครื่อง ---------- */
async function startCam() {
  stopCam(); camErr = eng ? '' : 'gl'; if (!eng) return showMsg();
  if (!navigator.mediaDevices?.getUserMedia) { camErr = 'none'; return showMsg(); }
  const v = { frameRate:{ ideal:30 }, width:{ ideal: pref.hi ? 3840 : 1920 }, height:{ ideal: pref.hi ? 2160 : 1440 } };
  if (pref.device) v.deviceId = { exact: pref.device }; else v.facingMode = { ideal: pref.facing };
  try { stream = await navigator.mediaDevices.getUserMedia({ video: v, audio:false }); }
  catch (e) { if (pref.device) { pref.device = ''; persist(); return startCam(); } camErr = e.name === 'NotAllowedError' ? 'deny' : e.name === 'NotFoundError' ? 'none' : 'busy'; return showMsg(); }
  track = stream.getVideoTracks()[0]; vid.srcObject = stream; vid.play().catch(() => {});
  try { caps = track.getCapabilities?.() || {}; } catch { caps = {}; }
  const st = track.getSettings?.() || {}; if (st.facingMode) pref.facing = st.facingMode === 'user' ? 'user' : 'environment';
  live.mirror = pref.facing === 'user' && pref.selfie; hwZoom = caps.zoom && caps.zoom.max > caps.zoom.min ? (st.zoom || 1) : 0; live.zoom = 1; live.hwf = null;
  track.onended = () => { if (!document.hidden && opened) startCam(); };
  showMsg(); drawAll();
}
function stopCam() { if (track) track.onended = null; stream?.getTracks().forEach(t => t.stop()); stream = track = null; caps = {}; hwZoom = 0; }
const hw = c => track?.applyConstraints({ advanced:[c] }).catch(() => {});
function showMsg() {
  const m = $('msg'), T = { deny:['ยังไม่ได้อนุญาตให้ใช้กล้อง','กดรูปแม่กุญแจหรือ "AA" ข้างที่อยู่เว็บ แล้วเปิดสิทธิ์กล้อง จากนั้นกดลองใหม่'], none:['ไม่พบกล้องในเครื่องนี้','ยังนำรูปหรือวิดีโอในเครื่องมาล้างฟิล์มได้'], busy:['เปิดกล้องไม่ได้','แอปอื่นอาจใช้กล้องอยู่ ปิดแอปนั้นแล้วลองใหม่'], gl:['เครื่องนี้แสดงผลฟิล์มไม่ได้','ลองอัปเดตเบราว์เซอร์ หรือเปิดด้วย Safari / Chrome รุ่นใหม่'] };
  m.hidden = !camErr || !!room; if (m.hidden) return;
  m.innerHTML = `<b>${T[camErr][0]}</b><p>${T[camErr][1]}</p>${camErr === 'gl' ? '' : '<button class="big" id="retry">ลองใหม่</button><button class="ghost" id="mimp">เลือกรูปจากเครื่อง</button>'}`;
  if ($('retry')) { $('retry').onclick = startCam; $('mimp').onclick = () => $('pick').click(); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (rec) stopRec(); } else if (opened && !room && (!track || track.readyState === 'ended' || track.muted)) startCam(); else if (opened) vid.play().catch(() => {}); });

/* ---------- วาดภาพสดในช่องมอง ---------- */
const sd = () => room ? (seed + room.i * .37) % 1 : seed; /* ในห้องมืด แต่ละรูปได้ลายของตัวเอง ตรงกับตอนล้าง */
const source = () => { if (room) { const it = room.items[room.i], e = it.vid || it.pv; return e && { el:e, w: e.videoWidth || e.width, h: e.videoHeight || e.height }; } return vid.videoWidth && vid.readyState >= 2 ? { el:vid, w:vid.videoWidth, h:vid.videoHeight } : null; };
let last = 0, slow = 0, cap = 1280, boxKey = '', t0 = performance.now(), lastRoom = '';
/* เต็มจอ: ภาพเต็มหน้าจอและถ่ายได้ตามที่เห็น; ถ้าใส่กรอบหรือกล้องหลายช็อต จะคงสัดส่วนเดิม */
let wide = false;
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
function fillScreen() { if (wide && !rec && S.ratio === 'screen') { S.sr = innerWidth / innerHeight; boxKey = ''; } }
function setWide(on) {
  if (on === wide) return; if (rec) return toast('หยุดอัดก่อน จึงเปลี่ยนเต็มจอได้');
  wide = on; $('cam').classList.toggle('wide', on); if (sheet) closeSheet();
  if (on) { if (liveFrame() === 'none' && !cam().multi) { live.rr = live.ratio; live.ratio = 'screen'; fillScreen(); } const d = document.documentElement, f = d.requestFullscreen || d.webkitRequestFullscreen; try { Promise.resolve(f?.call(d, { navigationUI:'hide' })).catch(() => {}); } catch {} }
  else { if (live.ratio === 'screen') live.ratio = live.rr || '3:2'; if (fsEl()) try { Promise.resolve((document.exitFullscreen || document.webkitExitFullscreen).call(document)).catch(() => {}); } catch {} }
  fullBtn(); persist(); boxKey = '';
}
function fullBtn() { const b = $('b-full'), t = wide ? 'ออกจากเต็มจอ' : 'เต็มจอ'; b.innerHTML = `<span>${icon(wide ? 'unfull' : 'full')}</span>`; b.setAttribute('aria-label', t); b.title = t; b.hidden = !!room; b.onclick = () => setWide(!wide); }
for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { if (!fsEl() && wide && !rec) setWide(false); });
let hole = null; /* ตำแหน่งภาพในกรอบฟิล์ม 0–1 ให้แสงรั่วต่อเนื่องจากภาพไปถึงขอบ */
const liveFrame = () => video() ? 'none' : frameOf(S);
function fit(a) {
  const pad = wide ? 0 : 6, W = finder.clientWidth - pad, HH = finder.clientHeight - pad, fk = liveFrame(), no = room ? pref.no + 1 + room.i : pref.no + 1, spill = S.leak > 0 && FILMIC.includes(fk), k = [spill && [sd(), S.leak, S.lk], a.toFixed(4), W, HH, fk, S.film, S.cap, no].join('|'); if (k === boxKey) return; boxKey = k;
  const v = $('frcv'), on = fk !== 'none'; let r = a, f; v.hidden = !on; $('rig').classList.toggle('framed', on);
  if (on) { const lg = Math.min(1100, Math.max(W, HH) * Math.min(2, devicePixelRatio || 1)); f = framed({ width: a >= 1 ? lg : lg * a, height: a >= 1 ? lg / a : lg, live:true }, fk, by(FILMS, S.film), no, S.cap); r = f.width / f.height; const [x, y, q, z] = f.hole; hole = spill ? [x / f.width, y / f.height, q / f.width, z / f.height] : null; if (spill) burn(f, leakMap(sd(), S.lk, a < 1, by(FILMS, S.film).bw, S.leak), f.hole); } else hole = null;
  let w = W, h = W / r; if (h > HH) { h = HH; w = HH * r; } const g = $('rig').style; g.width = Math.floor(w) + 'px'; g.height = Math.floor(h) + 'px';
  if (on) { v.width = f.width; v.height = f.height; v.getContext('2d').drawImage(f, 0, 0); const [x, y, q, z] = f.hole; glass.style.inset = `${y / f.height * 100}% ${(1 - (x + q) / f.width) * 100}% ${(1 - (y + z) / f.height) * 100}% ${x / f.width * 100}%`; } else glass.style.inset = '0';
  marks(); }
function sizeFor(a) {
  let lg; if (rec) return [rec.W, rec.H];
  lg = Math.min(cap, Math.max(glass.clientWidth, glass.clientHeight) * Math.min(3, devicePixelRatio || 1)); if (lg < 64) lg = 64;
  return a >= 1 ? [Math.round(lg), Math.round(lg / a)] : [Math.round(lg * a), Math.round(lg)];
}
function tick(now) {
  requestAnimationFrame(tick); if (!eng || freeze || document.hidden) return;
  const s = source(); if (!s || !s.w) { if (!room) fit(crop(S, 3, 4).a); return; }
  const dt = now - last, fps = cam().fps; if (fps && dt < 1000 / fps - 4) return;
  const a = crop(S, s.w, s.h).a; fit(a);
  if (room && !room.items[room.i].vid && !cam().cine && !cam().vhs) { const k = JSON.stringify(S) + room.i + seed + boxKey; if (k === lastRoom) return; lastRoom = k; }
  last = now; if (!rec && dt < 400) { slow = slow * .95 + dt * .05; if (slow > 45 && cap > 640 && !fps) { cap = Math.round(cap * .8); slow = 20; } }
  const [W, H] = sizeFor(a), k = look(S, s.w, s.h, { t:(now - t0) / 1000, seed:sd(), flash:flashOn, hole, move: room ? !!room.items[room.i].vid : video() });
  try { eng.render(s.el, k, W, H, { overlay: overlay('live', S, W, H, room ? room.items[room.i].t : Date.now(), !!rec), acc: S.man && S.sh > 1/30 ? clamp(dt / 1000 / S.sh, .02, 1) : 1 }); } catch (e) { console.error(e); }
  if (rec) lcd();
}
function marks() {
  const w = glass.clientWidth, h = glass.clientHeight, m = Math.min(w, h), v = room ? 'plain' : cam().vf; let g = '';
  if (pref.grid || v === 'grid') g += `<path d="M${w/3} 0V${h}M${w*2/3} 0V${h}M0 ${h/3}H${w}M0 ${h*2/3}H${w}" stroke="#fff" stroke-opacity=".38"/>`;
  if (v === 'range') { const b = m * .05, l = m * .1; g += `<path d="M${b} ${b+l}V${b}H${b+l}M${w-b-l} ${b}H${w-b}V${b+l}M${w-b} ${h-b-l}V${h-b}H${w-b-l}M${b+l} ${h-b}H${b}V${h-b-l}" stroke="#ffe9a8" stroke-opacity=".8" stroke-width="2"/>`; }
  if (v === 'slr') g += `<circle cx="${w/2}" cy="${h/2}" r="${m*.085}" stroke="#fff" stroke-opacity=".5"/><circle cx="${w/2}" cy="${h/2}" r="${m*.14}" stroke="#fff" stroke-opacity=".3"/><path d="M${w/2-m*.085} ${h/2}h${m*.17}" stroke="#fff" stroke-opacity=".5"/>`;
  $('vfmarks').innerHTML = `<svg viewBox="0 0 ${w} ${h}" fill="none">${g}</svg>`;
}

/* ---------- กดชัตเตอร์ ---------- */
const mkc = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const frameReady = () => new Promise(r => { let d = 0; const f = () => d++ || r(); vid.requestVideoFrameCallback ? vid.requestVideoFrameCallback(f) : requestAnimationFrame(f); setTimeout(f, 120); });
async function grab() {
  const w = vid.videoWidth, h = vid.videoHeight, c = mkc(w, h), x = c.getContext('2d'); if (!w) throw new Error('noframe');
  if (!(S.man && S.sh >= 1/8)) { x.drawImage(vid, 0, 0); return c; }
  const b = mkc(w, h), y = b.getContext('2d'), end = performance.now() + S.sh * 1000; let j = 0; /* เปิดชัตเตอร์ค้างจริง: เฉลี่ยทุกเฟรมเป็นชุดละ 8 */
  do { for (let i = 0; i < 8; i++) { y.globalAlpha = 1 / (i + 1); y.drawImage(vid, 0, 0, w, h); if (performance.now() >= end && j) break; await frameReady(); } x.globalAlpha = 1 / (++j); x.drawImage(b, 0, 0); } while (performance.now() < end);
  return c;
}
const blobOf = (c, q = .93) => new Promise((r, n) => c.toBlob(b => b ? r(b) : n(new Error('blob')), 'image/jpeg', q));
const dim = im => [im.naturalWidth || im.width, im.naturalHeight || im.height];
function thumb(im) { const [w, h] = dim(im), k = 300 / Math.min(w, h), c = mkc(300, 300); c.getContext('2d').drawImage(im, (300 - w * k) / 2, (300 - h * k) / 2, w * k, h * k); return c.toDataURL('image/jpeg', .75); }
function print(raws, s, o) {
  const cells = raws.map((r, i) => {
    const [w, h] = dim(r), cr = crop(s, w, h), lg = clamp(Math.max(cr.w, cr.h), 1600, raws.length > 1 ? 1600 : 3200), W = Math.round(cr.a >= 1 ? lg : lg * cr.a), H = Math.round(cr.a >= 1 ? lg / cr.a : lg);
    lab.render(r, look({ ...s, leak:0 }, w, h, { t:o.no % 97 + i * .37 + .1, seed:(o.seed + i * .31) % 1, flash:o.flash }), W, H, { overlay: overlay('lab', s, W, H, o.t, false) });
    const c = mkc(W, H); c.getContext('2d').drawImage(lab.cv, 0, 0); return c; });
  const f = by(FILMS, s.film), k = frameOf(s), im = assemble(cells), add = c => s.leak > 0 ? burn(c, leakMap(o.seed, s.lk, im.width < im.height, f.bw, s.leak)) : c;
  return FILMIC.includes(k) ? add(framed(im, k, f, o.no, s.cap)) : framed(add(im), k, f, o.no, s.cap);
}
let queue = Promise.resolve(), waiting = 0;
function develop(raws, s, o) {
  waiting++; s = structuredClone(s);
  const job = queue.then(async () => {
    await wait(30); if (s.cap) await Promise.race([document.fonts.load('40px Sriracha', s.cap), wait(2500)]).catch(() => {}); const im = print(raws, s, o), blob = await blobOf(im);
    const it = { id: o.t + '-' + Math.random().toString(36).slice(2, 7), t:o.t, type:'photo', mime:'image/jpeg', blob, thumb:thumb(im), w:im.width, h:im.height, set:s, no:o.no, seed:o.seed, flash:!!o.flash };
    const rb = pref.keepRaw ? await Promise.all(raws.map(r => blobOf(r, .9))) : null;
    try { await store.put(it, rb); } catch (e) { console.error(e); it.unsaved = true; toast('พื้นที่ในเครื่องเต็ม รูปนี้จะบันทึกออกไปแทน', 4000); store.download(it.blob, store.nameOf(it)); }
    latest(it); return it;
  });
  queue = job.catch(e => { console.error(e); toast('ล้างรูปนี้ไม่สำเร็จ ลองถ่ายใหม่อีกครั้ง'); }).finally(() => { waiting--; }); return job;
}
function latest(it) { const b = $('b-gal'); if (!b) return; b.style.backgroundImage = it ? `url(${it.thumb})` : ''; b.innerHTML = it ? '' : icon('roll'); if (it) { b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); } }
let cdStop = null;
async function shoot() {
  audio(); if (room) return developRoom(); if (cdStop) return cdStop();
  if (video()) return rec ? stopRec() : startRec();
  if (busy || !source() || camErr) return; busy = true;
  try {
    if (pref.timer && !(await countdown(pref.timer))) return;
    const c = cam(), fl = S.flash; let torch = false;
    if (fl) { if (caps.torch) { torch = true; await hw({ torch:true }); await wait(420); } else if (pref.facing === 'user') { $('fill').hidden = false; await wait(380); } flashOn = true; }
    const n = c.auto ? c.multi : 1; if (c.auto) pending = [];
    for (let i = 0; i < n; i++) {
      if (S.man && S.sh >= 1/4) toast('ถือให้นิ่ง…', S.sh * 1000); click('shut'); buzz(18);
      pending.push(await grab()); const b = $('blades'); b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); if (i < n - 1) await wait(260);
    }
    flashOn = false; $('fill').hidden = true; if (torch) hw({ torch:false });
    const need = c.multi || (S.double ? 2 : 1);
    if (pending.length >= need) {
      let raws = pending; pending = [];
      if (!c.multi && S.double) { const [a, b] = raws, x = a.getContext('2d'); x.globalAlpha = 1; x.globalCompositeOperation = 'screen'; x.drawImage(b, 0, 0, a.width, a.height); x.globalCompositeOperation = 'multiply'; x.fillStyle = '#d2d2d2'; x.fillRect(0, 0, a.width, a.height); raws = [a]; }
      pref.no++; persist(); develop(raws, S, { t:Date.now(), no:pref.no, seed, flash:fl }).catch(() => {}); seed = Math.random();
    } else toast(c.multi ? 'เก็บภาพแรกแล้ว กดอีกครั้งเพื่อถ่ายภาพคู่' : 'เก็บภาพแรกแล้ว กดอีกครั้งเพื่อซ้อนภาพ');
  } catch (e) { console.error(e); toast('ถ่ายไม่สำเร็จ ลองอีกครั้ง'); }
  finally { busy = false; flashOn = false; $('fill').hidden = true; lcd(); }
}
function countdown(n) { return new Promise(r => { const el = $('cd'); let id; const end = v => { clearTimeout(id); el.hidden = true; cdStop = null; r(v); }; cdStop = () => end(false); const f = () => { if (!n) return end(true); el.hidden = false; el.textContent = n; click('tick'); n--; id = setTimeout(f, 1000); }; f(); }); }

/* ---------- วิดีโอ ---------- */
const MIMES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2','video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
function recorder(audioTracks) {
  const s = source(), a = crop(S, s.w, s.h).a, lg = pref.hd ? 1920 : 1280, ev = n => Math.round(n / 2) * 2;
  const W = ev(a >= 1 ? lg : lg * a), H = ev(a >= 1 ? lg / a : lg); view.width = W; view.height = H;
  const st = view.captureStream(30); audioTracks.forEach(t => st.addTrack(t)); const mime = MIMES.find(m => MediaRecorder.isTypeSupported(m)) || '';
  const mr = new MediaRecorder(st, { ...(mime && { mimeType:mime }), videoBitsPerSecond: pref.hd ? 14e6 : 8e6, audioBitsPerSecond:128e3 }), ch = []; mr.ondataavailable = e => e.data.size && ch.push(e.data);
  const o = { mr, W, H, t:Date.now(), ms:0, since:performance.now(), th:'' };
  o.done = new Promise(r => mr.onstop = () => { st.getVideoTracks().forEach(t => t.stop()); r(new Blob(ch, { type: (mr.mimeType || mime || 'video/webm') })); });
  o.elapsed = () => o.ms + (o.since ? performance.now() - o.since : 0); return o;
}
async function keepVideo(o) {
  const blob = await o.done; if (!blob.size) throw new Error('empty'); pref.no++; persist();
  const it = { id:o.t + '-' + Math.random().toString(36).slice(2, 7), t:o.t, type:'video', mime:blob.type, blob, thumb:o.th, w:o.W, h:o.H, dur:o.elapsed() / 1000, set:structuredClone(S), no:pref.no };
  try { await store.put(it); } catch { it.unsaved = true; toast('พื้นที่ในเครื่องเต็ม จะบันทึกวิดีโอออกไปแทน', 4000); store.download(blob, store.nameOf(it)); } latest(it); return it;
}
async function startRec() {
  if (busy || camErr || !source()) return; if (!window.MediaRecorder || !view.captureStream) return toast('เบราว์เซอร์นี้อัดวิดีโอไม่ได้ ลอง Safari หรือ Chrome รุ่นใหม่', 3500);
  busy = true; let mic = null;
  try {
    if (pref.timer && !(await countdown(pref.timer))) return;
    if (pref.mic) try { mic = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false } }); } catch { toast('ไม่ได้อนุญาตไมโครโฟน จะอัดแบบไม่มีเสียง', 3000); }
    vid.play().catch(() => {}); if (S.flash && caps.torch) hw({ torch:true });
    rec = recorder(mic ? mic.getAudioTracks() : []); rec.mic = mic; click('on'); buzz(20); rec.mr.start(1000); setTimeout(() => { if (rec && !rec.th) rec.th = thumb(view); }, 300);
    drawFire(); $('cam').classList.add('rec'); $('modes').querySelector('#seg-r').inert = true;
  } catch (e) { console.error(e); rec = null; mic?.getTracks().forEach(t => t.stop()); toast('เริ่มอัดไม่ได้ ลองอีกครั้ง'); }
  finally { busy = false; }
}
function pauseRec() { const o = rec; if (!o) return; if (o.mr.state === 'recording') { o.mr.pause(); o.ms += performance.now() - o.since; o.since = 0; } else { o.mr.resume(); o.since = performance.now(); } drawFire(); lcd(); }
async function stopRec() {
  const o = rec; if (!o || o.stopping) return; o.stopping = true; o.ms = o.elapsed(); o.since = 0; if (!o.th) o.th = thumb(view);
  if (o.mr.state !== 'inactive') o.mr.stop(); rec = null; $('cam').classList.remove('rec'); $('seg-r').inert = false; seed = Math.random(); if (caps.torch) hw({ torch:false }); click('on'); drawFire(); lcd();
  try { await keepVideo(o); } catch (e) { console.error(e); toast('บันทึกวิดีโอไม่สำเร็จ ลองอัดใหม่'); } o.mic?.getTracks().forEach(t => t.stop());
}

/* ---------- ห้องมืด: นำรูป/วิดีโอเข้ามาล้าง หรือล้างใหม่ ---------- */
async function decode(b, max) { const u = URL.createObjectURL(b); try { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = mkc(Math.round(i.naturalWidth * k), Math.round(i.naturalHeight * k)), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(u); } }
async function openVideo(f) {
  const v = document.createElement('video'); v.playsInline = true; v.muted = true; v.loop = true; v.preload = 'auto'; v.src = URL.createObjectURL(f); v.style.cssText = 'position:fixed;width:2px;height:2px;opacity:.01;left:0;top:0;pointer-events:none'; document.body.append(v);
  await new Promise((r, n) => { v.onloadeddata = r; v.onerror = () => n(new Error('video')); setTimeout(() => n(new Error('timeout')), 15000); v.load(); }); v.play().catch(() => {}); return v;
}
async function importFiles(files) {
  if (!files.length || !eng) return; toast(`กำลังเปิด ${files.length} ไฟล์…`, 20000); const items = []; let bad = 0;
  for (const f of files) try {
    const isV = f.type.startsWith('video') || /\.(mov|mp4|webm|m4v)$/i.test(f.name);
    if (isV) { const v = await openVideo(f), c = mkc(v.videoWidth, v.videoHeight); c.getContext('2d').drawImage(v, 0, 0); v.pause(); items.push({ vid:v, th:thumb(c), t:Date.now() }); }
    else { const pv = await decode(f, 1400); items.push({ file:f, pv, th:thumb(pv), t:Date.now() }); }
  } catch (e) { console.error(e); bad++; }
  $('toast').hidden = true; if (bad) toast(`เปิดไม่ได้ ${bad} ไฟล์ (อาจเป็นชนิดที่เบราว์เซอร์นี้ไม่รองรับ)`, 3500);
  if (items.length) enterRoom(items, { ...structuredClone(live), man:false, ratio:'full', orient:'auto', date:'off', mirror:false });
}
function enterRoom(items, set) { closeAll(); if (rec) stopRec(); setWide(false); if (rec) stopRec(); room = { items, i:0 }; S = Object.assign(structuredClone(set), { double:false }); if (!set.redo) { S.zoom = 1; S.pan = [0,0]; S.focus = [.5,.5]; } delete S.redo; freeze = false; lastRoom = ''; pending = []; panel = panel === 'm' ? '' : panel; items[0].vid?.play().catch(() => {}); showMsg(); drawAll(); }
function leaveRoom() { room?.items.forEach(i => { if (i.vid) { i.vid.pause(); URL.revokeObjectURL(i.vid.src); i.vid.remove(); } }); room = null; S = live; drawAll(); showMsg(); if (!track) startCam(); }
function pickRoom(i) { room.items[room.i].vid?.pause(); room.i = i; room.items[i].vid?.play().catch(() => {}); lastRoom = ''; drawStrip(); lcd(); }
async function redo(it) {
  const rb = await store.raws(it.id); if (!rb) return toast('รูปนี้ไม่ได้เก็บต้นฉบับไว้ จึงล้างใหม่ไม่ได้'); const pv = await decode(rb[0], 1400);
  seed = it.seed; enterRoom([{ raws:rb, pv, th:it.thumb, t:it.t, flash:it.flash }], { ...DEF, fon: it.set.frame !== 'none', ...it.set, frame: it.set.frame === 'none' ? 'film' : it.set.frame, redo:1 });
}
async function filmVideo(it, i, n) {
  const v = it.vid; v.loop = false; v.pause(); v.currentTime = 0; await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); });
  let tr = [], dest; try { audio(); it.node = it.node || ac.createMediaElementSource(v); dest = ac.createMediaStreamDestination(); it.node.disconnect(); it.node.connect(dest); v.muted = false; tr = dest.stream.getAudioTracks(); } catch (e) { console.warn(e); }
  it.t = Date.now(); rec = recorder(tr); rec.job = true; $('cam').classList.add('rec'); drawFire(); const o = rec;
  const pr = setInterval(() => toast(`กำลังล้างวิดีโอ ${n > 1 ? `${i + 1}/${n} ` : ''}${Math.round(v.currentTime / (v.duration || 1) * 100)}% เปิดหน้านี้ค้างไว้`, 3000), 400);
  try { o.mr.start(1000); await v.play(); setTimeout(() => o.th = o.th || thumb(view), 300);
    await new Promise(r => { v.onended = r; o.cancel = r; v.onpause = () => { if (!v.ended && !o.cancelled) v.play().catch(r); }; }); }
  finally { clearInterval(pr); v.onpause = null; o.ms = o.elapsed(); o.since = 0; o.th = o.th || thumb(view); if (o.mr.state !== 'inactive') o.mr.stop(); rec = null; $('cam').classList.remove('rec'); v.muted = true; v.loop = true; }
  return o.cancelled ? null : keepVideo(o);
}
async function developRoom() {
  if (rec?.job) { rec.cancelled = true; rec.cancel?.(); return; } if (busy) return; busy = true; const out = [], items = room.items; let stop = false, bad = 0; $('shut').disabled = !items.some(i => i.vid);
  try {
    for (let i = 0; i < items.length && !stop; i++) { const it = items[i];
      try {
        if (it.vid) { if (!window.MediaRecorder || !view.captureStream) { toast('เบราว์เซอร์นี้บันทึกวิดีโอไม่ได้'); bad++; continue; } pickRoom(i); await wait(120); const r = await filmVideo(it, i, items.length); if (r) out.push(r); else stop = true; }
        else { toast(`กำลังล้าง ${i + 1}/${items.length}`, 20000); const raws = it.raws ? await Promise.all(it.raws.map(b => decode(b, 4096))) : [await decode(it.file, 3200)]; pref.no++; out.push(await develop(raws, S, { t:Date.now(), no:pref.no, seed:(seed + i * .37) % 1, flash:it.flash })); }
      } catch (e) { console.error(e); bad++; } }
  } finally { busy = false; persist(); $('toast').hidden = true; }
  if (!out.length) { drawFire(); if (bad) toast('ล้างไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }
  click('shut'); leaveRoom(); seed = Math.random(); await openGal(out.map(x => x.id)); toast(`ล้างเสร็จ ${out.length} ชิ้น กดบันทึกลงเครื่องได้เลย${bad ? ` (ไม่สำเร็จ ${bad})` : ''}`, 3500);
}

/* ---------- วงแหวนปรับค่า ---------- */
const rng = (a, b, s) => Array.from({ length: Math.round((b - a) / s) + 1 }, (_, i) => +(a + i * s).toFixed(3)), sg = v => (v > 0 ? '+' : '') + v, pc = v => v + '%';
const shTxt = v => v >= 1 ? v + ' วิ' : '1/' + Math.round(1 / v);
const PAR = {
  iso:{ n:'ISO', v:[25,50,100,200,400,800,1600,3200,6400], f:String }, sh:{ n:'ชัตเตอร์', v:SHUTTERS, f:shTxt }, f:{ n:'รูรับแสง', v:[1.4,2,2.8,4,5.6,8,11,16,22], f:v => 'f/' + v },
  wb:{ n:'อุณหภูมิสี', v:rng(2500, 9500, 100), f:v => v + 'K' }, tint:{ n:'เขียว–ม่วง', v:rng(-100, 100, 5), f:sg }, hwf:{ n:'โฟกัสมือ', v:rng(-1, 50, 1), f:v => v < 0 ? 'ออโต้' : v === 50 ? 'ไกลสุด' : pc(v * 2) },
  ev:{ n:'ความสว่าง', v:rng(-3, 3, .25), f:sg }, con:{ n:'คอนทราสต์', v:rng(-100, 100, 5), f:sg }, sat:{ n:'ความสด', v:rng(-100, 100, 5), f:sg }, fade:{ n:'ซีด', v:rng(0, 100, 5), f:pc }, str:{ n:'ความเข้มฟิล์ม', v:rng(0, 100, 5), f:pc },
  grain:{ n:'เกรน', v:rng(0, 300, 10), f:pc }, leak:{ n:'แสงรั่ว', v:rng(0, 100, 5), f:pc }, vig:{ n:'ขอบมืด', v:rng(0, 100, 5), f:pc }, hal:{ n:'แสงฟุ้งแดง', v:rng(0, 300, 10), f:pc }, dust:{ n:'ฝุ่น รอยขีด', v:rng(0, 100, 5), f:pc },
};
const groups = () => panel === 'm' ? ['iso','sh','f','wb','tint', ...(caps.focusDistance && caps.focusMode?.includes('manual') && !room ? ['hwf'] : [])] : Object.keys(TWEAK);
const val = k => k === 'hwf' ? (S.hwf ?? -1) : S[k], idx = k => { const v = PAR[k].v; let b = 0; v.forEach((x, i) => { if (Math.abs(x - val(k)) < Math.abs(v[b] - val(k))) b = i; }); return b; };
const defOf = k => k === 'hwf' ? -1 : k in MANUAL ? MANUAL[k] : k === 'leak' || k === 'dust' ? cam().kit[k] : TWEAK[k];
function setPar(k, i) { const v = PAR[k].v[clamp(i, 0, PAR[k].v.length - 1)]; if (v === val(k)) return; S[k] = v; buzz(3);
  if (k === 'hwf') { const c = caps.focusDistance; v < 0 ? hw({ focusMode:'continuous' }) : hw({ focusMode:'manual', focusDistance: c.min + (c.max - c.min) * (v / 50) ** 2 }); }
  const el = $('chips').querySelector(`[data-k=${k}] b`); if (el) el.textContent = PAR[k].f(v); ruler(); lcd(); persist(); }
function ruler(shift = 0) {
  const c = $('ruler'), w = c.clientWidth, h = c.clientHeight, d = devicePixelRatio || 1; if (!w || !panel) return; c.width = w * d; c.height = h * d; const x = c.getContext('2d'); x.scale(d, d);
  const k = param[panel], P = PAR[k], short = P.v.length < 20, sp = short ? 58 : 10, i0 = idx(k), z0 = Math.max(0, P.v.indexOf(k === 'wb' ? 5500 : 0)), { acc, ink } = cam().skin; x.font = '500 12px Anuphan,sans-serif'; x.textAlign = 'center';
  P.v.forEach((v, i) => { const X = w / 2 + (i - i0) * sp + shift; if (X < -30 || X > w + 30) return; const big = short || (i - z0) % 5 === 0; x.globalAlpha = 1 - Math.abs(X - w / 2) / w * 1.35; x.fillStyle = ink; x.fillRect(X - .5, h - (big ? 16 : 9), 1, big ? 16 : 9); if (short || (i - z0) % 10 === 0) x.fillText(P.f(v), X, 17); if (short) for (let j = 1; j < 5; j++) x.fillRect(X + j * sp / 5 - .5, h - 8, 1, 8); });
  x.globalAlpha = 1; x.fillStyle = acc; x.fillRect(w / 2 - 1, h - 24, 2, 24); c.dataset.sp = sp;
  c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', P.v.length - 1); c.setAttribute('aria-valuenow', i0); c.setAttribute('aria-valuetext', P.n + ' ' + P.f(val(k)));
}
{ const c = $('ruler'); let d = null;
  c.onpointerdown = e => { d = { x:e.clientX, i:idx(param[panel]), m:0 }; try { c.setPointerCapture(e.pointerId); } catch {} };
  c.onpointermove = e => { if (!d) return; const dx = e.clientX - d.x, sp = +c.dataset.sp; if (Math.abs(dx) > 4) d.m = 1; const n = Math.round(-dx / sp), k = param[panel], i = clamp(d.i + n, 0, PAR[k].v.length - 1); setPar(k, i); ruler(clamp(dx + (i - d.i) * sp, -sp / 2, sp / 2)); };
  c.onpointerup = e => { if (d && !d.m) { const r = c.getBoundingClientRect(); setPar(param[panel], d.i + Math.round((e.clientX - r.left - r.width / 2) / +c.dataset.sp)); } d = null; ruler(); }; c.onpointercancel = () => { d = null; ruler(); };
  c.onkeydown = e => { const n = { ArrowRight:1, ArrowUp:1, ArrowLeft:-1, ArrowDown:-1 }[e.key]; if (n) { e.preventDefault(); setPar(param[panel], idx(param[panel]) + n); } };
  $('rz').innerHTML = icon('reset'); $('rz').onclick = () => { const k = param[panel], v = defOf(k); setPar(k, PAR[k].v.findIndex(x => x === v)); }; }

/* ---------- วาดปุ่มต่าง ๆ ---------- */
const btn = (id, cls, ic, label, extra = '', attr = '') => `<button id="${id}" class="${cls}" aria-label="${label}" title="${label}" ${attr}>${icon(ic)}${extra}</button>`;
function skin() { const k = cam().skin; const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), lum = rgb(k.body).reduce((a, x, i) => a + x * [.3, .59, .11][i], 0); root.style.setProperty('--body', k.body); root.style.setProperty('--ink', k.ink); root.style.setProperty('--i', rgb(k.ink).join(' ')); root.style.setProperty('--acc', k.acc); root.dataset.t = lum > 128 ? 'light' : 'dark'; document.querySelector('meta[name=theme-color]').content = k.body; $('b-name').textContent = cam().n; }
function drawTop() {
  $('pl-left').innerHTML = (room ? '' : btn('b-flash', 'pb', S.flash ? 'flash' : 'noflash', S.flash ? 'แฟลชเปิดอยู่' : 'แฟลชปิดอยู่') + btn('b-timer', 'pb', 'timer', 'ตั้งเวลาถ่าย', pref.timer ? `<i>${pref.timer}</i>` : ''));
  $('pl-right').innerHTML = btn('b-ratio', 'pb', 'frame', 'สัดส่วนและวันที่') + btn('b-set', 'pb', 'gear', 'ตั้งค่า');
  if (!room) { $('b-flash').onclick = () => { S.flash = S.flash ? 0 : 1; persist(); drawTop(); toast(S.flash ? (caps.torch ? 'เปิดแฟลช ใช้ไฟหลังเครื่อง' : pref.facing === 'user' ? 'เปิดแฟลช ใช้แสงจากหน้าจอ' : 'เปิดแฟลชจำลอง') : 'ปิดแฟลช'); }; $('b-timer').onclick = () => { pref.timer = { 0:3, 3:10, 10:0 }[pref.timer]; persist(); drawTop(); toast(pref.timer ? `ตั้งเวลา ${pref.timer} วินาที` : 'ปิดตั้งเวลา'); }; }
  $('b-ratio').onclick = () => openSheet('ratio'); $('b-set').onclick = () => openSheet('set');
}
$('b-name').onclick = () => openSheet('cam');
function drawModes() {
  const L = [['a','ออโต้'],['m','แมนนวล'],['look','แต่งสี']].filter(x => !room || x[0] !== 'a');
  $('seg-l').innerHTML = L.map(([k, n]) => `<button data-k="${k}" aria-pressed="${k === 'a' ? !panel && !S.man : panel === k}" class="${k === 'm' && S.man && panel !== 'm' ? 'dot' : ''}">${n}</button>`).join('');
  $('seg-l').querySelectorAll('button').forEach(b => b.onclick = () => { const k = b.dataset.k; if (k === 'a') { panel = ''; S.man = false; Object.assign(S, { wb:5500, tint:0 }); if (S.hwf >= 0) { S.hwf = -1; hw({ focusMode:'continuous' }); } } else { panel = panel === k ? '' : k; if (k === 'm') S.man = true; } persist(); drawModes(); drawDial(); lcd(); });
  $('seg-r').hidden = !!room; $('seg-r').innerHTML = [['photo','รูป'],['video','วิดีโอ']].map(([k, n]) => `<button data-k="${k}" aria-pressed="${pref.mode === k}">${n}</button>`).join('');
  $('seg-r').querySelectorAll('button').forEach(b => b.onclick = () => { if (busy) return; pref.mode = b.dataset.k; pending = []; persist(); drawModes(); drawFire(); lcd(); });
}
function drawDial() {
  $('dial').hidden = !panel; if (!panel) return; const g = groups(); if (!g.includes(param[panel])) param[panel] = g[0];
  $('chips').innerHTML = g.map(k => `<button data-k="${k}" aria-pressed="${param[panel] === k}">${PAR[k].n}<b>${PAR[k].f(val(k))}</b></button>`).join('');
  $('chips').querySelectorAll('button').forEach(b => b.onclick = () => { param[panel] = b.dataset.k; $('chips').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); b.scrollIntoView({ inline:'center', block:'nearest', behavior:'smooth' }); ruler(); });
  requestAnimationFrame(() => ruler());
}
const gel = g => `<span class="gel" style="background-image:${g.g.includes('gradient') ? g.g : `linear-gradient(${g.g},${g.g})`}"></span>`;
function drawKit() {
  const f = by(FILMS, S.film), l = by(LENSES, S.lens), g = by(FILTERS, S.filter), c = cam();
  $('kit').innerHTML = [['cam','กล้อง',cameraArt(c),c.s],['film','ฟิล์ม',`<span class="can" style="background:${f.c[0]};color:${f.c[1]}">${f.iso}</span>`,f.s],['lens','เลนส์',lensArt(l),l.s],['filter','ฟิลเตอร์',gel(g),g.id === 'none' ? 'ฟิลเตอร์' : g.n],['frame','กรอบ',`<span class="${S.fon === false ? 'foff' : 'fon'}">${icon('polaroid')}</span>`,S.fon === false ? 'กรอบ' : FRAMES.find(x => x[0] === S.frame)?.[1]],['leak','แสงรั่ว',`<span class="${S.leak > 0 ? 'fon' : 'foff'}">${icon('leak')}</span>`,'แสงรั่ว']].map(([k, t, im, n]) => `<button data-k="${k}" aria-label="เลือก${t} ตอนนี้ ${n}" aria-expanded="${sheet === k}"><span class="im">${im}</span><span>${n}</span></button>`).join('');
  $('kit').querySelectorAll('button').forEach(b => b.onclick = () => openSheet(b.dataset.k));
}
function drawFire() {
  const F = $('fire'); $('cam').classList.toggle('video', video()); $('cam').classList.toggle('room', !!room); $('cam').classList.toggle('vhs', !!cam().vhs);
  if (room) {
    const n = room.items.length; F.innerHTML = btn('r-x', 'rb', 'x', 'ออกจากห้องมืด') + (n > 1 ? btn('r-del', 'rb', 'trash', 'เอารูปนี้ออกจากชุด') : '<span></span>') + `<button id="shut" aria-label="${rec ? 'หยุดล้างวิดีโอ' : `ล้างฟิล์ม ${n} ชิ้น`}"><span>${rec ? '' : 'ล้าง'}</span></button>` + btn('r-seed', 'rb', 'reset', 'สุ่มแสงรั่วและฝุ่นใหม่') + `<button id="r-add" class="rb" aria-label="เพิ่มรูป" title="เพิ่มรูป">${icon('add')}${n > 1 ? `<i>${n}</i>` : ''}</button>`;
    $('r-x').onclick = async () => { if (rec?.job) return developRoom(); if (busy) return; if (await ask('ออกจากห้องมืด?', 'การปรับที่ยังไม่ได้ล้างจะหายไป', 'ออก')) leaveRoom(); };
    if (n > 1) $('r-del').onclick = () => { if (busy) return; const [x] = room.items.splice(room.i, 1); if (x.vid) { x.vid.pause(); x.vid.remove(); } room.i = Math.min(room.i, room.items.length - 1); pickRoom(room.i); drawFire(); };
    $('r-seed').onclick = () => { seed = Math.random(); if (!S.leak && !S.dust) toast('เพิ่ม "แสงรั่ว" หรือ "ฝุ่น" ในแต่งสีก่อน แล้วสุ่มได้เลย'); }; $('r-add').onclick = () => { if (!busy) { adding = true; $('pick').click(); } };
  } else {
    F.innerHTML = btn('b-gal', 'rb pic', 'roll', 'ม้วนของฉัน') + btn('b-imp', 'rb', 'add', 'นำรูปหรือวิดีโอเข้ามาล้าง') + `<button id="shut" aria-label="${rec ? 'หยุดอัด' : video() ? 'เริ่มอัดวิดีโอ' : 'ถ่ายรูป'}"><span></span></button>` + (rec ? btn('b-pause', 'rb', rec.mr.state === 'paused' ? 'play' : 'pause', rec.mr.state === 'paused' ? 'อัดต่อ' : 'พักการอัด') : btn('b-dbl', 'rb', 'dbl', 'ถ่ายซ้อนภาพ', '', `aria-pressed="${!!S.double}"`)) + btn('b-flip', 'rb', 'flip', 'สลับกล้องหน้าหลัง');
    if (last0) { $('b-gal').style.backgroundImage = `url(${last0})`; $('b-gal').innerHTML = ''; }
    $('b-gal').onclick = () => !rec && openGal(); $('b-imp').onclick = () => { if (!rec) { adding = false; $('pick').click(); } };
    if (rec) $('b-pause').onclick = pauseRec; else $('b-dbl').onclick = () => { if (cam().multi || video()) return toast('ซ้อนภาพใช้ได้กับรูปนิ่ง และกล้องที่ถ่ายทีละใบ'); S.double = !S.double; pending = []; persist(); drawFire(); lcd(); toast(S.double ? 'ซ้อนภาพ: กดชัตเตอร์ 2 ครั้ง ได้ 1 รูป' : 'ปิดซ้อนภาพ'); };
    $('b-flip').onclick = () => { if (rec || busy) return toast('หยุดอัดก่อน จึงสลับกล้องได้'); pref.facing = pref.facing === 'user' ? 'environment' : 'user'; pref.device = ''; persist(); startCam(); };
  }
  $('shut').onclick = shoot;
}
let last0 = ''; const _latest = latest; latest = it => { last0 = it ? it.thumb : ''; _latest(it); };
function drawStrip() {
  const b = $('strip'); b.hidden = !room || room.items.length < 2; if (b.hidden) return;
  b.innerHTML = room.items.map((x, i) => `<button aria-label="รูปที่ ${i + 1}" aria-pressed="${i === room.i}" style="background-image:url(${x.th})">${x.vid ? icon('play') : ''}</button>`).join(''); b.querySelectorAll('button').forEach((x, i) => x.onclick = () => !busy && pickRoom(i));
}
const clock = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let lcdK = ''; function lcd() {
  let h = ''; if (rec) h += `<span class="rec">${rec.mr.state === 'paused' ? 'พัก ' : ''}${clock(rec.elapsed() / 1000)}</span>`;
  if (S.man) { const e = evOf(S); h += `<span>${shTxt(S.sh)}</span><span>f/${S.f}</span><span>ISO ${S.iso}</span><span class="mt" title="เครื่องวัดแสง"><u style="left:${50 + clamp(e, -3, 3) * 16.2}%"></u></span>`; }
  const need = !room && (cam().multi === 2 || (S.double && !cam().multi)) && !video() ? `ภาพ ${pending.length + 1}/2` : ''; if (need) h += `<span>${need}</span>`; if (room) h += `<span>ห้องมืด${room.items.length > 1 ? ` ${room.i + 1}/${room.items.length}` : ''}</span>`;
  if (h !== lcdK) $('lcd').innerHTML = lcdK = h; $('count').textContent = room ? '' : String(pref.no).padStart(3, '0');
  const z = hwZoom && !room ? hwZoom : S.zoom; const zt = (+z).toFixed(1) + '×'; if ($('zoom').dataset.z !== zt) { $('zoom').dataset.z = zt; $('zoom').innerHTML = `<button aria-label="ซูม ${zt}"><span>${zt}</span></button>`; $('zoom').firstChild.onclick = () => { const z = hwZoom && !room ? hwZoom : S.zoom, L = [...(hwZoom && !room && caps.zoom.min < 1 ? [caps.zoom.min] : []), 1, 2, 3]; setZoom(L.find(x => x > z + .05) || L[0]); }; }
}
function setZoom(z) { if (hwZoom && !room) { hwZoom = clamp(z, caps.zoom.min, Math.min(caps.zoom.max, 10)); hw({ zoom:hwZoom }); } else S.zoom = clamp(z, 1, 6); lcd(); }
function drawAll() { skin(); drawTop(); drawModes(); drawDial(); drawKit(); drawFire(); drawStrip(); fullBtn(); lcd(); boxKey = ''; }

/* ---------- แตะโฟกัส บีบซูม ปัดเปลี่ยนฟิล์ม ---------- */
{ const pts = new Map(); let st = null;
  glass.onpointerdown = e => { if (e.target.closest('button')) return; try { glass.setPointerCapture(e.pointerId); } catch {} pts.set(e.pointerId, [e.clientX, e.clientY]); const a = [...pts.values()]; st = a.length === 2 ? { d:Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), z: hwZoom && !room ? hwZoom : S.zoom } : { x:e.clientX, y:e.clientY, p:[...S.pan], t:e.timeStamp }; };
  glass.onpointermove = e => { if (!pts.has(e.pointerId) || !st) return; pts.set(e.pointerId, [e.clientX, e.clientY]); const a = [...pts.values()];
    if (a.length === 2 && st.d) { setZoom(st.z * Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) / st.d); st.pinched = 1; }
    else if (room && st.p) { const s = source(), c = crop(S, s.w, s.h), k = i => { const f = 1 - c.scale[i]; return f > .001 ? 2 * c.scale[i] / f : 0; }; S.pan = [clamp(st.p[0] - (e.clientX - st.x) / glass.clientWidth * k(0) * (S.mirror ? -1 : 1), -1, 1), clamp(st.p[1] + (e.clientY - st.y) / glass.clientHeight * k(1), -1, 1)]; } };
  const up = e => { if (!pts.delete(e.pointerId) || !st) return; if (st.d) { if (!pts.size) st = null; return; } const dx = e.clientX - st.x, dy = e.clientY - st.y, far = Math.hypot(dx, dy); 
    if (e.type === 'pointerup') { if (far < 10) { if (sheet) closeSheet(); else focusAt(e); } else if (!room && !rec && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { const i = (FILMS.findIndex(f => f.id === S.film) + (dx < 0 ? 1 : -1) + FILMS.length) % FILMS.length; S.film = FILMS[i].id; persist(); drawKit(); toast(FILMS[i].n, 1000); } } st = null; };
  glass.onpointerup = up; glass.onpointercancel = up;
  glass.addEventListener('wheel', e => { e.preventDefault(); setZoom((hwZoom && !room ? hwZoom : S.zoom) * (e.deltaY < 0 ? 1.05 : .95)); }, { passive:false });
  function focusAt(e) { const r = glass.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; S.focus = [x, y]; const g = $('ring'); g.style.left = x * 100 + '%'; g.style.top = y * 100 + '%'; g.classList.remove('on'); void g.offsetWidth; g.classList.add('on');
    if (!room && 'pointsOfInterest' in caps) { const c = crop(S, vid.videoWidth, vid.videoHeight); hw({ pointsOfInterest:[{ x: .5 + ((S.mirror ? 1 - x : x) - .5) * c.scale[0], y: .5 + (y - .5) * c.scale[1] }], ...(caps.focusMode?.includes('single-shot') && !(S.hwf >= 0) ? { focusMode:'single-shot' } : {}) }); } }
}

/* ---------- ลิ้นชัก ---------- */
let cat = 'ทั้งหมด', thumbs = 0;
function closeSheet() { sheet = ''; thumbs++; $('sheet').hidden = true; $('sheet').innerHTML = ''; drawKit(); }
function openSheet(k) { if (busy && room) return; if (sheet === k) return closeSheet(); sheet = k; thumbs++; drawSheet(); drawKit(); }
const head = t => `<header><h2>${t}</h2><button class="x" aria-label="ปิด">${icon('x')}</button></header>`;
function drawSheet() {
  const el = $('sheet'), R = { film:filmSheet, cam:camSheet, lens:lensSheet, filter:filterSheet, frame:frameSheet, leak:leakSheet, ratio:ratioSheet, set:setSheet }; el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; R[sheet](el); el.querySelector('.x').onclick = closeSheet;
  el.querySelector('.row [aria-pressed=true]')?.scrollIntoView({ inline:'center', block:'nearest' });
}
function cards(el, on) { el.querySelectorAll('.card').forEach(b => b.onclick = () => { el.querySelectorAll('.card').forEach(x => x.setAttribute('aria-pressed', x === b)); click('on'); on(b.dataset.id); persist(); drawKit(); lcd(); }); }
function filmSheet(el) {
  const list = FILMS.filter(f => cat === 'ทั้งหมด' || f.cat === cat || f.b === cat);
  el.innerHTML = head('เลือกฟิล์ม') + `<div class="cats">${FILM_CATS.map(c => `<button aria-pressed="${c === cat}">${c}</button>`).join('')}</div><div class="row">${list.map(f => `<button class="card film" data-id="${f.id}" aria-pressed="${f.id === S.film}"><span class="th"></span><span class="tx"><em><u style="background:${f.c[0]}"></u>${f.b === 'อื่น ๆ' ? 'สูตรพิเศษ' : f.b}</em><b>${f.s}</b><small>${f.d}</small></span></button>`).join('')}</div>`;
  el.querySelectorAll('.cats button').forEach(b => b.onclick = () => { cat = b.textContent; thumbs++; filmSheet(el); el.querySelector('.x').onclick = closeSheet; }); cards(el, id => S.film = id); previews(el, 'film'); el.querySelector('.row [aria-pressed=true]')?.scrollIntoView({ inline:'center', block:'nearest' });
}
async function previews(el, key) { /* ตัวอย่างจากภาพตรงหน้าจริง */
  const s = source(), my = ++thumbs; if (!s || !lab) return; const k = 320 / Math.min(s.w, s.h), c = mkc(Math.round(s.w * k), Math.round(s.h * k)); c.getContext('2d').drawImage(s.el, 0, 0, c.width, c.height);
  for (const b of el.querySelectorAll('.card')) { await queue; await new Promise(r => setTimeout(r, 8)); if (my !== thumbs) return; const q = { ...S, [key]:b.dataset.id, man:false, orient:'auto', ratio:'1:1' }; try { lab.render(c, look(q, c.width, c.height, { seed, t:1 }), 224, 224); const o = mkc(224, 224); o.getContext('2d').drawImage(lab.cv, 0, 0); b.querySelector('.th').style.backgroundImage = `url(${o.toDataURL('image/jpeg', .8)})`; } catch {} }
}
function camSheet(el) {
  el.innerHTML = head('เลือกกล้อง') + `<div class="row">${CAMERAS.map(c => `<button class="card cam" data-id="${c.id}" aria-pressed="${c.id === S.cam}"><span class="ar">${cameraArt(c)}</span><span class="tx"><b>${c.n}</b><small>${c.d}</small></span></button>`).join('')}</div>`;
  cards(el, id => { const c = by(CAMERAS, id); Object.assign(S, kitOf(c, S.frame), S.lkon ? { leak:S.leak } : {}); pending = []; if (!room) { pref.mode = c.video ? 'video' : 'photo'; if (c.multi) S.double = false; } drawAll(); });
}
function lensSheet(el) { el.innerHTML = head('เลือกเลนส์') + `<div class="row">${LENSES.map(l => `<button class="card len" data-id="${l.id}" aria-pressed="${l.id === S.lens}"><span class="ar">${lensArt(l)}</span><span class="tx"><b>${l.n}</b><small>${l.d}</small></span></button>`).join('')}</div>`; cards(el, id => S.lens = id); }
function filterSheet(el) { el.innerHTML = head('เลือกฟิลเตอร์หน้าเลนส์') + `<div class="row">${FILTERS.map(g => `<button class="card gl" data-id="${g.id}" aria-pressed="${g.id === S.filter}"><span class="ar">${gel(g)}</span><span class="tx"><b>${g.n}</b><small>${g.d}</small></span></button>`).join('')}</div>`; cards(el, id => S.filter = id); }
function frameSheet(el) {
  const on = () => S.fon !== false, sync = () => { el.querySelector('#f-on').checked = on(); el.querySelectorAll('.card').forEach(b => b.setAttribute('aria-pressed', on() && b.dataset.id === S.frame)); el.querySelector('#f-cap').hidden = !(on() && FRAMES.find(x => x[0] === S.frame)?.[2]); persist(); boxKey = ''; drawKit(); };
  el.innerHTML = head('กรอบภาพ') + `<div class="set"><label><span>ใส่กรอบ<small>${video() ? 'กรอบใช้กับรูปเท่านั้น วิดีโอจะไม่มีกรอบ' : 'เห็นกรอบในช่องมองก่อนถ่าย'}</small></span><input type="checkbox" id="f-on"></label></div><div class="row">${FRAMES.map(([k, n]) => `<button class="card frm" data-id="${k}"><span class="ar"></span><span class="tx"><b>${n}</b></span></button>`).join('')}</div><div class="capt" id="f-cap"><input type="text" maxlength="40" placeholder="เขียนข้อความบนกรอบ" aria-label="ข้อความบนกรอบ" enterkeyhint="done"></div>`;
  el.querySelector('#f-on').onchange = e => { S.fon = e.target.checked; click('on'); sync(); };
  el.querySelectorAll('.card').forEach(b => b.onclick = () => { S.frame = b.dataset.id; S.fon = true; click('on'); sync(); });
  const i = el.querySelector('#f-cap input'); i.value = S.cap || ''; i.oninput = () => { S.cap = i.value; persist(); document.fonts.load('40px Sriracha', S.cap || 'ก').then(() => boxKey = '').catch(() => {}); }; i.onkeydown = e => { if (e.key === 'Enter') i.blur(); };
  sync(); framePreviews(el);
}
async function framePreviews(el) {
  const s = source(), my = ++thumbs; if (!s || !lab) return; await queue; if (my !== thumbs) return; const a = crop(S, s.w, s.h).a, W = Math.round(a >= 1 ? 360 : 360 * a), H = Math.round(a >= 1 ? 360 / a : 360), im = mkc(W, H);
  try { lab.render(s.el, look({ ...S, leak:0 }, s.w, s.h, { seed, t:1 }), W, H); im.getContext('2d').drawImage(lab.cv, 0, 0); } catch { return; }
  for (const b of el.querySelectorAll('.card')) { const k = b.dataset.id, f = by(FILMS, S.film), lk = S.leak > 0 && leakMap(sd(), S.lk, a < 1, f.bw, S.leak), fm = FILMIC.includes(k); let c = im; if (lk && !fm) { c = mkc(W, H); c.getContext('2d').drawImage(im, 0, 0); burn(c, lk); } c = framed(c, k, f, pref.no + 1); if (lk && fm) burn(c, lk); b.querySelector('.ar').style.backgroundImage = `url(${c.toDataURL('image/jpeg', .85)})`; }
}
function leakSheet(el) { /* สวิตช์ที่เปิดเองจะอยู่ต่อแม้เปลี่ยนกล้อง */
  const q = s => el.querySelector(s), on = () => S.leak > 0, sync = () => { q('#l-on').checked = on(); q('#l-amt').value = S.leak || S.lk1 || 80; q('#l-out').textContent = pc(+q('#l-amt').value); q('#l-more').hidden = !on(); el.querySelectorAll('.card').forEach(b => b.setAttribute('aria-pressed', on() && b.dataset.id === (S.lk || 'auto'))); persist(); drawKit(); drawDial(); };
  el.innerHTML = head('แสงรั่ว') + `<div class="set"><label><span>เปิดแสงรั่ว<small>เหมือนแสงลอดเข้ากล้องไปโดนฟิล์ม ลามถึงขอบกรอบฟิล์มด้วย</small></span><input type="checkbox" id="l-on"></label></div><div class="row">${LEAKS.map(([k, n, d]) => `<button class="card lkc" data-id="${k}"><span class="th"></span><span class="tx"><b>${n}</b><small>${d}</small></span></button>`).join('')}</div><div class="amt" id="l-more"><label for="l-amt">ความแรง</label><input type="range" id="l-amt" min="10" max="100" step="5"><output id="l-out"></output><button id="l-new">${icon('reset')}สุ่มใหม่</button></div>`;
  const turn = v => { if (v) S.leak = S.leak || S.lk1 || 80; else { S.lk1 = S.leak; S.leak = 0; } S.lkon = v; click('on'); sync(); };
  q('#l-on').onchange = e => turn(e.target.checked); q('#l-amt').oninput = e => { S.leak = +e.target.value; S.lkon = true; sync(); };
  el.querySelectorAll('.card').forEach(b => b.onclick = () => { S.lk = b.dataset.id; turn(true); }); q('#l-new').onclick = () => { seed = Math.random(); click('on'); leakPreviews(el); };
  sync(); leakPreviews(el);
}
async function leakPreviews(el) {
  const s = source(), my = ++thumbs; if (!s || !lab) return; await queue; if (my !== thumbs) return; const c = mkc(224, 224), g = by(FILMS, S.film);
  try { lab.render(s.el, look({ ...S, leak:0, man:false, orient:'auto', ratio:'1:1' }, s.w, s.h, { seed, t:1 }), 224, 224); c.getContext('2d').drawImage(lab.cv, 0, 0); } catch { return; }
  for (const b of el.querySelectorAll('.card')) { const o = mkc(224, 224); o.getContext('2d').drawImage(c, 0, 0); burn(o, leakMap(sd(), b.dataset.id, crop(S, s.w, s.h).a < 1, g.bw, S.leak || S.lk1 || 80)); b.querySelector('.th').style.backgroundImage = `url(${o.toDataURL('image/jpeg', .85)})`; }
}
function choice(el, name, list, cur, on) { const d = el.querySelector(`[data-n=${name}]`); d.innerHTML = list.map(([k, n]) => `<button data-v="${k}" aria-pressed="${k === cur}">${n}</button>`).join(''); d.querySelectorAll('button').forEach(b => b.onclick = () => { d.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); on(b.dataset.v); persist(); boxKey = ''; lcd(); }); }
function ratioSheet(el) {
  el.innerHTML = head('สัดส่วนและวันที่') + ['ratio:สัดส่วน','orient:แนวภาพ','date:วันที่มุมภาพ'].map(x => { const [k, n] = x.split(':'); return `<div class="lab">${n}</div><div class="pick" data-n="${k}"></div>`; }).join('');
  choice(el, 'ratio', [['3:2','3:2'],['4:3','4:3'],['1:1','1:1'],['16:9','16:9'],['65:24','65:24'],['full','เต็มภาพ']], S.ratio, v => S.ratio = v); choice(el, 'orient', [['auto','ตามเครื่อง'],['p','ตั้ง'],['l','นอน']], S.orient, v => S.orient = v);
  choice(el, 'date', [['off','ไม่ใส่'],['now','วันนี้'],['98',"ย้อนเป็นปี '98"]], S.date, v => S.date = v);
}
async function setSheet(el) {
  const T = (k, n, d) => `<label><span>${n}<small>${d}</small></span><input type="checkbox" data-k="${k}" ${pref[k] ? 'checked' : ''}></label>`;
  el.innerHTML = head('ตั้งค่า') + `<div class="set">${T('grid', 'เส้นตาราง', 'ช่วยจัดองค์ประกอบ')}${T('sound', 'เสียงชัตเตอร์', 'เสียงกดและขึ้นฟิล์ม')}${T('mic', 'อัดเสียงในวิดีโอ', 'ใช้ไมโครโฟนของเครื่อง')}${T('selfie', 'กลับด้านภาพเซลฟี่', 'ได้ภาพเหมือนที่เห็นในกระจก')}${T('hi', 'รูปความละเอียดสูง', 'ขอภาพ 4K จากกล้อง เครื่องช้าอาจกระตุก')}${T('hd', 'วิดีโอ 1080p', 'ปิดไว้จะอัดที่ 720p ไฟล์เล็กกว่า')}${T('keepRaw', 'เก็บต้นฉบับไว้ล้างใหม่', 'เปลี่ยนฟิล์มทีหลังได้ แต่ใช้พื้นที่เพิ่ม')}
  <div id="devs" hidden><span>กล้องของเครื่อง<small>เลือกเลนส์จริงที่จะใช้</small></span><select aria-label="กล้องของเครื่อง"></select></div><div><span>พื้นที่ที่ใช้<small id="sto">กำลังคำนวณ</small></span><button class="ghost" id="rst">คืนค่าโรงงาน</button></div><p class="fine">ชื่อกล้อง ฟิล์ม และเลนส์เป็นเครื่องหมายการค้าของเจ้าของแต่ละราย ใช้เพื่ออ้างอิงแนวภาพเท่านั้น สีเป็นการจำลอง แอปนี้ไม่มีส่วนเกี่ยวข้องกับแบรนด์ใด</p></div>`;
  el.querySelectorAll('input').forEach(i => i.onchange = () => { const k = i.dataset.k; pref[k] = i.checked; persist(); if (k === 'grid') marks(); if (k === 'selfie') live.mirror = pref.facing === 'user' && i.checked; if (k === 'hi' && !room) startCam(); });
  $('rst').onclick = async () => { if (await ask('คืนค่าโรงงาน?', 'ค่ากล้องและการปรับแต่งกลับเป็นเริ่มต้น รูปในม้วนยังอยู่ครบ', 'คืนค่า')) { live = structuredClone(DEF); const no = pref.no; pref = { ...PREF, no }; if (!room) S = live; panel = ''; persist(); closeSheet(); drawAll(); if (!room) startCam(); } };
  try { const q = await navigator.storage.estimate(); if ($('sto')) $('sto').textContent = `${(q.usage / 1048576).toFixed(0)} MB เก็บอยู่ในเครื่องนี้เท่านั้น`; } catch { if ($('sto')) $('sto').textContent = 'เก็บอยู่ในเครื่องนี้เท่านั้น'; }
  try { const d = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'videoinput' && x.deviceId); if (d.length > 1 && $('devs')) { $('devs').hidden = false; const q = $('devs').querySelector('select'); q.add(new Option('อัตโนมัติ', '')); d.forEach((x, i) => q.add(new Option(x.label || `กล้อง ${i + 1}`, x.deviceId))); q.value = pref.device; q.onchange = () => { pref.device = q.value; persist(); startCam(); }; } } catch {}
}

/* ---------- ม้วนของฉัน ---------- */
let items = [], sel = null, urls = [];
const url = b => { const u = URL.createObjectURL(b); urls.push(u); return u; };
async function openGal(preSel) { closeSheet(); await queue; try { items = await store.all(); } catch (e) { console.error(e); toast('เปิดคลังรูปไม่ได้ เบราว์เซอร์อาจอยู่ในโหมดส่วนตัว', 3500); items = []; } sel = preSel ? new Set(preSel) : null; freeze = true; $('gal').hidden = false; drawGal(); }
function drawGal() {
  const g = $('gal'), n = sel?.size || 0, top = $('grid')?.scrollTop || 0;
  g.innerHTML = `<div class="bar"><button class="x" id="g-x" aria-label="${sel ? 'เลิกเลือก' : 'กลับไปที่กล้อง'}">${icon(sel ? 'x' : 'back')}</button><h2>${sel ? `เลือก ${n} ชิ้น` : `ม้วนของฉัน<small>${items.length} เฟรม</small>`}</h2>${items.length ? `<button class="t" id="g-s">${sel ? (n === items.length ? 'ไม่เลือกเลย' : 'เลือกทั้งหมด') : 'เลือกหลายรูป'}</button>` : ''}</div>`
    + (items.length ? `<div id="grid">${items.map((x, i) => `<button data-i="${i}" ${sel ? `aria-pressed="${sel.has(x.id)}"` : ''} aria-label="${x.type === 'photo' ? 'รูป' : 'วิดีโอ'} เฟรม ${x.no}"><img src="${x.thumb}" alt="" loading="lazy">${x.type === 'video' ? `<span class="du">${clock(x.dur)}</span>` : ''}${sel ? `<span class="ck">${icon('check')}</span>` : ''}</button>`).join('')}</div>` : `<div class="empty"><b>ยังไม่มีรูปในม้วนนี้</b><p>ถ่ายสักใบ หรือนำรูปที่มีอยู่แล้วมาล้างเป็นภาพฟิล์ม เลือกพร้อมกันหลายรูปได้</p><button class="big" id="g-i">เลือกรูปจากเครื่อง</button></div>`)
    + (sel ? `<div class="acts"><button data-a="save">${icon('save')}บันทึก</button>${navigator.share ? `<button data-a="share">${icon('share')}แชร์</button>` : ''}<button data-a="zip">${icon('zip')}ZIP</button><button data-a="del" class="warn">${icon('trash')}ลบ</button></div>` : '');
  $('g-x').onclick = () => { if (sel) { sel = null; drawGal(); } else { g.hidden = true; freeze = false; last = performance.now(); } }; if ($('g-i')) $('g-i').onclick = () => { adding = false; $('pick').click(); };
  if ($('g-s')) $('g-s').onclick = () => { sel = sel ? (sel.size === items.length ? new Set() : new Set(items.map(x => x.id))) : new Set(); drawGal(); };
  if ($('grid')) { $('grid').scrollTop = top; $('grid').querySelectorAll('button').forEach(b => { const x = items[b.dataset.i]; b.onclick = () => { if (!sel) return openView(+b.dataset.i); sel.has(x.id) ? sel.delete(x.id) : sel.add(x.id); drawGal(); }; b.oncontextmenu = e => { e.preventDefault(); if (!sel) { sel = new Set([x.id]); drawGal(); } }; }); }
  g.querySelectorAll('.acts button').forEach(b => { b.disabled = !n; b.onclick = () => act(b.dataset.a, items.filter(x => sel.has(x.id))); });
}
async function act(a, L) {
  if (a === 'del') { if (!(await ask(`ลบ ${L.length} ชิ้น?`, 'ลบแล้วเอากลับมาไม่ได้ ถ้ายังไม่ได้บันทึกลงเครื่อง ให้บันทึกก่อน', 'ลบ', true))) return false; await store.del(L.map(x => x.id)); items = items.filter(x => !L.includes(x)); if (sel) sel = null; latest(items[0]); drawGal(); toast('ลบแล้ว'); return true; }
  if (a === 'zip') { toast('กำลังรวมไฟล์…', 20000); const z = await store.zip(L); store.download(z, `saengrua_${L.length}_files.zip`); return toast(`รวม ${L.length} ชิ้นเป็นไฟล์ ZIP แล้ว`); }
  const r = a === 'share' ? (store.canShare(L) ? await store.share(L) : 'no') : await store.save(L);
  toast({ ok: a === 'share' ? 'แชร์แล้ว' : `บันทึก ${L.length} ชิ้นแล้ว`, cancel:'ยกเลิกแล้ว', again:'แตะอีกครั้งเพื่อบันทึก', fail:'ส่งไฟล์ไม่สำเร็จ ลองเลือกน้อยลง หรือใช้ ZIP', no:'เครื่องนี้แชร์ไฟล์ไม่ได้ ใช้ปุ่มบันทึกแทน' }[r], 2600);
}
let vi = 0;
function openView(i) {
  vi = i; const x = items[i], v = $('viewer'); urls.forEach(u => URL.revokeObjectURL(u)); urls = []; const u = url(x.blob), f = by(FILMS, x.set.film), d = new Date(x.t); v.hidden = false;
  v.innerHTML = `<div class="bar"><button class="x" id="v-x" aria-label="กลับไปที่ม้วน">${icon('back')}</button><h2>เฟรม ${x.no}<small>${i + 1} จาก ${items.length}</small></h2><button class="x" id="v-p" aria-label="ก่อนหน้า" ${i ? '' : 'disabled style="opacity:.3"'}>${icon('back')}</button><button class="x" id="v-n" aria-label="ถัดไป" ${i < items.length - 1 ? '' : 'disabled style="opacity:.3"'}>${icon('next')}</button></div><div id="stage">${x.type === 'photo' ? `<img src="${u}" alt="เฟรม ${x.no}">` : `<video src="${u}" controls playsinline loop autoplay></video>`}</div><div id="info">${by(CAMERAS, x.set.cam).n} · ${f.n} · ${by(LENSES, x.set.lens).n} · ${x.w}×${x.h}<br>${d.toLocaleString('th-TH', { dateStyle:'medium', timeStyle:'short' })}</div><div class="acts"><button data-a="save">${icon('save')}บันทึก</button>${navigator.share ? `<button data-a="share">${icon('share')}แชร์</button>` : ''}${x.type === 'photo' ? `<button data-a="redo">${icon('edit')}ล้างใหม่</button>` : ''}<button data-a="del" class="warn">${icon('trash')}ลบ</button></div>`;
  const shut = () => { v.hidden = true; v.innerHTML = ''; }; $('v-x').onclick = shut; $('v-p').onclick = () => openView(vi - 1); $('v-n').onclick = () => openView(vi + 1);
  v.querySelectorAll('.acts button').forEach(b => b.onclick = async () => { if (b.dataset.a === 'redo') return redo(x).catch(e => { console.error(e); toast('เปิดต้นฉบับไม่ได้'); }); const r = await act(b.dataset.a, [x]); if (b.dataset.a === 'del' && r) items.length ? openView(Math.min(vi, items.length - 1)) : shut(); });
  let sx = null; const s = $('stage'); s.onpointerdown = e => sx = e.clientX; s.onpointerup = e => { const dx = e.clientX - (sx ?? e.clientX); sx = null; if (Math.abs(dx) > 60 && x.type === 'photo') { if (dx < 0 && vi < items.length - 1) openView(vi + 1); else if (dx > 0 && vi) openView(vi - 1); } };
}
function closeAll() { if (sheet) closeSheet(); $('gal').hidden = true; $('viewer').hidden = true; $('viewer').innerHTML = ''; sel = null; }
document.addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('ask').open) return; if (!$('viewer').hidden) $('v-x').click(); else if (!$('gal').hidden) $('g-x').click(); else if (sheet) closeSheet(); else if (wide) setWide(false); } });

let adding = false;
$('pick').onchange = async e => { const f = [...e.target.files]; e.target.value = ''; if (!f.length) return; if (adding && room) { const old = room.items, keep = S; room = null; await importFiles(f); if (room) { room.items = [...old, ...room.items]; room.i = old.length; S = Object.assign(keep, { pan:[0,0], zoom:1 }); drawAll(); } else { room = { items:old, i:0 }; S = keep; drawAll(); } } else importFiles(f); };

/* ---------- เปิดแอป ---------- */
$('cover').innerHTML = `<div class="lk" aria-hidden="true"></div><div class="ct"><h1>แสงรั่ว</h1><p>กล้องฟิล์มในมือถือ<br>กล้อง ${CAMERAS.length} รุ่น ฟิล์ม ${FILMS.length} แบบ เลนส์ ${LENSES.length} ตัว</p><button id="cap">เปิดกล้อง</button><small>รูปเก็บอยู่ในเครื่องของคุณ ไม่ถูกส่งไปที่ไหน</small></div>`;
$('cap').onclick = async () => { opened = true; click('on'); $('cover').classList.add('off'); setTimeout(() => $('cover').hidden = true, 500); navigator.storage?.persist?.().catch(() => {}); await startCam(); };
drawAll(); requestAnimationFrame(tick); addEventListener('resize', () => { fillScreen(); boxKey = ''; requestAnimationFrame(() => ruler()); });
document.fonts?.ready.then(() => { boxKey = ''; ruler(); });
store.all().then(a => latest(a[0])).catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
