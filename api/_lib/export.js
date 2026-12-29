// เติมข้อมูลลงแบบฟอร์มค่าจ้าง (ชีต "แบบฟอร์มค่าจ้าง") โดยไม่แตะรูปแบบเดิมของแบบฟอร์ม
import ExcelJS from 'exceljs';
import { matchEmp } from '../../src/lib/payroll.js';

const TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม',
  'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const text = (c) => {
  const v = c?.value;
  if (v == null) return '';
  if (typeof v === 'object') return v.richText ? v.richText.map((t) => t.text).join('') : String(v.result ?? v.text ?? '');
  return String(v);
};
const clean = (s) => String(s || '').replace(/\s/g, '');

function findCell(ws, pred, maxRow = 12) {
  for (let r = 1; r <= Math.min(maxRow, ws.rowCount); r++) {
    const row = ws.getRow(r);
    for (let c = 1; c <= ws.columnCount; c++) if (pred(text(row.getCell(c)), r, c)) return { r, c };
  }
  return null;
}

// แปลงชื่อในแบบฟอร์ม "นาย นพดล อินทร์นะนิสา (นพ)" -> พนักงานในระบบ
function empFromLabel(label, employees) {
  const m = String(label).match(/\(([^)]*)\)/);
  if (m) {
    const e = matchEmp(m[1], employees);
    if (e) return e;
  }
  const full = clean(label.replace(/\(.*\)/, '')).replace(/^(นาย|นางสาว|นาง)/, '');
  return employees.find((e) => clean(e.full_name).replace(/^(นาย|นางสาว|นาง)/, '') === full) || null;
}

// สีตาราง: หัวตารางเข้ม · วันลาเหลือง · ปิดแพล้นม่วงอ่อน · ยอดสุทธิเขียว · ยอดหักแดง · แถวสลับสีอ่อน
const PAL = { head: '3A46B5', sub: 'EEF2FF', zebra: 'F8FAFC', line: 'E2E8F0', ink: '1E2340',
  leave: 'FEF3C7', leaveInk: 'B45309', closure: 'E0E7FF', closureInk: '3730A3',
  net: 'D1FAE5', netInk: '065F46', deduct: 'FEE2E2', deductInk: 'B91C1C' };
const solid = (hex) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + hex } });
const thin = { style: 'thin', color: { argb: 'FF' + PAL.line } };
const BORDER = { top: thin, left: thin, bottom: thin, right: thin };
const MONEY = ['tripFee', 'wage', 'gross', 'extra', 'tax', 'other', 'social', 'advance', 'totalDeduct', 'net'];
const DEDUCT = ['tax', 'other', 'social', 'advance', 'totalDeduct'];
const MONEY_FMT = '#,##0.00';

// ใส่สี/เส้นขอบให้ค่าในเซลล์ โดยคงฟอนต์เดิม (เช่น ตัวหนาของชื่อ)
const paint = (cell, { fill, color, bold, fmt, align, wrap } = {}) => {
  cell.border = BORDER;
  if (fill) cell.fill = solid(fill);
  if (color || bold !== undefined) cell.font = { ...(cell.font || {}), ...(color ? { color: { argb: 'FF' + color } } : {}), ...(bold !== undefined ? { bold } : {}) };
  if (fmt) cell.numFmt = fmt;
  cell.alignment = { vertical: 'middle', horizontal: align || 'center', wrapText: !!wrap };
};

function styleHeader(ws, rows, lastCol) {
  for (const r of rows.head) for (let c = 1; c <= lastCol; c++) {
    const cell = ws.getRow(r).getCell(c);
    if (cell.value == null || String(text(cell)).trim() === '') continue;
    paint(cell, { fill: PAL.head, color: 'FFFFFF', bold: true, wrap: true });
  }
  for (let c = 1; c <= lastCol; c++) {
    const cell = ws.getRow(rows.day).getCell(c);
    if (cell.value == null || String(text(cell)).trim() === '') continue;
    paint(cell, { fill: PAL.sub, color: PAL.ink, bold: true });
  }
}

