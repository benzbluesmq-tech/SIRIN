import { createClient } from '@supabase/supabase-js';
import { parseAny, toDownloadUrl } from './parse.js';

export const MAX_FILES = 30;
const TABLE = { trips: 'trips', sales: 'sales' };

export function db() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false } });
}

// ชื่อไฟล์จาก Content-Disposition (Google ส่งชื่อชีตมาด้วย) ใช้หาเดือนของไฟล์
function fileName(cd) {
  const s = String(cd || '');
  const star = s.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* ใช้แบบธรรมดา */ } }
  return s.match(/filename="?([^";]+)"?/i)?.[1] || '';
}

// ดึงไฟล์ของ source (ไฟล์น้ำมัน = เที่ยววิ่ง, ตารางงาน = ยอดขาย) แล้วแทนที่ข้อมูลของ source นั้น
export async function syncSource(sb, source) {
  const url = toDownloadUrl(source.link);
  try {
    if (!url) throw new Error('ลิงก์ไม่ถูกต้อง');
    const res = await fetch(url, { redirect: 'follow' });
    const type = res.headers.get('content-type') || '';
    if (!res.ok || type.includes('text/html')) {
      throw new Error('เปิดไฟล์ไม่ได้ — ตั้งแชร์เป็น "ทุกคนที่มีลิงก์ดูได้"');
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const { kind, month, rows } = parseAny(buf, fileName(res.headers.get('content-disposition')));
    if (!month) throw new Error('ไม่พบข้อมูลในไฟล์ (ต้องเป็นไฟล์น้ำมันหรือไฟล์ตารางงาน)');

    // เดือนเดียวกัน ชนิดเดียวกัน -> ไฟล์ใหม่แทนที่ไฟล์เก่า
    const { data: same } = await sb.from('sources').select('id').eq('month', month).eq('kind', kind).neq('id', source.id);
    if (same?.length) await sb.from('sources').delete().in('id', same.map((s) => s.id));

    const table = TABLE[kind];
    const moved = kind === 'sales' ? await applyJobMoves(sb, rows) : rows;
    for (const t of Object.values(TABLE)) await sb.from(t).delete().eq('source_id', source.id);
    for (let i = 0; i < moved.length; i += 500) {
      const chunk = moved.slice(i, i + 500).map((t) => ({ ...t, source_id: source.id }));
      const { error } = await sb.from(table).insert(chunk);
      if (error) throw new Error(error.message);
    }
    const row = { kind, month, status: 'ok', message: null, trip_count: rows.length, last_synced: new Date().toISOString() };
    const { error } = await sb.from('sources').update(row).eq('id', source.id);
    if (error) throw new Error(error.message);
    await enforceRetention(sb);
    return { id: source.id, ...row };
  } catch (e) {
    const row = { status: 'error', message: String(e.message || e), last_synced: new Date().toISOString() };
    await sb.from('sources').update(row).eq('id', source.id);
    return { id: source.id, ...row };
  }
}

// การโยกงานระหว่างแพล้น: จำแพล้นเดิมจากไฟล์ (orig_plant) แล้วใช้ job_moves ตั้งแพล้นใหม่ทุกครั้งที่ซิงก์
// ยังไม่ได้รัน migration-job-moves.sql = ไม่โยก (ซิงก์ได้ตามปกติ)
export async function applyJobMoves(sb, rows) {
  const { data: moves, error } = await sb.from('job_moves').select('date, orig_plant, seq, plant');
  const map = new Map();
  if (!error) for (const m of moves || []) map.set(`${m.date}|${m.orig_plant}|${m.seq}`, m.plant);
  // คอลัมน์ orig_plant มาพร้อม migration: ถ้ายังไม่รันจะไม่ส่งคอลัมน์นี้ไป
  if (error) return rows;
  return rows.map((t) => ({
    ...t,
    orig_plant: t.plant,
    plant: map.get(`${t.date}|${t.plant}|${t.seq}`) ?? t.plant
  }));
}

// เก็บสูงสุด 30 ไฟล์ (รวมทุกชนิด) — เกินแล้วลบไฟล์เดือนเก่าที่สุดก่อน
export async function enforceRetention(sb) {
  const { data } = await sb.from('sources').select('id, month, created_at')
    .order('month', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false });
  const extra = (data || []).slice(MAX_FILES);
  if (extra.length) await sb.from('sources').delete().in('id', extra.map((s) => s.id));
}

// ไฟล์เดือนล่าสุดของแต่ละชนิด (ใช้ดึงอัตโนมัติ)
export async function latestSources(sb) {
  const { data, error } = await sb.from('sources').select('*').order('month', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false });
  if (error) throw new Error('ฐานข้อมูล: ' + error.message);
  const seen = new Set();
  return (data || []).filter((s) => {
    const k = s.kind || 'trips';
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
