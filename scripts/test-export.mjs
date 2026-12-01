// สร้างแบบฟอร์มจำลองตามโครงสร้างไฟล์ Sir in_Data.xlsx แล้วทดสอบการเติมข้อมูล
import ExcelJS from 'exceljs';
import assert from 'node:assert/strict';
import { fillTemplate } from '../api/_lib/export.js';
import { buildPayroll } from '../src/lib/payroll.js';

const wb = new ExcelJS.Workbook();
wb.addWorksheet('รายชื่อตามแผนก').getCell('A1').value = 'x';
const ws = wb.addWorksheet('แบบฟอร์มค่าจ้าง');
const r1 = ['เงินเดือนคอนกรีต ประจำเดือน', ...Array(13).fill(null), 'รายรับ', null, null, null, null, 'หักเงิน', null, null, null, null, 'รับสุทธิ', 'หมายเหตุ'];
const r2 = ['ลำดับ', 'รายชื่อ', 'งวดดวันที่ 1-10', ...Array(9).fill(null), 'วันทำงาน', 'จำนวนเที่ยว', 'เหมาเที่ยว', 'ทำงานทั้งหมด', null, 'พิเศษ', 'รับสุทธิ', 'หัก 3%', 'หักอื่นๆ', 'ประกันสังคม', 'หักเบิกล่วงหน้า', 'หักสุทธิ'];
const r3 = [null, 'พนักงานขับ', 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, null, null, null, 'จำนวนวัน', 400];
ws.addRow(r1); ws.addRow(r2); ws.addRow(r3);
ws.mergeCells('A1:N1'); ws.mergeCells('C2:L2'); ws.mergeCells('P2:Q2');
ws.addRow([1, 'นาย นพดล อินทร์นะนิสา (นพ)']).getCell(2).font = { bold: true };
ws.addRow([2, 'นาย สิทธิศักดิ์ การะเวก (มิกซ์)']);
ws.addRow([null, 'พนักงานทั่วไป']);
ws.addRow([1, 'นาย ชูเกียรติ คำแก้ว (อ๊อด)']);
ws.addRow([2, 'นาย ฉัตริน แซ่ลิ้ม (ปาล์ม) ']);
const tpl = Buffer.from(await wb.xlsx.writeBuffer());

const employees = [
  { id: 1, seq: 1, full_name: 'นาย นพดล อินทรนะนิสา', nickname: 'นพ', aliases: [], department: 'พนักงานขับรถ', trip_rate: 90, daily_wage: 400, social_security: 600 },
  { id: 9, seq: 9, full_name: 'นาย สิทธิศักดิ์ การะเวก', nickname: 'มิกซ์', aliases: [], department: 'พนักงานขับรถ', trip_rate: 90, mix_rate: 40, mix_max_queue: 2, daily_wage: 400, social_security: 600 },
  { id: 10, seq: 10, full_name: 'นาย ชูเกียรติ คำแก้ว', nickname: 'ออด', aliases: ['อ๊อด'], department: 'พนักงานโหลด', plant: 2, trip_rate: 10, monthly_wage: 15000, social_security: 600 },
  { id: 12, seq: 12, full_name: 'นาย ฉัตริน แซ่ลิ้ม', nickname: 'ปาล์ม', aliases: [], department: 'พนักงานโกย', plant: 1, daily_wage: 350, social_security: 600 },
  { id: 14, seq: 14, full_name: 'นาย สมชาย ใจดี', nickname: 'ชาย', aliases: [], department: 'พนักงานขับรถ', trip_rate: 90, daily_wage: 400, social_security: 600 }
];
const trips = [
  { date: '2026-11-02', queue: 5, driver_name: 'นพ' }, { date: '2026-11-02', queue: 5, driver_name: 'นพ' },
  { date: '2026-11-04', queue: 1.5, driver_name: 'มิกซ์' }, { date: '2026-11-05', queue: 3, driver_name: 'มิกซ์' },
  { date: '2026-11-03', queue: 4, driver_name: 'ชาย' }
];
const leaves = [{ employee_id: 12, date: '2026-11-07', kind: 'full', days: 1 }, { employee_id: 1, date: '2026-11-09', kind: 'half', days: 0.5 }];
const sales = [{ date: '2026-11-03', plant: 2, drivers: '13.13.8', queue: 10 }, { date: '2026-11-03', plant: 1, drivers: '1.2', queue: 5 }];

const pr = buildPayroll({ month: '2026-11', periodId: 1, employees, trips, leaves, sales });
const out = await fillTemplate(tpl, { month: '2026-11', periodId: 1, ...pr });
const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.load(out);
assert.equal(wb2.worksheets.length, 1);
const s = wb2.worksheets[0];
const v = (a) => s.getCell(a).value;
assert.equal(v('A1'), 'เงินเดือนคอนกรีต ประจำเดือน พฤศจิกายน 2569 งวดที่ 1');
assert.equal(v('B4'), 'นาย นพดล อินทร์นะนิสา (นพ)');      // ชื่อเดิมไม่เปลี่ยน
assert.equal(s.getCell('B4').font.bold, true);              // รูปแบบเดิมอยู่ครบ
assert.equal(v('D4'), 180);  // นพ วันที่ 2 = 2 เที่ยว = 180 บาท
assert.equal(v('K4'), 'ลา½');
assert.equal(v('N4'), 2); assert.equal(v('O4'), 180); assert.equal(v('T4'), 5.4); assert.equal(v('Y4'), 174.6);
assert.equal(v('O5'), 130); // มิกซ์ 40 + 90
// พนักงานใหม่ "ชาย" ถูกเพิ่มต่อท้ายกลุ่มพนักงานขับ
assert.equal(v('B6'), 'นาย สมชาย ใจดี (ชาย)'); assert.equal(v('A6'), 3); assert.equal(v('O6'), 90);
assert.equal(v('B7'), 'พนักงานทั่วไป');
assert.equal(v('E8'), 30); assert.equal(v('N8'), 3); assert.equal(v('O8'), 30); // ออด แพล้น 2 โหลด 3 คัน
assert.equal(v('I9'), 'ลา'); assert.equal(v('C9'), 350); assert.equal(v('M9'), 9); assert.equal(v('Q9'), 3150); assert.equal(v('T9'), 94.5); // ปาล์ม
assert.equal(s.getCell('A1').isMerged, true);
// งวด 3 เดือน 31 วัน
const pr3 = buildPayroll({ month: '2026-12', periodId: 3, employees, trips: [], leaves: [], sales: [] });
const out3 = await fillTemplate(tpl, { month: '2026-12', periodId: 3, ...pr3 });
const w3 = new ExcelJS.Workbook(); await w3.xlsx.load(out3);
assert.equal(w3.worksheets[0].getCell('C3').value, 21); assert.equal(w3.worksheets[0].getCell('L3').value, '30-31');
assert.equal(w3.worksheets[0].getCell('C2').value, 'งวดดวันที่ 21-31');
console.log('export OK');