function styleRow(row, rowNo, lastCol, col, dayCols, nameCol) {
  row.height = 22;
  const zebra = rowNo % 2 === 0 ? PAL.zebra : null;
  for (let c = 1; c <= lastCol; c++) {
    const cell = row.getCell(c);
    const v = cell.value;
    const key = Object.keys(col).find((k) => col[k] === c);
    if (c === nameCol || key === 'note') { paint(cell, { fill: zebra, color: PAL.ink, align: 'left', wrap: key === 'note' }); continue; }
    if (dayCols.includes(c)) {
      const s = typeof v === 'string' ? v : '';
      if (s.startsWith('ปิด')) paint(cell, { fill: PAL.closure, color: PAL.closureInk, bold: true });
      else if (s.includes('ลา')) paint(cell, { fill: PAL.leave, color: PAL.leaveInk, bold: true, wrap: true });
      else paint(cell, { fill: zebra, color: PAL.ink, fmt: '#,##0' });
      continue;
    }
    if (key === 'net') { paint(cell, { fill: PAL.net, color: PAL.netInk, bold: true, fmt: MONEY_FMT }); continue; }
    if (key && DEDUCT.includes(key) && Number(v) > 0) { paint(cell, { fill: PAL.deduct, color: PAL.deductInk, bold: true, fmt: MONEY_FMT }); continue; }
    if (key && MONEY.includes(key)) { paint(cell, { fill: zebra, color: PAL.ink, fmt: MONEY_FMT }); continue; }
    paint(cell, { fill: zebra, color: PAL.ink });
  }
}

function styleSection(row, lastCol) {
  row.height = 24;
  for (let c = 1; c <= lastCol; c++) paint(row.getCell(c), { fill: PAL.sub, color: PAL.head, bold: true, align: 'left' });
}

