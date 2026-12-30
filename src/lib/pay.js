// กฎค่าเที่ยว / ค่าจ้าง
export const PERIODS = [
  { id: 1, label: 'งวด 1 · 1–10', from: 1, to: 10 },
  { id: 2, label: 'งวด 2 · 11–20', from: 11, to: 20 },
  { id: 3, label: 'งวด 3 · 21–สิ้นเดือน', from: 21, to: 31 }
];
export const TAX_RATE = 0.03;

// งวด = วิธีคิดเงิน (งวด 3 มีค่าแรง หักวันลา หักประกันสังคม) · ช่วงวันที่ = วันที่นับเที่ยว/ค่าโหลด
// range { from, to } เป็นเลขวันในเดือน · ไม่ระบุ = วันที่ปกติของงวดนั้น
export function periodOf(periodId, range, month) {
  const p = PERIODS.find((x) => x.id === periodId);
  const last = month ? daysInMonth(month) : 31;
  return { ...p, from: range?.from ?? p.from, to: Math.min(range?.to ?? p.to, last) };
}

// มีเงินเดือน = ไม่หักค่าแรงเมื่อลา
export const isSalaried = (emp) => emp?.monthly_wage != null && emp.monthly_wage !== '';

export const daysInMonth = (month) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
};

// วันที่วันนี้ตามเวลาไทย (YYYY-MM-DD)
export const todayBkk = () => new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10);

// วันทำงานตามปฏิทิน นับถึงวันที่ดึงข้อมูล (asOf) แล้วหักวันลา/ปิดแพล้นทั้งเดือน (รวมที่บันทึกล่วงหน้า)
export function calendarDaysToDate(month, asOf = todayBkk()) {
  const last = daysInMonth(month);
  return asOf < `${month}-01` ? 0 : asOf > `${month}-${String(last).padStart(2, '0')}` ? last : Number(asOf.slice(8, 10));
}
export function workDaysToDate(month, leaveDays, asOf = todayBkk()) {
  return Math.max(0, calendarDaysToDate(month, asOf) - leaveDays);
}

// รวมวันลา + ปิดแพล้น เป็นวันหยุดชุดเดียวสำหรับคิดค่าแรง
// คนเดียวกัน วันเดียวกัน หักรวมไม่เกิน 1 วัน: ลาเต็มวัน + ปิด = 1, ลาครึ่งวัน + ปิด = 0.5 + 0.5
export function mergeOffDays(leaves, closures) {
  const taken = {};
  for (const l of leaves) {
    const k = `${l.employee_id}|${l.date}`;
    taken[k] = (taken[k] || 0) + Number(l.days);
  }
  return [...leaves, ...closures.map((c) => ({
    id: `pc-${c.id}`, employee_id: c.employee_id, date: c.date, kind: 'full', note: 'ปิดแพล้น', closure: true,
    days: Math.max(0, 1 - (taken[`${c.employee_id}|${c.date}`] || 0))
  }))];
}

// ค่าเที่ยวต่อ 1 เที่ยว ตามเรทของพนักงาน
export function tripFee(queue, emp) {
  const rate = Number(emp?.trip_rate ?? 90);
  if (emp?.mix_rate != null && emp?.mix_max_queue != null) {
    return Number(queue) <= Number(emp.mix_max_queue) ? Number(emp.mix_rate) : rate;
  }
  return rate;
}

// ค่าเที่ยวของคนขับ (ก่อนหัก 3%) · ชื่อไม่ตรงกับพนักงานขับรถ = null (ยังไม่ถูกคิดเงิน)
export const driverFee = (queue, emp) => (emp?.department === 'พนักงานขับรถ' ? tripFee(queue, emp) : null);

export const dayOf = (date) => Number(date.slice(8, 10));
export const inPeriod = (date, p) => {
  if (!p) return true;
  const d = dayOf(date);
  return d >= p.from && d <= p.to;
};

// trips: ของคนขับคนนี้ในเดือนนี้, leaves: วันลาของคนนี้ในเดือนนี้
export function calcPay({ month, periodId, emp, trips, leaves, range, asOf = todayBkk() }) {
  const period = periodOf(periodId, range, month);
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
  // วันที่มีเที่ยววิ่งแต่ลงลาครึ่งวันในระบบลา → ไฮไลต์ + หมายเหตุ
  const halfBy = Object.fromEntries(leaves.filter((l) => l.kind === 'half').map((l) => [l.date, l]));
  const rows = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date)).map((r) => {
    const h = halfBy[r.date];
    return h ? { ...r, halfLeave: true, remark: `ลาครึ่งวัน${h.note ? ` · ${h.note}` : ''}` } : r;
  });
  const fee = rows.reduce((s, r) => s + r.amount, 0);
  const tax = Math.round(fee * TAX_RATE * 100) / 100;
  const leaveDays = leaves.reduce((s, l) => s + Number(l.days), 0);
  const halfRuns = rows.filter((r) => r.halfLeave).length;
  const isLast = periodId === 3;
  const workDays = workDaysToDate(month, leaveDays, asOf);
  const wage = isLast ? workDays * Number(emp?.daily_wage ?? 400) : 0;
  const social = isLast ? Number(emp?.social_security ?? 600) : 0;
  return {
    rows,
    tripCount: list.length,
    minTrips: rows.reduce((s, r) => s + r.minTrips, 0),
    queue: list.reduce((s, t) => s + Number(t.queue), 0),
    fee, tax, wage, social, leaveDays, workDays, isLast, halfRuns, calDays: calendarDaysToDate(month, asOf),
    net: fee - tax + wage - social
  };
}

