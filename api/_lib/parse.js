// แปลงไฟล์ Excel/Google Sheet (แท็บละ 1 คัน) เป็นรายการเที่ยววิ่ง
import * as XLSX from 'xlsx';

const SKIP_SITES = ['จอด', 'หยุด', 'ปิดแพล', 'พ.2 ปิด', 'ซ่อม', 'เปลี่ยนยาง', 'ไปศูนย์'];

// "18/10/26" (ค.ศ. 2 หลัก) หรือ "14/11/69" (พ.ศ. 2 หลัก) หรือ Date จริง -> "YYYY-MM-DD"
// ปีที่ Google Sheets ตีความจากเลข 2 หลักผิด: "14/11/69" -> 1969 หรือ 2069 (ที่จริงคือ พ.ศ. 2569 = ค.ศ. 2026)
function fixYear(y) {
  if (y >= 2000 && y <= 2100 && y % 100 < 50) return y;      // 2026 ปกติ
  if (y > 2400) return y - 543;                                 // พ.ศ. เต็ม
  const yy = y % 100;
  return yy >= 50 ? 2500 + yy - 543 : 2000 + yy;                // 69 -> 2026, 26 -> 2026
}

export function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) {
    return fmt(fixYear(v.getFullYear()), v.getMonth() + 1, v.getDate());
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000); // serial ของ Excel
    return fmt(fixYear(d.getUTCFullYear()), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v ?? '').trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (!m) return null;
  let y = Number(m[3]);
  if (y < 100) y = y >= 50 ? 2500 + y - 543 : 2000 + y; // 69 -> 2569 -> 2026
  else if (y > 2400) y -= 543;
  return fmt(y, Number(m[2]), Number(m[1]));
}

