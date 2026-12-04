// ข้อมูลสลิปเงินเดือน จากผลคำนวณค่าจ้าง (pay.js)
import { PERIODS, daysInMonth } from './pay.js';

const NUM = ['ศูนย์', 'หนึ่ง', 'สอง', 'สาม', 'สี่', 'ห้า', 'หก', 'เจ็ด', 'แปด', 'เก้า'];
const UNIT = ['', 'สิบ', 'ร้อย', 'พัน', 'หมื่น', 'แสน'];
const SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

function readInt(n, higher = false) {
  if (n >= 1e6) return readInt(Math.floor(n / 1e6), higher) + 'ล้าน' + (n % 1e6 ? readInt(n % 1e6, true) : '');
  const s = String(n);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const d = Number(s[i]), pos = s.length - 1 - i;
    if (!d) continue;
    if (pos === 0 && d === 1 && (higher || s.length > 1)) out += 'เอ็ด';
    else if (pos === 1 && d === 1) out += 'สิบ';
    else if (pos === 1 && d === 2) out += 'ยี่สิบ';
    else out += NUM[d] + UNIT[pos];
  }
  return out;
}

export function bahtText(value) {
  const total = Math.round(Math.abs(Number(value) || 0) * 100);
  if (!total) return 'ศูนย์บาทถ้วน';
  const baht = Math.floor(total / 100), satang = total % 100;
  return (value < 0 ? 'ลบ' : '') + (baht ? readInt(baht) + 'บาท' : '') + (satang ? readInt(satang) + 'สตางค์' : 'ถ้วน');
}

// r = ผลจาก calcPay (คนขับ) / calcLoadPay (โหลด) / calcDailyPay (โกย)
export function slipData({ emp, r, month, periodId }) {
  const driver = emp.department === 'พนักงานขับรถ';
  const loader = emp.department === 'พนักงานโหลด';
  const hasWage = r.wage > 0;
  const wageLabel = !hasWage ? 'ค่าจ้าง' : r.salaried ? 'ค่าจ้าง (เงินเดือน)' : `ค่าจ้าง (วันทำงาน ${r.workDays} วัน)`;
  const earn = [
    [wageLabel, hasWage ? r.wage : null],
    [driver ? `ค่าเที่ยว (${r.tripCount} เที่ยว)` : 'ค่าเที่ยว', driver ? r.fee : null],
    [loader ? `ค่าขึ้นของ (${r.trucks} คัน)` : 'ค่าขึ้นของ', loader ? r.fee : null],
    ['ค่าล่วงเวลา', null],
    ['เบี้ยเลี้ยง / โบนัส', null],
    ['รายได้อื่น ๆ', null],
    ['', null]
  ];
  const deduct = [
    ['ประกันสังคม', r.social || null], // แถวเดียวกับค่าจ้าง
    ['หัก 3%', r.tax], // แถวเดียวกับค่าเที่ยว
    ['เบิกล่วงหน้า', null],
    ['เงินกู้ / ผ่อนชำระ', null],
    ['ขาดงาน / มาสาย', null],
    ['ค่าเสียหาย', null],
    ['รายการหักอื่น ๆ', null]
  ];
  const sum = (rows) => Math.round(rows.reduce((a, [, v]) => a + (v || 0), 0) * 100) / 100;
  const p = PERIODS.find((x) => x.id === periodId);
  const [y, m] = month.split('-').map(Number);
  return {
    name: emp.full_name || emp.nickname || '',
    position: emp.department || '',
    branch: emp.plant ? `แพล้น ${emp.plant}` : '',
    note: `งวด ${p.id} · ${p.from}–${Math.min(p.to, daysInMonth(month))} ${SHORT[m - 1]} ${y + 543}`,
    earn, deduct,
    totalEarn: sum(earn), totalDeduct: sum(deduct),
    net: r.net
  };
}
