import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { parseSalesHeader, parseSalesRows, parseAny } from '../api/_lib/parse.js';

assert.deepEqual(parseSalesHeader('ตารางวางงาน สิระชัยคอนกรีต 2 ประจำวันพุธ 4 พฤศจิกายน 69'), { date: '2026-11-04', plant: 2 });
assert.deepEqual(parseSalesHeader('ตารางวางงาน สิระชัยคอนกรีต ประจำวันพุธ 4 พฤศจิกายน 69'), { date: '2026-11-04', plant: 1 });

const H = ['ลำดับ', 'เวลา ', 'หน้างาน', '', 'สด/เครดิต'];
const rows = [
  ['ตารางวางงาน สิระชัยคอนกรีต ประจำวันพุธ 4 พฤศจิกายน 69'], H, ['', '', 'ที่อยู่หน้างาน'],
  ['1', '11.00', 'ไซ้งานหนองอ้อ', 'เทพื้น ', 'เงินสด', 'โอน', 'โอนแล้ว', 'คุณสุพรรคพงษ์  อินสีอ่อน', 'x', '210', '5', '1,920', '0', '0', '9,600', '10 ล้อ', '2 ราง ', 'วาสนา', '9', '*', 'ok'],
  ['4', '14.30', 'ไซ้งานหัวหยาง', 'เทฟุตติ้ง', 'เงินสด', 'โอน', 'รอโอน', 'บริษัท จงเจี้ยน', 'x', '280', '15', '1850 รวมvat', '0', '0', '27,750', '10 ล้อ', '', 'คุณนอร์ท', '7.9.7', '*', 'ok'],
  ['5'],
  ['7', '', '', '', '', '', '', '6 ล้อ : 4.5.12', '', '', '34.5', 'คิว', 'รวม', '', '63,575'],
  ['ตารางวางงาน สิระชัยคอนกรีต 2 ประจำวันพุธ 4 พฤศจิกายน 69'], H,
  ['2', '13.00', 'ไซ้งานแถวแพล้น', 'เทพื้น ', 'เงินสด', 'หน้างาน', 'ชำระแล้ว', 'คุณภัทรเดช', 'x', '240', '1', '1,950', '200', '0', '2,150', '6 ล้อ', '', 'คุณนอร์ท', '13'],
  ['', '15.00', 'ไซ้งานหนองปากโลง', 'เทเข็มเจาะ', 'เงินสด', 'โอน', '', 'คุณณัฎฐ์', 'x', '280', '5 รอ', '1,840', '0', '0', '#VALUE!', '10 ล้อ', '', 'วาสนา']
];
const s = parseSalesRows(rows);
assert.equal(s.length, 3);
assert.equal(s[0].salesperson, 'วาสนา');
assert.equal(s[1].salesperson, 'นอร์ท');
assert.equal(s[1].price, 1850);
assert.equal(s[1].total, 27750);
assert.equal(s[2].plant, 2);
assert.equal(s[2].transport, 200);

const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'พุธ 4');
const res = parseAny(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
assert.equal(res.kind, 'sales'); assert.equal(res.month, '2026-11'); assert.equal(res.rows.length, 3);
console.log('sales parse OK');

const { commission, salesWage } = await import('../src/lib/commission.js');
assert.equal(commission(800, {}).amount, 0);
assert.equal(commission(750, {}).amount, 0);
assert.equal(commission(801, {}).amount, 10);
assert.equal(commission(925.5, {}).amount, 1255);
assert.equal(commission(900, { commission_threshold: 500, commission_rate: 5 }).amount, 2000);
assert.equal(salesWage({ month: '2026-11', emp: { monthly_wage: 15000, social_security: 600 }, leaves: [{ days: 1 }] }).base, 15000);
assert.equal(salesWage({ month: '2026-11', emp: { daily_wage: 400 }, leaves: [{ days: 1 }] }).base, 29 * 400);
console.log('commission OK');