function fmt(y, mo, d) {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const num = (v) => {
  const n = Number(String(v ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
};

// rows = array of arrays (one sheet). คืนค่า trips ของแท็บนั้น
export function parseSheetRows(rows, sheetName) {
  const plateCell = String(rows[0]?.[0] ?? '');
  const plate = (plateCell.match(/\d{2}-\d{4}/) || String(sheetName).match(/\d{2}-\d{4}/) || [sheetName])[0];

  // หาแถวหัวตารางเที่ยววิ่ง
  let h = rows.findIndex((r) => r && r.some((c) => String(c ?? '').includes('สถานที่')));
  if (h < 0) return [];
  const head = rows[h].map((c) => String(c ?? '').trim());
  const sub = (rows[h + 1] || []).map((c) => String(c ?? '').trim());
  const col = {
    date: 0,
    trip: 1,
    mileStart: 2,
    site: head.findIndex((c) => c.includes('สถานที่')),
    queue: Math.max(sub.indexOf('คิว'), head.findIndex((c) => c.includes('คิว'))),
    driver: sub.indexOf('คนขับ'),
    note: head.findIndex((c) => c.includes('หมายเหตุ'))
  };
  if (col.driver < 0) col.driver = col.queue + 1;
  if (col.note < 0) col.note = col.driver + 1;

  const trips = [];
  let curDate = null;
  for (let i = h + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const d = parseDate(r[col.date]);
    if (d) curDate = d;
    else if (String(r[col.date] ?? '').trim()) {
      // เช่น "22-24/10/26" = ช่วงวันหยุด ไม่ใช่เที่ยว
      if (/\d+-\d+\//.test(String(r[col.date]))) continue;
    }
    const tripNo = num(r[col.trip]);
    const queue = num(r[col.queue]);
    const site = String(r[col.site] ?? '').trim();
    const driverRaw = String(r[col.driver] ?? '').trim();
    if (!curDate || !tripNo || !queue || queue <= 0 || !site || !driverRaw || driverRaw === '-') continue;
    if (SKIP_SITES.some((s) => site.startsWith(s))) continue;
    trips.push({
      truck_plate: plate,
      date: curDate,
      trip_no: tripNo,
      mile_start: num(r[col.mileStart]),
      site,
      queue,
      driver_name: driverRaw.split(/\s+/)[0],
      note: String(r[col.note] ?? '').trim() || null
    });
  }
  return trips;
}

// buffer ของไฟล์ xlsx -> { month: 'YYYY-MM', trips }
export function parseWorkbook(buf, forcedMonth = null) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  let all = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
    all = all.concat(parseSheetRows(rows, name));
  }
  // เดือนของไฟล์ = เดือนที่มีเที่ยวมากที่สุด
  const count = {};
  for (const t of all) count[t.date.slice(0, 7)] = (count[t.date.slice(0, 7)] || 0) + 1;
  const month = forcedMonth || Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const seen = new Set();
  const trips = all.filter((t) => {
    if (t.date.slice(0, 7) !== month) return false;
    const k = [t.truck_plate, t.date, t.trip_no, t.mile_start, t.site].join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { month, trips };
}

// ลิงก์ Google Sheet / ไฟล์ Excel บน Drive -> URL ดาวน์โหลด xlsx
export function toDownloadUrl(link) {
  const s = String(link || '').trim();
  let m = s.match(/docs\.google\.com\/spreadsheets\/d\/([\w-]+)/);
  if (m) return `https://docs.google.com/spreadsheets/d/${m[1]}/export?format=xlsx`;
  m = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([\w-]+)/);
  if (m) return `https://drive.google.com/uc?export=download&id=${m[1]}`;
  if (/^https?:\/\/.+\.xlsx?(\?|$)/i.test(s)) return s;
  return null;
}

// ---------- ตารางงาน (ยอดขาย) ----------
const TH_FULL_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม',
  'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

// "ตารางวางงาน สิระชัยคอนกรีต 2 ประจำวันพุธ 4 พฤศจิกายน 69" -> { date, plant }
export function parseSalesHeader(text) {
  const s = String(text || '');
  if (!s.includes('ตารางวางงาน')) return null;
  const m = s.match(new RegExp(`(\\d{1,2})\\s*(${TH_FULL_MONTHS.join('|')})\\s*(\\d{2,4})`));
  if (!m) return null;
  let y = Number(m[3]);
  if (y < 100) y = 2500 + y - 543; else if (y > 2400) y -= 543;
  const plant = /คอนกรีต\s*2/.test(s) ? 2 : 1;
  return { date: fmt(y, TH_FULL_MONTHS.indexOf(m[2]) + 1, Number(m[1])), plant };
}

export const cleanName = (v) => String(v ?? '').replace(/\s+/g, '').replace(/^คุณ/, '');
const lead = (v) => {
  const m = String(v ?? '').replace(/,/g, '').match(/^\s*(-?\d+(\.\d+)?)/);
  return m ? Number(m[1]) : null;
};

export function parseSalesRows(rows) {
  const out = [];
  let cur = null;
  for (const r of rows) {
    if (!r) continue;
    const h = parseSalesHeader(r[0]);
    if (h) { cur = h; continue; }
    if (!cur) continue;
    const seq = num(r[0]);
    const qtyText = String(r[10] ?? '').trim();
    // จำนวนคิวที่เขียนว่า "รอ" (ยังไม่ยืนยันคิว) เก็บไว้ด้วย: คิว = ตัวเลขนำหน้า (ไม่มี = 0)
    const waiting = qtyText.includes('รอ');
    const qty = waiting ? (lead(qtyText) ?? 0) : num(r[10]);
    const site = String(r[2] ?? '').trim();
    // แถวสรุปท้ายตาราง ("6 ล้อ : 4.5.12 / 10 ล้อ : ..." / "คนขับ 6 คน") ไม่ใช่งาน
    if (!site && (/ล[้]?อ\s*:/.test(String(r[7] ?? '')) || /^คนขับ\s*\d+\s*คน/.test(String(r[7] ?? '').trim()))) continue;
    // ไม่ทิ้งงาน: มีลำดับ + (หน้างานหรือชื่อลูกค้า) ก็เก็บ แม้ช่องจำนวนจะว่าง
    if (!seq || (!site && !String(r[7] ?? '').trim()) || qty == null || (!waiting && qty <= 0)) continue;
    const price = lead(r[11]);
    const transport = lead(r[12]) || 0;
    const overtime = lead(r[13]) || 0;
    let total = num(r[14]);
    if (total == null) total = (price || 0) * qty + transport + overtime;
    out.push({
      date: cur.date,
      plant: cur.plant,
      seq,
      time: String(r[1] ?? '').trim() || null,
      site,
      job_type: String(r[3] ?? '').trim() || null,
      pay_type: String(r[4] ?? '').trim() || null,
      pay_method: String(r[5] ?? '').trim() || null,
      pay_status: String(r[6] ?? '').trim() || null,
      customer: String(r[7] ?? '').replace(/\s+/g, ' ').trim() || null,
      phone: String(r[8] ?? '').replace(/\s+/g, ' ').trim() || null,
      strength: String(r[9] ?? '').trim() || null,
      queue: qty,
      queue_note: waiting ? qtyText : null,
      price,
      price_text: String(r[11] ?? '').trim() || null,
      transport,
      overtime,
      total,
      truck_type: String(r[15] ?? '').trim() || null,
      note: String(r[16] ?? '').replace(/\s+/g, ' ').trim() || null,
      salesperson: cleanName(r[17]) || null,
      drivers: String(r[18] ?? '').replace(/\s+/g, ' ').trim() || null
    });
  }
  return out;
}

const majorityMonth = (list) => {
  const count = {};
  for (const t of list) count[t.date.slice(0, 7)] = (count[t.date.slice(0, 7)] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
};

// แยกชนิดไฟล์อัตโนมัติ: ตารางงาน (ยอดขาย) หรือ ไฟล์น้ำมัน (เที่ยววิ่ง)
// ชื่อไฟล์ "น้ำมัน เดือน ธ.ค. 69" / "ตารางงาน ธันวาคม 2569" -> "2026-12" (ไม่เจอ -> null)
const TH_SHORT_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export function monthFromTitle(title) {
  const s = String(title || '').replace(/\s+/g, ' ');
  for (let i = 0; i < 12; i++) {
    for (const name of [TH_FULL_MONTHS[i], TH_SHORT_MONTHS[i], TH_SHORT_MONTHS[i].replace(/\./g, '')]) {
      const esc = name.replace(/\./g, '\\.');
      const m = s.match(new RegExp(`(?:^|[^ก-๙])${esc}\\s*(\\d{2,4})`));
      if (!m) continue;
      let y = Number(m[1]);
      if (y < 100) y = y >= 50 ? 2500 + y - 543 : 2000 + y; else if (y > 2400) y -= 543;
      return `${y}-${String(i + 1).padStart(2, '0')}`;
    }
  }
  return null;
}

export function parseAny(buf, title = '') {
  const forced = monthFromTitle(title);
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  const sheets = wb.SheetNames.map((n) => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '' })]);
  const isSales = sheets.some(([, rows]) => rows.slice(0, 5).some((r) => parseSalesHeader(r?.[0])));
  if (isSales) {
    const all = sheets.flatMap(([, rows]) => parseSalesRows(rows));
    const month = forced || majorityMonth(all);
    return { kind: 'sales', month, rows: all.filter((s) => s.date.slice(0, 7) === month) };
  }
  const { month, trips } = parseWorkbook(buf, forced);
  return { kind: 'trips', month, rows: trips };
}
