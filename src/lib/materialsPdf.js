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
// daily (ถ้ามี): { plants: [1,2], rows: [{ label, cells: [คิวแพล้น1, คิวแพล้น2] }] } สรุปคิวรายวัน
export async function buildMaterialsPdf({ dateText, sections, mixMap, daily }) {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(await bytes(fontUrl), { subset: true });
  const W = 595.28, H = 841.89, M = 36, TW = W - 2 * M;
  const ink = rgb(0.1, 0.12, 0.3), mut = rgb(0.42, 0.45, 0.6), grid = rgb(0.78, 0.8, 0.9), warn = rgb(0.7, 0.35, 0);
  const headBg = rgb(0.31, 0.37, 0.85), zebra = rgb(0.96, 0.97, 1), totBg = rgb(0.9, 0.92, 0.99), white = rgb(1, 1, 1);
  let page, y;
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const draw = (str, x, yy, size, color, bold) => {
    page.drawText(str, { x, y: yy, size, font, color });
    if (bold) page.drawText(str, { x: x + 0.3, y: yy, size, font, color });
  };
  // ตัดข้อความให้พอดีช่อง
  const fit = (str, w, size) => { let t = String(str ?? ''); if (font.widthOfTextAtSize(t, size) <= w) return t; while (t && font.widthOfTextAtSize(t + '…', size) > w) t = t.slice(0, -1); return t + '…'; };

  // ตาราง: cols = [{ t: หัวคอลัมน์, w: สัดส่วน, a: 'l'|'r'|'c' }], rows = [{ c: [...], total?, note? }]
  const table = (title, cols, rows) => {
    const RH = 18, HH = 20, size = 9.5;
    const sumW = cols.reduce((a, c) => a + c.w, 0);
    const ws = cols.map((c) => (c.w / sumW) * TW);
    const head = () => {
      page.drawRectangle({ x: M, y: y - HH, width: TW, height: HH, color: headBg });
      let x = M;
      cols.forEach((c, i) => {
        const tx = fit(c.t, ws[i] - 8, size);
        const tw = font.widthOfTextAtSize(tx, size);
        const px = c.a === 'r' ? x + ws[i] - 5 - tw : c.a === 'c' ? x + (ws[i] - tw) / 2 : x + 5;
        draw(tx, px, y - HH + 6.5, size, white, true);
        x += ws[i];
      });
      y -= HH;
    };
    if (y - (title ? 22 : 0) - HH - RH * Math.min(rows.length, 3) < M) newPage();
    if (title) { draw(title, M, y - 13, 12, ink, true); y -= 20; }
    head();
    rows.forEach((r, ri) => {
      if (y - RH < M) { newPage(); head(); }
      const bg = r.total ? totBg : ri % 2 ? zebra : null;
      if (bg) page.drawRectangle({ x: M, y: y - RH, width: TW, height: RH, color: bg });
      let x = M;
      r.c.forEach((v, i) => {
        const tx = fit(v, ws[i] - 8, size);
        const tw = font.widthOfTextAtSize(tx, size);
        const c = cols[i];
        const px = c.a === 'r' ? x + ws[i] - 5 - tw : c.a === 'c' ? x + (ws[i] - tw) / 2 : x + 5;
        draw(tx, px, y - RH + 5.5, size, r.note ? warn : ink, r.total);
        x += ws[i];
      });
      page.drawLine({ start: { x: M, y: y - RH }, end: { x: M + TW, y: y - RH }, thickness: 0.5, color: grid });
      y -= RH;
    });
    // เส้นกรอบและเส้นแบ่งคอลัมน์
    const top = y + RH * 0; // ปลายตาราง (หน้าเดียวกัน) วาดเฉพาะขอบล่าง/ซ้าย/ขวาแบบง่าย
    page.drawLine({ start: { x: M, y: top }, end: { x: M + TW, y: top }, thickness: 0.8, color: grid });
    y -= 18;
  };

  newPage();
  draw(daily ? 'วัตถุดิบที่ต้องใช้' : 'วัตถุดิบที่ต้องใช้ประจำวัน', M, y - 16, 18, ink, true);
  const co = 'บริษัท สิระชัย กรุ๊ป จำกัด';
  draw(co, W - M - font.widthOfTextAtSize(co, 10), y - 14, 10, mut);
  y -= 34;
  draw(dateText, M, y - 10, 11.5, mut); y -= 28;

  // 1) สรุปคิวรายวัน (เฉพาะส่งออกหลายวัน)
  if (daily && daily.rows.length) {
    const sum = daily.plants.map(() => 0);
    const rows = daily.rows.map((r) => {
      r.cells.forEach((v, i) => { sum[i] += v; });
      return { c: [r.label, ...r.cells.map(num), num(r.cells.reduce((a, v) => a + v, 0))] };
    });
    rows.push({ total: true, c: [`รวม ${daily.rows.length} วัน`, ...sum.map(num), num(sum.reduce((a, v) => a + v, 0))] });
    table('สรุปคิวรายวัน', [{ t: 'วันที่', w: 3, a: 'l' }, ...daily.plants.map((p) => ({ t: `แพล้น ${p} (คิว)`, w: 2, a: 'r' })), { t: 'รวม (คิว)', w: 2, a: 'r' }], rows);
  }

  // 2) แต่ละแพล้น: รายละเอียดตาม Str. + รวมวัตถุดิบ
  const perPlant = [];
  for (const s of sections) {
    const use = materialUse(s.jobs, mixMap);
    const q = s.jobs.reduce((a, j) => a + Number(j.queue || 0), 0);
    perPlant.push({ title: s.title, use, q });
    const rows = [];
    for (const b of use.byStr) {
      b.items.forEach((it, i) => rows.push({ c: [i ? '' : b.str, i ? '' : b.mix, i ? '' : num(b.queue), it.name === it.group ? it.name : `${it.group}: ${it.name}`, num(it.per), num(it.kg)] }));
    }
    for (const m of use.missing) rows.push({ note: true, c: [m.str, 'ยังไม่มีสูตรผสม', num(m.queue), 'ไม่ได้คำนวณ', '', ''] });
    table(`${s.title} · ${num(q)} คิว`, [
      { t: 'Str.', w: 1.2, a: 'l' }, { t: 'สูตรผสม', w: 2.2, a: 'l' }, { t: 'คิว', w: 1, a: 'r' },
      { t: 'วัตถุดิบ', w: 3.4, a: 'l' }, { t: 'กก./คิว', w: 1.4, a: 'r' }, { t: 'รวม (กก.)', w: 1.8, a: 'r' }
    ], rows.length ? rows : [{ c: ['—', '', '', '', '', ''] }]);
  }

  // 3) สรุปวัตถุดิบรวม แยกแพล้น
  const keys = [];
  for (const p of perPlant) for (const t of p.use.totals) if (!keys.some((k) => k.group === t.group && k.name === t.name)) keys.push({ group: t.group, name: t.name });
  keys.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
  if (keys.length) {
    const kgOf = (p, k) => p.use.totals.find((t) => t.group === k.group && t.name === k.name)?.kg || 0;
    const rows = keys.map((k) => {
      const vals = perPlant.map((p) => kgOf(p, k));
      return { c: [k.group, k.name === k.group ? '' : k.name, ...vals.map(num), num(vals.reduce((a, v) => a + v, 0))] };
    });
    const qs = perPlant.map((p) => p.q);
    rows.push({ total: true, c: ['จำนวนคิว', '', ...qs.map(num), num(qs.reduce((a, v) => a + v, 0))] });
    table('สรุปวัตถุดิบรวม (กก.)', [
      { t: 'กลุ่ม', w: 1.6, a: 'l' }, { t: 'วัตถุดิบ', w: 2.6, a: 'l' },
      ...perPlant.map((p) => ({ t: p.title, w: 1.7, a: 'r' })), { t: 'รวม', w: 1.8, a: 'r' }
    ], rows);
  }
  const miss = [...new Set(perPlant.flatMap((p) => p.use.missing.map((m) => m.str)))];
  if (miss.length) { if (y - 16 < M) newPage(); draw(`หมายเหตุ: Str. ${miss.join(', ')} ยังไม่มีสูตรผสม จึงไม่รวมในยอดวัตถุดิบ`, M, y - 4, 10, warn); }
  return doc.save();
}
