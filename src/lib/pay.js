// กฎค่าเที่ยว / ค่าจ้าง
export const PERIODS = [
  { id: 1, label: 'งวด 1 · 1–10', from: 1, to: 10 },
  { id: 2, label: 'งวด 2 · 11–20', from: 11, to: 20 },
  { id: 3, label: 'งวด 3 · 21–สิ้นเดือน', from: 21, to: 31 }
];
export const TAX_RATE = 0.03;

// มีเงินเดือน = ไม่หักค่าแรงเมื่อลา
export const isSalaried = (emp) => emp?.monthly_wage != null && emp.monthly_wage !== '';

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

// ---------- พนักงานโหลด ----------
// นับคันจากช่องคนขับในไฟล์ตารางงาน: ทุกเลขเบอร์รถนับเป็น 1 คัน (ชื่อในวงเล็บไม่นับ)
// "1.2.6.8.8.12(นพ)" -> 6
export function countTrucks(str) {
  return (String(str || '').replace(/\([^)]*\)/g, ' ').match(/\d+/g) || []).length;
}

export function calcLoadPay({ month, periodId, emp, sales, leaves }) {
  const period = PERIODS.find((p) => p.id === periodId);
  const rate = Number(emp?.trip_rate ?? 10);
  const list = sales.filter((s) => (!emp?.plant || Number(s.plant) === Number(emp.plant)) && inPeriod(s.date, period));
  const byDate = {};
  for (const s of list) {
    const r = (byDate[s.date] ||= { date: s.date, trucks: 0, queue: 0, jobs: 0, amount: 0 });
    const n = countTrucks(s.drivers);
    r.trucks += n; r.queue += Number(s.queue); r.jobs += 1; r.amount += n * rate;
  }
  const rows = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
  const fee = rows.reduce((a, r) => a + r.amount, 0);
  const tax = Math.round(fee * TAX_RATE * 100) / 100;
  const leaveDays = leaves.reduce((a, l) => a + Number(l.days), 0);
  const isLast = periodId === 3;
  const workDays = daysInMonth(month) - leaveDays;
  const salaried = isSalaried(emp);
  const wage = !isLast ? 0 : salaried ? Number(emp.monthly_wage) : workDays * Number(emp?.daily_wage ?? 0);
  const social = isLast ? Number(emp?.social_security ?? 600) : 0;
  return {
    rows, rate, fee, tax, wage, social, leaveDays, workDays, isLast, salaried,
    trucks: rows.reduce((a, r) => a + r.trucks, 0),
    net: fee - tax + wage - social
  };
}

// ---------- พนักงานโกย ----------
// แยก 3 งวด: ค่าแรงรายวัน × (วันในงวด − วันลาในงวด), หัก 3% จากค่าแรง, งวด 3 หักประกันสังคม
export function calcDailyPay({ month, periodId, emp, leaves }) {
  const period = PERIODS.find((p) => p.id === periodId);
  const last = daysInMonth(month);
  const days = Math.min(period.to, last) - period.from + 1;
  const mine = leaves.filter((l) => inPeriod(l.date, period));
  const leaveDays = mine.reduce((a, l) => a + Number(l.days), 0);
  const workDays = days - leaveDays;
  const isLast = periodId === 3;
  // มีเงินเดือน: จ่ายเต็มในงวด 3 ไม่หักวันลา / รายวัน: จ่ายตามวันทำงานในแต่ละงวด
  const salaried = isSalaried(emp);
  const wage = salaried ? (isLast ? Number(emp.monthly_wage) : 0) : workDays * Number(emp?.daily_wage ?? 0);
  const tax = Math.round(wage * TAX_RATE * 100) / 100;
  const social = isLast ? Number(emp?.social_security ?? 600) : 0;
  return { days, leaveDays, workDays, wage, tax, social, isLast, salaried, leaves: mine, net: wage - tax - social };
}