// ---------- พนักงานโหลด ----------
// นับคันจากช่องคนขับในไฟล์ตารางงาน: ทุกเลขเบอร์รถนับเป็น 1 คัน (ชื่อในวงเล็บไม่นับ)
// "1.2.6.8.8.12(นพ)" -> 6
export function countTrucks(str) {
  return (String(str || '').replace(/\([^)]*\)/g, ' ').match(/\d+/g) || []).length;
}

// transfers: รายการโยกค่าโหลด (load_transfers) ของเดือนนี้ · employees: ใช้แสดงชื่อ
// แถว = 1 วัน (ค่าโหลดของตัวเอง) หรือ วันที่รับโยกมาจากคนอื่น
// leave = วันนั้นลา (ยังไม่โยก) → ให้หน้าเว็บไฮไลต์ไว้แก้
export function calcLoadPay({ month, periodId, emp, sales, leaves, transfers = [], employees = [], range, asOf = todayBkk() }) {
  const period = periodOf(periodId, range, month);
  const rate = Number(emp?.trip_rate ?? 10);
  const nick = (id) => employees.find((e) => e.id === id)?.nickname || '—';
  const leaveBy = Object.fromEntries(leaves.map((l) => [l.date, l]));
  const inPlant = (s, plant) => plant == null || plant === '' || Number(s.plant) === Number(plant);
  const sumDay = (date, plant) => {
    const r = { trucks: 0, queue: 0, jobs: 0 };
    for (const s of sales) {
      if (s.date !== date || !inPlant(s, plant)) continue;
      r.trucks += countTrucks(s.drivers); r.queue += Number(s.queue); r.jobs += 1;
    }
    return r;
  };
  const rows = [];
  const dates = [...new Set(sales.filter((s) => inPlant(s, emp?.plant) && inPeriod(s.date, period)).map((s) => s.date))];
  for (const date of dates) {
    const d = sumDay(date, emp?.plant);
    const out = transfers.find((t) => t.from_employee_id === emp?.id && t.date === date);
    const gross = d.trucks * rate;
    // amount ว่าง = โยกทั้งวัน · ระบุจำนวนเงิน = โยกบางส่วน (ไม่เกินค่าโหลดวันนั้น)
    const moved = out ? Math.min(gross, out.amount == null ? gross : Number(out.amount)) : 0;
    rows.push({
      key: date, date, ...d, gross,
      amount: gross - moved, moved,
      leave: leaveBy[date] || null,
      transferId: out?.id ?? null, outTo: out ? nick(out.to_employee_id) : null,
      partial: !!out && moved < gross
    });
  }
  for (const t of transfers.filter((x) => x.to_employee_id === emp?.id && inPeriod(x.date, period))) {
    const d = sumDay(t.date, t.plant);
    const gross = d.trucks * rate;
    const got = Math.min(gross, t.amount == null ? gross : Number(t.amount));
    rows.push({
      key: `${t.date}-in-${t.id}`, date: t.date, ...d, gross, amount: got, moved: got, partial: got < gross,
      leave: leaveBy[t.date] || null, transferId: t.id, inFrom: nick(t.from_employee_id), inPlant: t.plant
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date) || (a.inFrom ? 1 : 0) - (b.inFrom ? 1 : 0));
  const fee = rows.reduce((a, r) => a + r.amount, 0);
  const tax = Math.round(fee * TAX_RATE * 100) / 100;
  const leaveDays = leaves.reduce((a, l) => a + Number(l.days), 0);
  const isLast = periodId === 3;
  const workDays = workDaysToDate(month, leaveDays, asOf);
  const salaried = isSalaried(emp);
  const wage = !isLast ? 0 : salaried ? Number(emp.monthly_wage) : workDays * Number(emp?.daily_wage ?? 0);
  const social = isLast ? Number(emp?.social_security ?? 600) : 0;
  return {
    rows, rate, fee, tax, wage, social, leaveDays, workDays, isLast, salaried, calDays: calendarDaysToDate(month, asOf),
    // จำนวนคัน = เงินที่ได้ ÷ เรท (โยกบางส่วนอาจเป็นเศษคัน)
    trucks: rate ? Math.round((fee / rate) * 10) / 10 : 0,
    conflicts: rows.filter((r) => r.leave && !r.outTo && !r.inFrom).length,
    outCount: rows.filter((r) => r.outTo).length,
    inCount: rows.filter((r) => r.inFrom).length,
    net: fee - tax + wage - social
  };
}

// ---------- พนักงานโกย ----------
// แยก 3 งวด: ค่าแรงรายวัน × (วันในงวด − วันลาในงวด), หัก 3% จากค่าแรง, งวด 3 หักประกันสังคม
export function calcDailyPay({ month, periodId, emp, leaves, range }) {
  const period = periodOf(periodId, range, month);
  const days = period.to - period.from + 1;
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
