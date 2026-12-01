import { createClient } from '@supabase/supabase-js';
import { parseWorkbook, toDownloadUrl } from './parse.js';

export const MAX_MONTHS = 12;

export function db() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  return createClient(url, key, { auth: { persistSession: false } });
}

// ดึงไฟล์ของ source แล้วแทนที่เที่ยววิ่งของ source นั้น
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
    const { month, trips } = parseWorkbook(buf);
    if (!month) throw new Error('ไม่พบข้อมูลเที่ยววิ่งในไฟล์');

    // เดือนนี้มีไฟล์อื่นอยู่แล้ว -> ไฟล์ใหม่แทนที่ไฟล์เก่า
    const { data: same } = await sb.from('sources').select('id').eq('month', month).neq('id', source.id);
    if (same?.length) await sb.from('sources').delete().in('id', same.map((s) => s.id));

    await sb.from('trips').delete().eq('source_id', source.id);
    for (let i = 0; i < trips.length; i += 500) {
      const chunk = trips.slice(i, i + 500).map((t) => ({ ...t, source_id: source.id }));
      const { error } = await sb.from('trips').insert(chunk);
      if (error) throw new Error(error.message);
    }
    const row = { month, status: 'ok', message: null, trip_count: trips.length, last_synced: new Date().toISOString() };
    await sb.from('sources').update(row).eq('id', source.id);
    await enforceRetention(sb);
    return { id: source.id, ...row };
  } catch (e) {
    const row = { status: 'error', message: String(e.message || e), last_synced: new Date().toISOString() };
    await sb.from('sources').update(row).eq('id', source.id);
    return { id: source.id, ...row };
  }
}

// เก็บสูงสุด 12 เดือน — เกินแล้วลบเดือนเก่าที่สุด
export async function enforceRetention(sb) {
  const { data } = await sb.from('sources').select('id, month').order('month', { ascending: false, nullsFirst: false });
  const extra = (data || []).filter((s) => s.month).slice(MAX_MONTHS);
  if (extra.length) await sb.from('sources').delete().in('id', extra.map((s) => s.id));
}

export async function latestSource(sb) {
  const { data, error } = await sb.from('sources').select('*').order('month', { ascending: false, nullsFirst: true }).order('created_at', { ascending: false }).limit(1);
  if (error) throw new Error('ฐานข้อมูล: ' + error.message);
  return data?.[0] || null;
}
