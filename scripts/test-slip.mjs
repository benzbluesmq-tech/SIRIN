import assert from 'node:assert/strict';
import { bahtText, slipData } from '../src/lib/slip.js';
import { calcPay, calcLoadPay, calcDailyPay } from '../src/lib/pay.js';

assert.equal(bahtText(0), 'ศูนย์บาทถ้วน');
assert.equal(bahtText(1), 'หนึ่งบาทถ้วน');
assert.equal(bahtText(11), 'สิบเอ็ดบาทถ้วน');
assert.equal(bahtText(21), 'ยี่สิบเอ็ดบาทถ้วน');
assert.equal(bahtText(101), 'หนึ่งร้อยเอ็ดบาทถ้วน');
assert.equal(bahtText(126.1), 'หนึ่งร้อยยี่สิบหกบาทสิบสตางค์');
assert.equal(bahtText(10838.8), 'หนึ่งหมื่นแปดร้อยสามสิบแปดบาทแปดสิบสตางค์');
assert.equal(bahtText(1000001), 'หนึ่งล้านเอ็ดบาทถ้วน');
assert.equal(bahtText(0.5), 'ห้าสิบสตางค์');
assert.equal(bahtText(-30), 'ลบสามสิบบาทถ้วน');

const emp = { full_name: 'นายทดสอบ ระบบ', department: 'พนักงานขับรถ', daily_wage: 400, social_security: 600 };
const trips = [{ date: '2026-11-25', queue: 3 }];
const r = calcPay({ month: '2026-11', periodId: 3, emp, trips, leaves: [] });
const s = slipData({ emp, r, month: '2026-11', periodId: 3 });
assert.deepEqual(s.earn[0], ['ค่าจ้าง (วันทำงาน 30 วัน)', 12000]);
assert.deepEqual(s.earn[1], ['ค่าเที่ยว (1 เที่ยว)', 90]);
assert.deepEqual(s.deduct.slice(0, 2).map((x) => x[0]), ['ประกันสังคม', 'หัก 3%']);
assert.equal(s.totalEarn - s.totalDeduct, r.net);
assert.equal(s.note, 'งวด 3 · 21–30 พ.ย. 2569');

const l = calcLoadPay({ month: '2026-11', periodId: 1, emp: { trip_rate: 10 }, sales: [{ date: '2026-11-02', drivers: '1.2', queue: 3 }], leaves: [] });
const ls = slipData({ emp: { department: 'พนักงานโหลด', plant: 1 }, r: l, month: '2026-11', periodId: 1 });
assert.deepEqual(ls.earn[2], ['ค่าขึ้นของ (2 คัน)', 20]);
assert.equal(ls.earn[1][1], null);
assert.equal(ls.branch, 'แพล้น 1');
assert.equal(ls.net, l.net);

const d = calcDailyPay({ month: '2026-12', periodId: 3, emp: { daily_wage: 350, social_security: 600 }, leaves: [] });
const ds = slipData({ emp: { department: 'พนักงานโกย' }, r: d, month: '2026-12', periodId: 3 });
assert.equal(ds.earn[0][1], 3850);
assert.equal(ds.totalEarn - ds.totalDeduct, d.net);
console.log('slip OK');
