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
const dp = calcDailyPay({ month: '2026-11', emp: { daily_wage: 350, social_security: 600 }, leaves: [] });
assert.equal(dp.wage, 30 * 350); assert.equal(dp.net, 10500 - 600);
console.log('loader/shovel OK');
