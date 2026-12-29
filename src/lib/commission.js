// ค่าคอมมิชชั่นพนักงานขาย: คิวรวมทั้งเดือนไม่เกินเกณฑ์ = 0, ส่วนที่เกินจ่ายคิวละ rate
import { workDaysToDate, todayBkk } from './pay.js';

export const DEFAULT_THRESHOLD = 800;
export const DEFAULT_RATE = 10;

export function commission(queue, emp) {
  const th = Number(emp?.commission_threshold ?? DEFAULT_THRESHOLD);
  const rate = Number(emp?.commission_rate ?? DEFAULT_RATE);
  const extra = Math.max(0, Number(queue) - th);
  return { threshold: th, rate, extra, amount: Math.round(extra * rate * 100) / 100 };
}

// ค่าแรงพนักงานขาย (แยกจากคนขับ): เงินเดือน หรือ ค่าแรงรายวัน × (วันในเดือน − วันลา)
export function salesWage({ month, emp, leaves, asOf = todayBkk() }) {
  const leaveDays = leaves.reduce((s, l) => s + Number(l.days), 0);
  if (!emp) return { base: 0, leaveDays, workDays: null, monthly: false, social: 0 };
  const monthly = emp.monthly_wage != null && emp.monthly_wage !== '';
  const workDays = workDaysToDate(month, leaveDays, asOf);
  const base = monthly ? Number(emp.monthly_wage) : workDays * Number(emp.daily_wage ?? 0);
  return { base, leaveDays, workDays, monthly, social: Number(emp.social_security ?? 600) };
}
