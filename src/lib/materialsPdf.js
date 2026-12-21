// PDF วัตถุดิบที่ต้องใช้ประจำวัน: จำนวนคิวของแต่ละ Str. × ปริมาณวัตถุดิบในสูตรผสม (กก./คิว)
import fontUrl from '../assets/Loma.otf?inline';

const GROUP_ORDER = ['หิน/ทราย', 'หิน', 'ซีเมนต์', 'น้ำ', 'สารเติม'];
const ksc = (v) => { const m = String(v ?? '').match(/\d+/); return m ? Number(m[0]) : null; };
const num = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

// สูตรผสมของแต่ละ Str. (จับคู่ด้วยเลขกำลังอัด: ค่าลูกบาศก์ หรือเลขนำหน้าชื่อสูตร)
export function mixByStrength(mixes) {
  const map = {};
  for (const m of mixes || []) {
    const k = ksc(m.cube_ksc) ?? ksc(m.name);
    if (k != null && !map[k]) map[k] = m;
  }
  return map;
}

// คำนวณวัตถุดิบที่ใช้ของงานชุดหนึ่ง -> { byStr: [...], totals: [{ group, name, kg }], missing: [str] }
export function materialUse(jobs, mixMap) {
  const q = {};
  for (const j of jobs) { const k = j.strength || '—'; q[k] = (q[k] || 0) + Number(j.queue || 0); }
  const byStr = []; const missing = []; const tot = new Map();
  for (const [str, queue] of Object.entries(q)) {
    const mix = mixMap[ksc(str)];
    if (!mix) { missing.push({ str, queue }); continue; }
    const items = (mix.materials || []).filter((m) => Number(m.kg) > 0).map((m) => {
      const name = [...new Set([m.name, m.sub].filter(Boolean))].join(' / ') || m.group;
      const kg = Number(m.kg) * queue;
      const key = `${m.group}|${name}`;
      const t = tot.get(key) || { group: m.group, name, kg: 0 };
      t.kg += kg; tot.set(key, t);
      return { group: m.group, name, per: Number(m.kg), kg };
    });
    byStr.push({ str, queue, mix: mix.name, items });
  }
  const totals = [...tot.values()].sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  return { byStr, totals, missing };
}

const bytes = async (u) => new Uint8Array(await (await fetch(u)).arrayBuffer());

// sections: [{ title, jobs }] · dateText: วันที่แบบไทย
export async function buildMaterialsPdf({ dateText, sections, mixMap }) {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await bytes(fontUrl), { subset: true });
  const W = 595.28, H = 841.89, M = 40;
  const ink = rgb(0.1, 0.12, 0.3), mut = rgb(0.42, 0.45, 0.6), line = rgb(0.85, 0.87, 0.94), warn = rgb(0.7, 0.35, 0);
  let page, y;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h) => { if (y - h < M) newPage(); };
  const text = (s, x, size = 11, color = ink) => page.drawText(String(s), { x, y, size, font, color });
  const right = (s, xr, size = 11, color = ink) => page.drawText(String(s), { x: xr - font.widthOfTextAtSize(String(s), size), y, size, font, color });
  const rule = () => page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.6, color: line });
  const C = { name: M + 14, per: 380, kg: W - M };

  const block = (title, use, totalQ) => {
    need(120);
    text(title, M, 14); right(`${num(totalQ)} คิว`, W - M, 12, mut); y -= 22;
    for (const s of use.byStr) {
      need(30 + s.items.length * 16);
      text(`Str. ${s.str}  ${num(s.queue)} คิว  (สูตร ${s.mix})`, M, 11.5); y -= 6; rule(); y -= 14;
      for (const it of s.items) {
        text(it.name === it.group ? it.name : `${it.group}: ${it.name}`, C.name, 10.5);
        right(`${num(it.per)} × ${num(s.queue)}`, C.per, 10, mut);
        right(`${num(it.kg)} กก.`, C.kg, 10.5); y -= 16;
      }
      y -= 6;
    }
    for (const m of use.missing) { need(16); text(`Str. ${m.str}  ${num(m.queue)} คิว - ยังไม่มีสูตรผสม (ไม่ได้คำนวณ)`, M, 10.5, warn); y -= 16; }
    need(24 + use.totals.length * 16);
    text('รวมวัตถุดิบ', M, 12); y -= 6; rule(); y -= 14;
    for (const t of use.totals) { text(t.name === t.group ? t.name : `${t.group}: ${t.name}`, C.name, 11); right(`${num(t.kg)} กก.`, C.kg, 11); y -= 16; }
    if (!use.totals.length) { text('—', C.name, 11, mut); y -= 16; }
    y -= 16;
  };

  newPage();
  text('วัตถุดิบที่ต้องใช้ประจำวัน', M, 18); y -= 22;
  text(dateText, M, 12, mut); right('บริษัท สิระชัย กรุ๊ป จำกัด', W - M, 10, mut); y -= 30;
  const all = [];
  for (const s of sections) {
    all.push(...s.jobs);
    block(s.title, materialUse(s.jobs, mixMap), s.jobs.reduce((a, j) => a + Number(j.queue || 0), 0));
  }
  if (sections.length > 1) block('รวมทุกแพล้น', materialUse(all, mixMap), all.reduce((a, j) => a + Number(j.queue || 0), 0));
  return doc.save();
}
