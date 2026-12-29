import { createClient } from '@supabase/supabase-js';
import { demoDb, demoSync, demoStatus } from './demo.js';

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

// พนักงาน + ข้อมูลค่าจ้าง (ตาราง employee_pay เห็นเฉพาะคนมีสิทธิ์ · ไม่มีสิทธิ์ = ไม่มีตัวเลขค่าจ้าง)
export const EMP_COLS = 'id, seq, full_name, nickname, aliases, department, truck_plate, plant, active';
export const PAY_COLS = ['trip_rate', 'mix_rate', 'mix_max_queue', 'daily_wage', 'monthly_wage', 'social_security', 'commission_threshold', 'commission_rate'];
export async function fetchEmployees({ activeOnly = false } = {}) {
  let q = sb.from('employees').select(DEMO ? '*' : EMP_COLS).order('seq');
  if (activeOnly) q = q.eq('active', true);
  const { data, error } = await q;
  if (error) throw error;
  if (DEMO) return data;
  const { data: pay } = await sb.from('employee_pay').select('*');
  const by = Object.fromEntries((pay || []).map((p) => [p.employee_id, p]));
  return data.map((e) => ({ ...e, ...(by[e.id] || {}), id: e.id }));
}
// บันทึกพนักงาน: ข้อมูลทั่วไป -> employees, ค่าจ้าง -> employee_pay (ถ้ามีสิทธิ์)
export async function saveEmployee(id, row, withPay) {
  const base = Object.fromEntries(Object.entries(row).filter(([k]) => !PAY_COLS.includes(k)));
  const pay = Object.fromEntries(Object.entries(row).filter(([k]) => PAY_COLS.includes(k)));
  if (DEMO) return id ? sb.from('employees').update(withPay ? row : base).eq('id', id) : sb.from('employees').insert(row);
  let res = id ? await sb.from('employees').update(base).eq('id', id).select('id').single()
    : await sb.from('employees').insert(base).select('id').single();
  if (res.error || !withPay) return res;
  const r2 = await sb.from('employee_pay').upsert({ employee_id: res.data.id, ...pay });
  return r2.error ? r2 : res;
}

// จับคู่ชื่อคนขับในชีต กับพนักงาน
export function matchEmployee(name, employees) {
  const n = String(name || '').replace(/\s/g, '').replace(/^คุณ/, '');
  return employees.find((e) => e.nickname === n || (e.aliases || []).includes(n)) || null;
}

export async function fetchTrips(month) {
  const [from, to] = monthRange(month);
  return fetchTripsRange(from, to);
}

export async function fetchTripsRange(from, to) {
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
  return fetchSalesRange(from, to);
}

