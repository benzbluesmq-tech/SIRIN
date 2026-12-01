// แปลงไฟล์ Excel/Google Sheet (แท็บละ 1 คัน) เป็นรายการเที่ยววิ่ง
import * as XLSX from 'xlsx';

const SKIP_SITES = ['จอด', 'หยุด', 'ปิดแพล', 'พ.2 ปิด', 'ซ่อม', 'เปลี่ยนยาง', 'ไปศูนย์'];

// "18/10/26" (ค.ศ. 2 หลัก) หรือ "14/11/69" (พ.ศ. 2 หลัก) หรือ Date จริง -> "YYYY-MM-DD"
export function parseDate(v) {
  if (v instanceof Date && !isNaN(v)) {
    return v.toISOString().slice(0, 10);
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = XLSX.SSF.parse_date_code(v);
    if (d) return fmt(d.y, d.m, d.d);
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
export function parseWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: true });
  let all = [];
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
    all = all.concat(parseSheetRows(rows, name));
  }
  // เดือนของไฟล์ = เดือนที่มีเที่ยวมากที่สุด
  const count = {};
  for (const t of all) count[t.date.slice(0, 7)] = (count[t.date.slice(0, 7)] || 0) + 1;
  const month = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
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