export async function fillTemplate(buf, { month, periodId, days, entries }) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets.find((w) => w.name.trim() === 'แบบฟอร์มค่าจ้าง');
  if (!ws) throw new Error('ไม่พบชีต "แบบฟอร์มค่าจ้าง" ในไฟล์แบบฟอร์ม');
  // เหลือไว้เฉพาะแบบฟอร์ม
  for (const w of [...wb.worksheets]) if (w.id !== ws.id) wb.removeWorksheet(w.id);

  const [y, mo] = month.split('-').map(Number);
  const monthText = `${TH_MONTHS[mo - 1]} ${y + 543}`;

  // หัวเรื่อง: เติมเดือนต่อท้าย
  const title = findCell(ws, (t) => t.includes('ประจำเดือน'));
  if (title) {
    const cell = ws.getRow(title.r).getCell(title.c);
    cell.value = `${text(cell).trim()} ${monthText} งวดที่ ${periodId}`;
  }
  // หัวคอลัมน์
  const hdr = findCell(ws, (t) => clean(t) === 'รายชื่อ');
  if (!hdr) throw new Error('ไม่พบหัวตาราง "รายชื่อ" ในแบบฟอร์ม');
  const H = hdr.r;
  const col = {};
  const want = { workDays: 'วันทำงาน', trips: 'จำนวนเที่ยว', tripFee: 'เหมาเที่ยว', wageDays: 'ทำงานทั้งหมด', extra: 'พิเศษ',
    gross: 'รับสุทธิ', tax: 'หัก3%', other: 'หักอื่นๆ', social: 'ประกันสังคม', advance: 'หักเบิกล่วงหน้า', totalDeduct: 'หักสุทธิ' };
  ws.getRow(H).eachCell({ includeEmpty: false }, (c, i) => {
    const t = clean(text(c));
    for (const [k, w] of Object.entries(want)) if (!col[k] && t === w) col[k] = i;
    if (/^งวด/.test(t)) col.period = i;
  });
  if (col.wageDays) col.wage = col.wageDays + 1;
  // คอลัมน์รับสุทธิ / หมายเหตุ อยู่แถวบนสุด (หัวกลุ่ม)
  for (let r = H - 1; r >= 1 && (!col.net || !col.note); r--) {
    ws.getRow(r).eachCell({ includeEmpty: false }, (c, i) => {
      const t = clean(text(c));
      if (t === 'รับสุทธิ' && i > (col.totalDeduct || 0)) col.net = i;
      if (t === 'หมายเหตุ') col.note = i;
    });
  }
  // แถวเลขวัน (1..10)
  const D = H + 1;
  const lastCol = ws.columnCount;
  const styleRows = { head: [H - 1, H], day: D };
  const dayCols = [];
  ws.getRow(D).eachCell({ includeEmpty: false }, (c, i) => { if (/^\d+$/.test(text(c).trim()) && (!col.workDays || i < col.workDays)) dayCols.push(i); });
  dayCols.sort((a, b) => a - b);

  styleHeader(ws, styleRows, lastCol);
  // ชื่องวด + เลขวันตามงวด
  if (col.period) {
    const c = ws.getRow(H).getCell(col.period);
    c.value = text(c).replace(/\d+\s*-\s*\d+/, `${days[0]}-${days[days.length - 1]}`); // แก้เฉพาะช่วงวันที่ ข้อความเดิมคงไว้
  }
  dayCols.forEach((c, i) => { ws.getRow(D).getCell(c).value = days[i] ?? null; });
  // งวด 3 ของเดือนที่มี 31 วัน: วันที่ 31 รวมไว้ในช่องวันที่ 30
  const overflow = days.slice(dayCols.length);
  if (overflow.length && dayCols.length) {
    ws.getRow(D).getCell(dayCols[dayCols.length - 1]).value = `${days[dayCols.length - 1]}-${overflow[overflow.length - 1]}`;
  }

  const employees = entries.map((e) => e.emp);
  const byId = new Map(entries.map((e) => [e.emp.id, e]));
  const used = new Set();
  const num = (v) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Math.round(Number(v) * 100) / 100);

  const fillRow = (rowNo, e) => {
    const row = ws.getRow(rowNo);
    dayCols.forEach((c, i) => {
      let v = e.cells[days[i]];
      if (i === dayCols.length - 1 && overflow.length) {
        const vals = [v, ...overflow.map((d) => e.cells[d])].filter((x) => x != null);
        // ช่องสุดท้ายของงวด 3 (วันที่ 30-31): รวมยอดเงินของทั้งสองวัน
        v = vals.length && vals.every((x) => typeof x === 'number') ? vals.reduce((a, b) => a + b, 0) : vals.length ? vals.join('+') : null;
      }
      row.getCell(c).value = v ?? null;
    });
    const put = (k, v) => { if (col[k]) row.getCell(col[k]).value = v; };
    put('workDays', e.workDays);
    put('trips', num(e.trips));
    put('tripFee', num(e.tripFee));
    put('wageDays', num(e.wageDays));
    put('wage', num(e.wage));
    put('extra', num(e.extra) || null);
    put('gross', num(e.gross));
    put('tax', num(e.tax));
    put('other', num(e.other) || null);
    put('social', num(e.social) || null);
    put('advance', num(e.advance) || null);
    put('totalDeduct', num(e.totalDeduct));
    put('net', num(e.net));
    if (col.note && e.note) row.getCell(col.note).value = e.note;
    styleRow(row, rowNo, lastCol, col, dayCols, hdr.c);
  };

  // เติมตามรายชื่อที่มีอยู่ในแบบฟอร์ม (ไม่แก้ชื่อ/ลำดับเดิม)
  let lastDriverRow = null, lastGeneralRow = null, section = 'driver';
  for (let r = D + 1; r <= ws.rowCount; r++) {
    const label = text(ws.getRow(r).getCell(hdr.c));
    if (!label.trim()) continue;
    if (clean(label).includes('พนักงานทั่วไป')) { section = 'general'; styleSection(ws.getRow(r), lastCol); continue; }
    const emp = empFromLabel(label, employees);
    if (section === 'driver') lastDriverRow = r; else lastGeneralRow = r;
    if (emp && byId.has(emp.id)) { fillRow(r, byId.get(emp.id)); used.add(emp.id); }
  }

  // พนักงานใหม่ที่ยังไม่มีในแบบฟอร์ม: เพิ่มแถวต่อท้ายกลุ่มของตัวเอง (คัดลอกรูปแบบแถวก่อนหน้า)
  const addRow = (afterRow, e, seq) => {
    ws.insertRow(afterRow + 1, [], 'i');
    const row = ws.getRow(afterRow + 1);
    row.getCell(hdr.c - 1).value = seq;
    row.getCell(hdr.c).value = `${e.emp.full_name} (${e.emp.nickname})`;
    fillRow(afterRow + 1, e);
    return afterRow + 1;
  };
  const extras = entries.filter((e) => !used.has(e.emp.id));
  for (const g of ['driver', 'general']) {
    let after = g === 'driver' ? lastDriverRow : lastGeneralRow;
    if (!after) continue;
    let seq = Number(text(ws.getRow(after).getCell(hdr.c - 1))) || 0;
    for (const e of extras.filter((x) => x.group === g)) {
      after = addRow(after, e, ++seq);
      if (g === 'driver' && lastGeneralRow) lastGeneralRow += 1;
    }
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