export async function fetchSalesRange(from, to) {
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

// ปิดแพล้น (ตาราง plant_closures) — นับเป็นวันหยุดในการคิดค่าแรงเหมือนวันลา
export async function fetchClosuresRange(from, to) {
  const { data, error } = await sb.from('plant_closures').select('*').gte('date', from).lte('date', to).order('date');
  if (error) throw error;
  return data;
}
const closureAsLeave = (c) => ({ id: `pc-${c.id}`, employee_id: c.employee_id, date: c.date, kind: 'full', days: 1, note: 'ปิดแพล้น', closure: true });
export async function fetchLeavesRangeWithClosures(from, to) {
  const [lv, cl] = await Promise.all([fetchLeavesRange(from, to), fetchClosuresRange(from, to)]);
  return [...lv, ...cl.map(closureAsLeave)];
}
export async function fetchLeavesWithClosures(month) {
  const [from, to] = monthRange(month);
  return fetchLeavesRangeWithClosures(from, to);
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

// โยกค่าโหลด (ตาราง load_transfers) · ยังไม่ได้รัน migration = คืนค่าว่าง
export async function fetchTransfers(month) {
  const [from, to] = monthRange(month);
  const { data, error } = await sb.from('load_transfers').select('*').gte('date', from).lte('date', to).order('date');
  return error ? [] : data;
}
export async function addTransfer(row) {
  const { error } = await sb.from('load_transfers').insert(row);
  if (error) throw new Error(error.code === '42P01' || /load_transfers/.test(error.message) ? 'ยังไม่ได้สร้างตารางโยกค่าโหลด (รัน migration-load-transfer.sql)' : error.message);
}
export async function removeTransfer(id) {
  const { error } = await sb.from('load_transfers').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

// โยกงานไปแพล้นอื่น: ปรับแถวงานในตาราง sales + จำการโยกใน job_moves (ซิงก์ครั้งถัดไปยังคงไว้)
// ยังไม่ได้รัน migration-job-moves.sql = แจ้งให้รันก่อน
export async function moveJobPlant(job, toPlant) {
  const orig = job.orig_plant ?? job.plant;
  const msg = (error) => (error.code === '42P01' || error.code === '42703' || /job_moves|orig_plant/.test(error.message)
    ? 'ยังไม่ได้รันการตั้งค่าโยกงาน (รัน migration-job-moves.sql)' : error.message);
  const { error: e1 } = toPlant === orig
    ? await sb.from('job_moves').delete().eq('date', job.date).eq('orig_plant', orig).eq('seq', job.seq)
    : await sb.from('job_moves').upsert({ date: job.date, orig_plant: orig, seq: job.seq, plant: toPlant }, { onConflict: 'date,orig_plant,seq' });
  if (e1) throw new Error(msg(e1));
  const { error: e2 } = await sb.from('sales').update({ plant: toPlant }).eq('id', job.id);
  if (e2) throw new Error(msg(e2));
}

// fetch ไปที่ /api/* พร้อม token ของผู้ใช้ที่ล็อกอินอยู่
export async function authFetch(url, opts = {}) {
  const { data } = DEMO ? { data: {} } : await sb.auth.getSession();
  const headers = { ...(opts.headers || {}), authorization: `Bearer ${data.session?.access_token || ''}` };
  return fetch(url, { ...opts, headers });
}

export async function runSync(body) {
  if (DEMO) return demoSync(body);
  const res = await authFetch('/api/sync', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body || {})
  });
  const json = await res.json().catch(() => ({ error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' }));
  if (!res.ok) throw new Error(json.error || json.message || 'ดึงข้อมูลไม่สำเร็จ');
  return json;
}

// สถานะระบบ (GET /api/status)
export async function fetchStatus() {
  if (DEMO) return demoStatus();
  const t = Date.now();
  try {
    const res = await authFetch('/api/status', { cache: 'no-store' });
    const json = await res.json();
    return { ...json, roundtrip: Date.now() - t };
  } catch {
    return { overall: 'down', offline: true, checked_at: new Date().toISOString(), roundtrip: Date.now() - t,
      web: { state: 'down', message: 'ติดต่อเซิร์ฟเวอร์ไม่ได้ — เช็กอินเทอร์เน็ต' }, database: { state: 'down' }, sources: [], version: {} };
  }
}

// เป้ายอดขายประจำปี (ตาราง targets: year, queue, amount) — มาสเตอร์ตั้งได้คนเดียว
export async function fetchTarget(year) {
  const { data } = await sb.from('targets').select('*').eq('year', year);
  return data?.[0] || null;
}
export async function saveTarget(year, queue, amount) {
  const row = { year, queue: Number(queue) || 0, amount: Number(amount) || 0 };
  const cur = await fetchTarget(year);
  const { error } = cur ? await sb.from('targets').update(row).eq('year', year) : await sb.from('targets').insert(row);
  if (error) throw new Error(error.message);
}

// ---------- สูตรผสม (ตาราง mix_formulas) · ยังไม่ได้รัน migration-mix.sql = แจ้งให้รันก่อน ----------
let demoMixes = [];
const mixMsg = (error) => (error.code === '42P01' || /mix_formulas/.test(error.message)
  ? 'ยังไม่ได้สร้างตารางสูตรผสม (รัน migration-mix.sql)' : error.message);
export async function fetchMixes() {
  if (DEMO) return [...demoMixes].sort((a, b) => a.name.localeCompare(b.name, 'th'));
  const { data, error } = await sb.from('mix_formulas').select('*').order('name');
  if (error) throw new Error(mixMsg(error));
  return data;
}
export async function saveMix(row) {
  const payload = {
    name: row.name, description: row.description || null, product_code: row.product_code || null, slump: row.slump || null,
    age_days: row.age_days === '' ? null : Number(row.age_days), cube_ksc: row.cube_ksc === '' ? null : Number(row.cube_ksc),
    cylinder_ksc: row.cylinder_ksc || null, materials: row.materials, mixer: row.mixer, updated_at: new Date().toISOString()
  };
  if (DEMO) {
    if (row.id) { Object.assign(demoMixes.find((m) => m.id === row.id), payload); return row; }
    const created = { ...payload, id: Date.now() };
    demoMixes.push(created);
    return created;
  }
  const q = row.id
    ? sb.from('mix_formulas').update(payload).eq('id', row.id).select().single()
    : sb.from('mix_formulas').insert(payload).select().single();
  const { data, error } = await q;
  if (error) throw new Error(mixMsg(error));
  return data;
}
export async function deleteMix(id) {
  if (DEMO) { demoMixes = demoMixes.filter((m) => m.id !== id); return; }
  const { error } = await sb.from('mix_formulas').delete().eq('id', id);
  if (error) throw new Error(mixMsg(error));
}
