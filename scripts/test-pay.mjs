import assert from 'node:assert/strict';
import { calcPay, tripFee } from '../src/lib/pay.js';

const mix = { trip_rate: 90, mix_rate: 40, mix_max_queue: 2, daily_wage: 400, social_security: 600 };
const normal = { trip_rate: 90, daily_wage: 400, social_security: 600 };
assert.equal(tripFee(2, mix), 40);
assert.equal(tripFee(1.5, mix), 40);
assert.equal(tripFee(2.5, mix), 90);
assert.equal(tripFee(2, normal), 90);

const trips = [
  { date: '2026-11-04', queue: 2.5 }, { date: '2026-11-04', queue: 1.5 },
  { date: '2026-11-12', queue: 3 }, { date: '2026-11-25', queue: 2 }
];
const leaves = [{ days: 1 }, { days: 0.5 }];
const p1 = calcPay({ month: '2026-11', periodId: 1, emp: mix, trips, leaves });
assert.equal(p1.fee, 130); assert.equal(p1.tax, 3.9); assert.equal(p1.wage, 0); assert.equal(p1.net, 126.1);
const p3 = calcPay({ month: '2026-11', periodId: 3, emp: mix, trips, leaves });
assert.equal(p3.fee, 40); assert.equal(p3.wage, (30 - 1.5) * 400); assert.equal(p3.social, 600);
assert.equal(p3.net, 40 - 1.2 + 11400 - 600);
console.log('pay OK');

const { countTrucks, calcLoadPay, calcDailyPay } = await import('../src/lib/pay.js');
assert.equal(countTrucks('1,2,6,8,8,12(นพ)'), 6);
assert.equal(countTrucks('1.2.6.8.8.12(นพ)'), 6);
assert.equal(countTrucks('9.1(บอม).1'), 3);
assert.equal(countTrucks('1.3.10.8.1.3.10.8.1.10\n8.1'), 12);
assert.equal(countTrucks('7.10.'), 2);
assert.equal(countTrucks(''), 0);
const ld = calcLoadPay({ month: '2026-11', periodId: 3, emp: { trip_rate: 10, plant: 2, daily_wage: 400, social_security: 600 },
  sales: [{ date: '2026-11-21', plant: 2, drivers: '13.13', queue: 5 }, { date: '2026-11-21', plant: 1, drivers: '1.2', queue: 5 }, { date: '2026-11-05', plant: 2, drivers: '8', queue: 3 }],
  leaves: [{ days: 2 }] });
assert.equal(ld.trucks, 2); assert.equal(ld.fee, 20); assert.equal(ld.wage, 28 * 400); assert.equal(ld.net, 20 - 0.6 + 11200 - 600);
const e = { daily_wage: 350, social_security: 600 };
const d1 = calcDailyPay({ month: '2026-11', periodId: 1, emp: e, leaves: [{ date: '2026-11-04', days: 1 }, { date: '2026-11-15', days: 0.5 }] });
assert.equal(d1.days, 10); assert.equal(d1.workDays, 9); assert.equal(d1.wage, 3150); assert.equal(d1.tax, 94.5); assert.equal(d1.net, 3150 - 94.5);
const d3 = calcDailyPay({ month: '2026-11', periodId: 3, emp: e, leaves: [] });
assert.equal(d3.days, 10); assert.equal(d3.wage, 3500); assert.equal(d3.net, 3500 - 105 - 600);
assert.equal(calcDailyPay({ month: '2026-12', periodId: 3, emp: e, leaves: [] }).days, 11);
console.log('loader/shovel OK');

const sal = { monthly_wage: 12000, social_security: 600, trip_rate: 10 };
assert.equal(calcDailyPay({ month: '2026-11', periodId: 1, emp: sal, leaves: [{ date: '2026-11-02', days: 1 }] }).wage, 0);
assert.equal(calcDailyPay({ month: '2026-11', periodId: 3, emp: sal, leaves: [{ date: '2026-11-22', days: 1 }] }).wage, 12000);
assert.equal(calcLoadPay({ month: '2026-11', periodId: 3, emp: sal, sales: [], leaves: [{ days: 3 }] }).wage, 12000);
console.log('salaried OK');

