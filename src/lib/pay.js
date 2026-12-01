// กฎค่าเที่ยว / ค่าจ้าง
export const PERIODS = [
  { id: 1, label: 'งวด 1 · 1–10', from: 1, to: 10 },
  { id: 2, label: 'งวด 2 · 11–20', from: 11, to: 20 },
  { id: 3, label: 'งวด 3 · 21–สิ้นเดือน', from: 21, to: 31 }
];
export const TAX_RATE = 0.03;

export const daysInMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

// ค่าเที่ยวต่อ 1 เที่ยว ตามเรทของพนักงาน
export function tripFee(queue, emp) {
  const rate = Number(emp?.trip_rate ?? 90);
  if (emp?.mix_rate != null && emp?.mix_max_queue != null) {
    return Number(queue) <= Number(emp.mix_max_queue) ? Number(emp.mix_rate) : rate;
  }
  return rate;
}

export const dayOf = (date) => Number(date.slice(8, 10));
export const inPeriod = (date, p) => {
  if (!p) return true;
  const d = dayOf(date);
  return d >= p.from && d <= p.to;
};

// trips: ของคนขับคนนี้ในเดือนนี้, leaves: วันลาของคนนี้ในเดือนนี้
export function calcPay({ month, periodId, emp, trips, leaves }) {
  const period = PERIODS.find((p) => p.id === periodId);
  const list = trips.filter((t) => inPeriod(t.date, period));
  const byDate = {};
  for (const t of list) {
    const r = (byDate[t.date] ||= { date: t.date, trips: 0, queue: 0, amount: 0, minTrips: 0 });
    r.trips += 1;
    r.queue += Number(t.queue);
    const fee = tripFee(t.queue, emp);
    r.amount += fee;
    if (fee < Number(emp?.trip_rate ?? 90)) r.minTrips += 1;
  }
  const rows = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
  const fee = rows.reduce((s, r) => s + r.amount, 0);
  const tax = Math.round(fee * TAX_RATE * 100) / 100;
  const leaveDays = leaves.reduce((s, l) => s + Number(l.days), 0);
  const isLast = periodId === 3;
  const workDays = daysInMonth(month) - leaveDays;
  const wage = isLast ? workDays * Number(emp?.daily_wage ?? 400) : 0;
  const social = isLast ? Number(emp?.social_security ?? 600) : 0;
  return {
    rows,
    tripCount: list.length,
    minTrips: rows.reduce((s, r) => s + r.minTrips, 0),
    queue: list.reduce((s, t) => s + Number(t.queue), 0),
    fee, tax, wage, social, leaveDays, workDays, isLast,
    net: fee - tax + wage - social
  };
}
