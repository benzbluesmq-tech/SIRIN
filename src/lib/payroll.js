// สรุปค่าจ้างต่อคน ต่องวด สำหรับส่งออกแบบฟอร์มค่าจ้าง
// พนักงานขับ = พนักงานขับรถ · พนักงานทั่วไป = พนักงานโหลด + พนักงานโกย
import { PERIODS, daysInMonth, inPeriod, calcPay, calcLoadPay, calcDailyPay, countTrucks, isSalaried } from './pay.js';

const norm = (s) => String(s || '').replace(/\s/g, '').replace(/^คุณ/, '');
export function matchEmp(name, employees) {
  const n = norm(name);
  return employees.find((e) => norm(e.nickname) === n || (e.aliases || []).map(norm).includes(n)) || null;
}

export function periodDays(month, periodId) {
  const p = PERIODS.find((x) => x.id === periodId);
  const last = Math.min(p.to, daysInMonth(month));
  return Array.from({ length: last - p.from + 1 }, (_, i) => p.from + i);
}

const leaveMark = (l) => (l.closure ? 'ปิด' : l.kind === 'half' ? 'ลา½' : 'ลา');

export function buildPayroll({ month, periodId, employees, trips, leaves, sales, transfers = [], asOf }) {
  const days = periodDays(month, periodId);
  const period = PERIODS.find((x) => x.id === periodId);
  const out = [];
  for (const emp of employees.filter((e) => e.active !== false)) {
    const myLeaves = leaves.filter((l) => l.employee_id === emp.id);
    const periodLeaves = myLeaves.filter((l) => inPeriod(l.date, period));
    const leaveByDay = Object.fromEntries(periodLeaves.map((l) => [Number(l.date.slice(8, 10)), l]));
    const leaveDaysPeriod = periodLeaves.reduce((a, l) => a + Number(l.days), 0);
    const cells = {};
    let row;

    if (emp.department === 'พนักงานขับรถ') {
      const mine = trips.filter((t) => matchEmp(t.driver_name, employees)?.id === emp.id);
      const r = calcPay({ month, periodId, emp, trips: mine, leaves: myLeaves, asOf });
      // ช่องวันที่ = ค่าเที่ยวของวันนั้น (บาท)
      const perDay = Object.fromEntries(r.rows.map((x) => [Number(x.date.slice(8, 10)), x.amount]));
      // ลาครึ่งวันแต่มีเที่ยววิ่ง = "ค่าเที่ยว/ลา½" เช่น 180/ลา½
      for (const d of days) {
        const l = leaveByDay[d];
        cells[d] = l && l.kind === 'half' && perDay[d] ? `${perDay[d]}/ลา½` : l ? leaveMark(l) : perDay[d] || null;
      }
      row = {
        group: 'driver', trips: r.tripCount, tripFee: r.fee,
        wageDays: r.isLast ? r.workDays : null, wage: r.isLast ? r.wage : null,
        tax: r.tax, social: r.social,
        note: r.minTrips ? `ค่าเที่ยวขั้นต่ำ ${r.minTrips} เที่ยว` : ''
      };
    } else if (emp.department === 'พนักงานโหลด') {
      const r = calcLoadPay({ month, periodId, emp, sales, leaves: myLeaves, transfers, employees, asOf });
      // ช่องวันที่ = ค่าโหลดของวันนั้น (บาท) รวมวันที่รับโยกมา
      const perDay = {};
      for (const x of r.rows) { const k = Number(x.date.slice(8, 10)); perDay[k] = (perDay[k] || 0) + x.amount; }
      for (const d of days) cells[d] = leaveByDay[d] ? leaveMark(leaveByDay[d]) : perDay[d] || null;
      row = {
        group: 'general', trips: r.trucks, tripFee: r.fee,
        wageDays: r.isLast && !r.salaried ? r.workDays : null, wage: r.isLast ? r.wage : null,
        tax: r.tax, social: r.social,
        note: [r.salaried ? 'เงินเดือน' : '', r.inCount ? `รับโยกค่าโหลด ${r.inCount} วัน` : '', r.outCount ? `โยกค่าโหลดออก ${r.outCount} วัน` : ''].filter(Boolean).join(' · ')
      };
    } else if (emp.department === 'พนักงานโกย') {
      const r = calcDailyPay({ month, periodId, emp, leaves: myLeaves });
      // ช่องวันที่ = ค่าแรงของวันนั้น (บาท) · ลาครึ่งวันได้ครึ่งหนึ่ง
      const daily = Number(emp.daily_wage ?? 0);
      for (const d of days) {
        const l = leaveByDay[d];
        cells[d] = r.salaried ? (l ? leaveMark(l) : null) : l ? (l.kind === 'half' ? daily / 2 : leaveMark(l)) : daily;
      }
      row = {
        group: 'general', trips: null, tripFee: null,
        wageDays: r.salaried ? null : r.workDays, wage: r.wage || null,
        tax: r.tax, social: r.social,
        note: r.salaried ? 'เงินเดือน' : ''
      };
    } else {
      continue;
    }
    const extra = 0, other = 0, advance = 0;
    const gross = Number(row.tripFee || 0) + Number(row.wage || 0) + extra;
    const totalDeduct = Number(row.tax || 0) + other + Number(row.social || 0) + advance;
    if (leaveDaysPeriod && !isSalaried(emp)) row.note = [row.note, `ลา ${leaveDaysPeriod} วัน`].filter(Boolean).join(' · ');
    out.push({
      emp, cells, workDays: days.length - leaveDaysPeriod, ...row,
      extra, gross, other, advance, totalDeduct, net: gross - totalDeduct
    });
  }
  return { days, entries: out };
}
