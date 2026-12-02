// ตรวจผู้ใช้จาก token ที่หน้าเว็บส่งมา (Authorization: Bearer <access_token>)
import { createClient } from '@supabase/supabase-js';

export const URL_ = () => process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;

// client ของเซิร์ฟเวอร์ (service role) — ข้ามสิทธิ์ทุกอย่าง ใช้เฉพาะฝั่งเซิร์ฟเวอร์
export function admin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!URL_() || !key) throw new Error('ยังไม่ได้ตั้งค่า SUPABASE_SERVICE_ROLE_KEY ใน Vercel');
  return createClient(URL_(), key, { auth: { persistSession: false, autoRefreshToken: false } });
}

// client แบบผู้ใช้ทั่วไป (anon) — ใช้ตรวจรหัสผ่าน / ส่งรหัสทางอีเมล
export function anon() {
  return createClient(URL_(), process.env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' } });
}

export const adminEmail = (loginId) => `${String(loginId).toLowerCase()}@admin.sirin.local`;

export function can(profile, key) {
  return !!profile && (profile.role === 'master' || !!profile.perms?.[key]);
}

// คืนค่า { user, profile } หรือส่ง 401/403 แล้วคืน null
export async function requireUser(req, res, need) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) { res.status(401).json({ error: 'กรุณาเข้าสู่ระบบ' }); return null; }
  const sb = admin();
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) { res.status(401).json({ error: 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' }); return null; }
  const { data: profile } = await sb.from('profiles').select('*').eq('id', data.user.id).single();
  if (!profile) { res.status(403).json({ error: 'บัญชีนี้ไม่มีสิทธิ์ใช้งาน' }); return null; }
  if (need === 'master' ? profile.role !== 'master' : need && !can(profile, need)) {
    res.status(403).json({ error: 'ไม่มีสิทธิ์ทำรายการนี้' }); return null;
  }
  return { user: data.user, profile };
}

export function body(req) {
  return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
}

// รหัสผ่านสุ่ม อ่านง่าย (ไม่มี 0/O/1/l)
export function genPassword(n = 8) {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const buf = new Uint32Array(n);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (x) => abc[x % abc.length]).join('');
}

// บันทึกประวัติการใช้งานจากฝั่งเซิร์ฟเวอร์ (ไม่ให้งานหลักล้มถ้าบันทึกไม่สำเร็จ)
export async function logEvent(profile, action, detail = '') {
  try {
    await admin().from('activity_log').insert({
      user_id: profile?.id || null, login_id: profile?.login_id || '—', action, detail: String(detail).slice(0, 500)
    });
  } catch { /* ข้าม */ }
}