// โยกค่าโหลด: บิว (แพล้น 1) ลาวันที่ 29 → อ๊อด (แพล้น 2) โหลดแทน
{
  const bew = { id: 1, nickname: 'บิว', department: 'พนักงานโหลด', plant: 1, trip_rate: 10, daily_wage: 350, social_security: 600 };
  const odd = { id: 2, nickname: 'ออด', department: 'พนักงานโหลด', plant: 2, trip_rate: 10, daily_wage: 350, social_security: 600 };
  const employees = [bew, odd];
  const sales = [
    { date: '2026-11-29', plant: 1, queue: 5, drivers: '1.2.6' },
    { date: '2026-11-29', plant: 2, queue: 3, drivers: '7' },
    { date: '2026-11-28', plant: 1, queue: 4, drivers: '1.2' }
  ];
  const leaves = [{ employee_id: 1, date: '2026-11-29', kind: 'full', days: 1 }];
  const before = calcLoadPay({ month: '2026-11', periodId: 3, emp: bew, sales, leaves, employees });
  assert.equal(before.conflicts, 1); assert.equal(before.fee, 50);
  const transfers = [{ id: 9, date: '2026-11-29', plant: 1, from_employee_id: 1, to_employee_id: 2 }];
  const b = calcLoadPay({ month: '2026-11', periodId: 3, emp: bew, sales, leaves, employees, transfers });
  assert.equal(b.conflicts, 0); assert.equal(b.fee, 20); assert.equal(b.trucks, 2); assert.equal(b.outCount, 1);
  const o = calcLoadPay({ month: '2026-11', periodId: 3, emp: odd, sales, leaves: [], employees, transfers });
  assert.equal(o.fee, 10 + 30); assert.equal(o.inCount, 1); assert.equal(o.rows.find((r) => r.inFrom).inFrom, 'บิว');
  const { buildPayroll } = await import('../src/lib/payroll.js');
  const pr = buildPayroll({ month: '2026-11', periodId: 3, employees, trips: [], leaves, sales, transfers });
  const ob = pr.entries.find((e) => e.emp.id === 2);
  assert.equal(ob.cells[29], 40); assert.equal(pr.entries.find((e) => e.emp.id === 1).cells[29], 'ลา');
  console.log('load transfer OK');
}

// ลงทั้งวันลาและปิดแพล้นในวันเดียวกัน = หักรวมไม่เกิน 1 วัน
{
  const { mergeOffDays, calcPay: driverPay, calcLoadPay: loadPay, calcDailyPay: dailyPay } = await import('../src/lib/pay.js');
  const { salesWage } = await import('../src/lib/commission.js');
  const { buildPayroll } = await import('../src/lib/payroll.js');
  const lv = (id, date, half) => ({ id: `${id}-${date}`, employee_id: id, date, kind: half ? 'half' : 'full', days: half ? 0.5 : 1, note: 'ลากิจ' });
  const pc = (id, date) => ({ id: 1, employee_id: id, date });
  const total = (rows) => rows.reduce((s, l) => s + Number(l.days), 0);

  assert.equal(total(mergeOffDays([lv(1, '2026-11-22')], [pc(1, '2026-11-22')])), 1);        // ลาเต็มวัน + ปิด
  assert.equal(total(mergeOffDays([lv(1, '2026-11-22', true)], [pc(1, '2026-11-22')])), 1);  // ลาครึ่งวัน + ปิด
  assert.equal(total(mergeOffDays([], [pc(1, '2026-11-22')])), 1);                           // ปิดอย่างเดียว
  assert.equal(total(mergeOffDays([lv(1, '2026-11-22', true)], [])), 0.5);                   // ลาครึ่งวันอย่างเดียว
  assert.equal(total(mergeOffDays([lv(1, '2026-11-22')], [pc(1, '2026-11-23')])), 2);        // คนละวัน
  assert.equal(total(mergeOffDays([lv(2, '2026-11-22')], [pc(1, '2026-11-22')])), 2);        // คนละคน
  assert.equal(mergeOffDays([lv(1, '2026-11-22')], [pc(1, '2026-11-22')]).filter((l) => l.closure).length, 1); // ยังเห็นว่าปิดแพล้น

  const off = mergeOffDays([lv(1, '2026-11-22')], [pc(1, '2026-11-22')]);
  const base = { month: '2026-11', periodId: 3, leaves: off, asOf: '2026-11-30' };
  const emp = { id: 1, nickname: 'ก', active: true, trip_rate: 0, daily_wage: 400, social_security: 600 };
  assert.equal(driverPay({ ...base, emp, trips: [] }).wage, 29 * 400);
  assert.equal(loadPay({ ...base, emp, sales: [] }).wage, 29 * 400);
  assert.equal(dailyPay({ ...base, emp }).wage, 9 * 400);
  assert.equal(salesWage({ ...base, emp }).base, 29 * 400);
  const x = buildPayroll({ ...base, employees: [{ ...emp, department: 'พนักงานโกย' }], trips: [], sales: [] }).entries[0];
  assert.equal(x.wage, 9 * 400); assert.equal(x.cells[22], 'ปิด');
  console.log('leave + closure OK');
}

