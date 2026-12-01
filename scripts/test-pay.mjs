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
