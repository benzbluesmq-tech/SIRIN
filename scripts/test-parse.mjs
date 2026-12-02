// ทดสอบตัวแปลงข้อมูลด้วยแถวตัวอย่างจากแท็บ 83-9977 (พ.ย. 69)
import * as XLSX from 'xlsx';
import { parseSheetRows, parseWorkbook, parseDate, toDownloadUrl } from '../api/_lib/parse.js';
import assert from 'node:assert/strict';

const rows = [
  ['ทะเบียน  83-9977'],
  ['ลำดับ', 'วันที่เติม'],
  ['1', '28/10/26', '13.00', '18500'],
  ['date.', 'ลำดับเที่ยว.', 'ไมล์ก่อนวิ่ง', 'ไมล์หลังวิ่ง', 'กม. ที่วิ่ง', 'สถานที่ / หน้างาน', 'รวม(คิว)', '', 'หมายเหตุ'],
  ['', '', '', '', '', '', 'คิว', 'คนขับ'],
  ['', '', '', '', '', '', '', '', 'เติมน้ำมันวันที่ 28'],
  ['31/10/26', '6', '18707', '18720', '13', 'ดอนบอสโก / คุณโกวิทย์', '2.5', 'มิกซ์'],
  ['1/11/26', '-', '0', '0', '0', 'ปิดแพล้น', '-', '-'],
  ['2/11/26', '7', '18720', '18769', '49', 'โพธาราม / คุณประสิทธิ์ ', '3', 'มิกซ์'],
  ['3/11/26', '8', '18769', '18785', '16', 'หนองอ้อ / คุณอดุลย์', '3', 'ไมค์', 'มิกซ์หยุด'],
  ['', '', '', '', '285', '', '20'],
  ['4/11/26', '1', '18785', '18800', '15', 'หว้าเอน / คุณฤทธิชัย ', '2.5', 'มิกซ์'],
  ['', '6', '18904', '18922', '18', 'หนองปากโลง / คุณสุกฤษฏ์ ', '1.5', 'มิกซ์', '** คิดค่าขนส่ง 350 **'],
  ['7/11/26', '7', '18922', '18981', '59', 'นครปฐม / คุณคณิต ', '2.5', 'นพ มิกซ์ ลา'],
  ['14/11/69', '9', '1', '2', '1', 'บ้านสิงห์ / คุณลักคณา', '6', 'นาจ'],
  ['22-24/11/26', '-', '0', '0', '0', 'หยุด', '0', '-'],
  ['25/11/26', '-', '0', '0', '0', 'จอด', '0', '-']
];

const t = parseSheetRows(rows, '83-9977');
assert.equal(t.length, 7);
assert.equal(t[0].date, '2026-10-31');
assert.equal(t[2].driver_name, 'ไมค์');
assert.equal(t[4].date, '2026-11-04'); // วันที่ว่าง = วันเดียวกับแถวก่อน
assert.equal(t[4].queue, 1.5);
assert.equal(t[5].driver_name, 'นพ');
assert.equal(t[6].date, '2026-11-14'); // ปี พ.ศ. 69
assert.equal(t[0].truck_plate, '83-9977');
assert.equal(parseDate('30/11/69'), '2026-11-30');
// Google Sheets แปลง "14/11/69" เป็นวันที่ปี 1969 / 2069 ในไฟล์ xlsx
assert.equal(parseDate(new Date(1969, 10, 14)), '2026-11-14');
assert.equal(parseDate(new Date(2069, 10, 14)), '2026-11-14');
assert.equal(parseDate(new Date(2026, 10, 14)), '2026-11-14');
assert.equal(parseDate(25521), '2026-11-14'); // serial ของ 14/11/1969

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '83-9977');
const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
const res = parseWorkbook(buf);
assert.equal(res.month, '2026-11');
assert.equal(res.trips.length, 6); // ตัดแถวเดือน ต.ค. ออก

assert.match(toDownloadUrl('https://docs.google.com/spreadsheets/d/1dRo5x_ab/edit?usp=sharing'), /export\?format=xlsx/);
assert.match(toDownloadUrl('https://drive.google.com/file/d/1RZr-x/view'), /uc\?export=download&id=1RZr-x/);
assert.equal(toDownloadUrl('hello'), null);
console.log('parse OK:', res.trips.length, 'trips in', res.month);

// เดือนจากชื่อไฟล์
import { monthFromTitle } from '../api/_lib/parse.js';
assert.equal(monthFromTitle('น้ำมัน เดือน ธ.ค. 69 .xlsx'), '2026-12');
assert.equal(monthFromTitle('น้ำมัน เดือน พ.ย. 69'), '2026-11');
assert.equal(monthFromTitle('ตารางงาน ธันวาคม 2569'), '2026-12');
assert.equal(monthFromTitle('Sir in_Data'), null);
console.log('monthFromTitle ok');
