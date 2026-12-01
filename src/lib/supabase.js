import { createClient } from '@supabase/supabase-js';
import { demoDb, demoSync } from './demo.js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const DEMO = import.meta.env.VITE_DEMO === '1';
export const configured = DEMO || Boolean(url && key);
export const sb = DEMO ? demoDb : configured ? createClient(url, key) : null;

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
export const monthLabel = (m) => {
  if (!m) return '—';
  const [y, mo] = m.split('-').map(Number);
  return `${TH_MONTHS[mo - 1]} ${y + 543}`;
};
export const dateLabel = (d) => {
  if (!d) return '—';
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${TH_MONTHS[m - 1]} ${String(y + 543).slice(2)}`;
};
export const timeLabel = (t) =>
  t ? new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
export const baht = (n) => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const monthRange = (m) => {
  const [y, mo] = m.split('-').map(Number);
  const last = new Date(y, mo, 0).getDate();
  return [`${m}-01`, `${m}-${String(last).padStart(2, '0')}`];
};

// จับคู่ชื่อคนขับในชีต กับพนักงาน
export function matchEmployee(name, employees) {
  const n = String(name || '').replace(/\s/g, '').replace(/^คุณ/, '');
  return employees.find((e) => e.nickname === n || (e.aliases || []).includes(n)) || null;
}

export async function fetchTrips(month) {
  const [from, to] = monthRange(month);
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from('trips').select('*').gte('date', from).lte('date', to)
      .order('date').order('truck_plate').order('trip_no').range(i, i + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export async function fetchSales(month) {
  const [from, to] = monthRange(month);
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from('sales').select('*').gte('date', from).lte('date', to)
      .order('date').range(i, i + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) break;
  }
  return out;
}

export async function fetchLeavesRange(from, to) {
  const { data, error } = await sb.from('leaves').select('*').gte('date', from).lte('date', to).order('date');
  if (error) throw error;
  return data;
}

export async function fetchLeaves(month) {
  const [from, to] = monthRange(month);
  const { data, error } = await sb.from('leaves').select('*').gte('date', from).lte('date', to).order('date');
  if (error) throw error;
  return data;
}

export async function runSync(body) {
  if (DEMO) return demoSync(body);
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const json = await res.json().catch(() => ({ error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' }));
  if (!res.ok) throw new Error(json.error || json.message || 'ดึงข้อมูลไม่สำเร็จ');
  return json;
}