// ค่าเที่ยวในหน้าคนขับ
{
  const { driverFee } = await import('../src/lib/pay.js');
  const d = { ...mix, department: 'พนักงานขับรถ' };
  assert.equal(driverFee(2, d), 40); assert.equal(driverFee(3, d), 90);
  assert.equal(driverFee(3, null), null); assert.equal(driverFee(3, { trip_rate: 10, department: 'พนักงานโหลด' }), null);
  assert.equal([1, 2, 3].reduce((s, p) => s + calcPay({ month: '2026-11', periodId: p, emp: d, trips, leaves }).fee, 0), trips.reduce((s, t) => s + driverFee(t.queue, d), 0));
  console.log('driver fee OK');
}

// งวด (วิธีคิด) แยกจากช่วงวันที่ (วันที่นับ)
{
  const { buildPayroll } = await import('../src/lib/payroll.js');
  const { slipData } = await import('../src/lib/slip.js');
  const T = [1, 9, 11, 12, 22, 26].map((d) => ({ date: `2026-11-${String(d).padStart(2, '0')}`, queue: 3, driver_name: 'ก' }));
  const emp = { id: 1, nickname: 'ก', active: true, department: 'พนักงานขับรถ', trip_rate: 90, daily_wage: 400, social_security: 600 };
  const lv = [{ employee_id: 1, date: '2026-11-05', kind: 'full', days: 1 }];
  const base = { month: '2026-11', emp, trips: T, leaves: lv, asOf: '2026-11-30' };
  const one = calcPay({ ...base, periodId: 1, range: { from: 1, to: 12 } });
  assert.equal(one.tripCount, 4); assert.equal(one.wage, 0); assert.equal(one.social, 0); assert.equal(one.net, 360 - 10.8);
  const three = calcPay({ ...base, periodId: 3, range: { from: 13, to: 25 } });
  assert.equal(three.tripCount, 1); assert.equal(three.calDays, 30); assert.equal(three.wage, 29 * 400); assert.equal(three.net, 90 - 2.7 + 11600 - 600);
  assert.deepEqual(calcPay({ ...base, periodId: 3, range: { from: 21, to: 30 } }), calcPay({ ...base, periodId: 3 })); // วันที่ปกติ = เหมือนเดิม
  const x = buildPayroll({ ...base, periodId: 1, range: { from: 1, to: 12 }, employees: [emp], sales: [] });
  assert.equal(x.days.length, 12); assert.equal(x.entries[0].net, one.net);
  assert.equal(slipData({ emp, r: one, month: '2026-11', periodId: 1, range: { from: 1, to: 12 } }).note, 'งวด 1 · 1–12 พ.ย. 2569');
  assert.equal(calcDailyPay({ month: '2026-11', periodId: 1, emp, leaves: lv, range: { from: 1, to: 12 } }).workDays, 11);
  console.log('period + dates OK');
}
