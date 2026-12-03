// GET /api/status -> สถานะของเว็บ, ฐานข้อมูล, ไฟล์ Google Sheet ล่าสุด และเวอร์ชันที่ขึ้นใช้งาน
import { db, latestSources } from './_lib/sync.js';
import { requireUser } from './_lib/auth.js';

const SLOW_MS = 1500;
const STALE_MS = 3 * 60 * 60 * 1000; // ไม่ได้ดึงเกิน 3 ชม. = ข้อมูลอาจไม่อัปเดต

async function timed(fn) {
  const t = Date.now();
  try {
    const value = await fn();
    return { ok: true, ms: Date.now() - t, value };
  } catch (e) {
    return { ok: false, ms: Date.now() - t, error: String(e.message || e) };
  }
}

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try { if (!(await requireUser(req, res, 'master'))) return; } catch (e) { return res.status(500).json({ error: String(e.message || e) }); }
  const started = Date.now();
  const checks = {};

  // ฐานข้อมูล
  let sb = null;
  const dbCheck = await timed(async () => {
    sb = db();
    const { error } = await sb.from('employees').select('id', { head: true, count: 'exact' });
    if (error) throw new Error(error.message);
  });
  checks.database = dbCheck.ok
    ? { state: dbCheck.ms > SLOW_MS ? 'slow' : 'ok', ms: dbCheck.ms }
    : { state: 'down', ms: dbCheck.ms, message: dbCheck.error };

  // ไฟล์ข้อมูลล่าสุดแต่ละชนิด
  checks.sources = [];
  if (sb && dbCheck.ok) {
    const r = await timed(() => latestSources(sb));
    for (const s of r.value || []) {
      const age = s.last_synced ? Date.now() - new Date(s.last_synced).getTime() : null;
      let state = 'ok';
      let message = null;
      if (s.status === 'error') { state = 'down'; message = s.message; }
      else if (!s.trip_count) { state = 'slow'; message = 'ดึงสำเร็จแต่ไม่มีรายการ — ตรวจว่าใส่ลิงก์ไฟล์ถูกไฟล์'; }
      else if (age == null || age > STALE_MS) { state = 'slow'; message = 'ไม่ได้ดึงข้อมูลนานเกิน 3 ชั่วโมง'; }
      checks.sources.push({ id: s.id, kind: s.kind || 'trips', month: s.month, state, message, count: s.trip_count || 0, last_synced: s.last_synced });
    }
  }

  checks.web = { state: 'ok', ms: Date.now() - started };
  checks.version = {
    commit: (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || null,
    message: (process.env.VERCEL_GIT_COMMIT_MESSAGE || '').split('\n')[0] || null,
    env: process.env.VERCEL_ENV || null
  };

  const states = [checks.database.state, ...checks.sources.map((s) => s.state)];
  const overall = states.includes('down') ? 'down' : states.includes('slow') ? 'slow' : 'ok';
  res.status(200).json({ overall, checked_at: new Date().toISOString(), ...checks });
}
