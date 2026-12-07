// รายงานประจำวันจากอีเมล
// Google Apps Script ในบัญชี Gmail ส่งไฟล์ PDF มาที่นี่ (ทุกวัน 20:00 น. หรือกด "ดึงตอนนี้")
// เก็บไฟล์ใน Supabase Storage เท่านั้น ไม่นำเข้าตารางข้อมูลอื่น
//
// POST + x-push-secret  { action: 'has',  ids }                          -> { have: [ids ที่ครบแล้ว] }
// POST + x-push-secret  { action: 'file', message_id, no, name, data, ... } -> บันทึกไฟล์ 1 ไฟล์
// POST + x-push-secret  { action: 'done', message_id, count, ... }          -> ทำเครื่องหมายว่าครบ
// GET  (มาสเตอร์)  -> รายการรายงานพร้อมลิงก์ PDF
// POST (มาสเตอร์)  -> สั่ง Apps Script ดึงอีเมลตอนนี้
import { admin, requireUser, logEvent, body as readBody } from './_lib/auth.js';

const BUCKET = 'daily-reports';

async function upsertMeta(sb, b, patch) {
  const { data: row } = await sb.from('daily_reports').select('*').eq('message_id', b.message_id).maybeSingle();
  const base = row || {
    message_id: b.message_id,
    report_date: b.report_date,
    sender: String(b.sender || '').slice(0, 300),
    subject: String(b.subject || '').slice(0, 300),
    files: []
  };
  const next = { ...base, ...patch(base) };
  const { error } = await sb.from('daily_reports').upsert(next);
  if (error) throw error;
}

async function fromScript(req, res, b) {
  const sb = admin();
  if (b.action === 'has') {
    const ids = (b.ids || []).map(String).slice(0, 200);
    if (!ids.length) return res.json({ have: [] });
    const { data } = await sb.from('daily_reports').select('message_id').in('message_id', ids).eq('complete', true);
    return res.json({ have: (data || []).map((r) => r.message_id) });
  }
  if (!/^[0-9a-f]{8,32}$/i.test(String(b.message_id || '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(b.report_date || ''))) {
    return res.status(400).json({ error: 'bad message' });
  }
  if (b.action === 'file') {
    const no = Number(b.no) || 99;
    const buf = Buffer.from(String(b.data || ''), 'base64');
    if (buf.subarray(0, 4).toString() !== '%PDF') return res.status(400).json({ error: 'not a pdf' });
    const path = `${b.message_id}/${no}.pdf`;
    const up = await sb.storage.from(BUCKET).upload(path, buf, { contentType: 'application/pdf', upsert: true });
    if (up.error) throw up.error;
    const file = { no, name: String(b.name || `${no}.pdf`).slice(0, 200), path };
    await upsertMeta(sb, b, (r) => ({ files: [...(r.files || []).filter((f) => f.no !== no), file].sort((x, y) => x.no - y.no) }));
    return res.json({ ok: true });
  }
  if (b.action === 'done') {
    await upsertMeta(sb, b, (r) => ({ complete: (r.files || []).length >= Number(b.count || 0) }));
    return res.json({ ok: true });
  }
  return res.status(400).json({ error: 'unknown action' });
}

export default async function handler(req, res) {
  try {
    const pushSecret = process.env.GMAIL_PUSH_SECRET;
    if (req.method === 'POST' && pushSecret && req.headers['x-push-secret'] === pushSecret) {
      return await fromScript(req, res, readBody(req));
    }

    const me = await requireUser(req, res, 'master');
    if (!me) return;

    if (req.method === 'POST') {
      const url = process.env.GMAIL_SCRIPT_URL;
      if (!url || !pushSecret) return res.status(500).json({ error: 'ยังไม่ได้ตั้งค่า GMAIL_SCRIPT_URL / GMAIL_PUSH_SECRET ใน Vercel' });
      // Apps Script ทำงานต่อเองแม้เราเลิกรอ -> รอไม่เกิน 45 วินาที แล้วตอบว่ากำลังดึงอยู่เบื้องหลัง
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 45000);
      let result;
      try {
        const r = await fetch(`${url}?key=${encodeURIComponent(pushSecret)}`, { redirect: 'follow', signal: ctrl.signal });
        const text = await r.text();
        try { result = JSON.parse(text); } catch { result = { error: 'Apps Script ตอบกลับไม่ถูกต้อง' }; }
      } catch (e) {
        if (e.name !== 'AbortError') throw e;
        result = { pending: true };
      } finally { clearTimeout(timer); }
      if (result.pending) {
        await logEvent(me.profile, 'report_sync', 'สั่งดึง · กำลังดึงอยู่เบื้องหลัง');
        return res.status(202).json(result);
      }
      await logEvent(me.profile, 'report_sync', result.error ? `ไม่สำเร็จ · ${result.error}` : `พบ ${result.found} อีเมล · บันทึกใหม่ ${result.saved}`);
      return res.status(result.error ? 502 : 200).json(result);
    }

    if (req.method !== 'GET') return res.status(405).json({ error: 'GET or POST only' });

    const sb = admin();
    const { data: rows, error } = await sb.from('daily_reports').select('*')
      .order('report_date', { ascending: false }).order('created_at', { ascending: false }).limit(60);
    if (error) throw error;
    const out = [];
    for (const r of rows || []) {
      const files = await Promise.all((r.files || []).map(async (f) => {
        const { data } = await sb.storage.from(BUCKET).createSignedUrl(f.path, 3600);
        return { ...f, url: data?.signedUrl || null };
      }));
      out.push({ ...r, files });
    }
    return res.status(200).json(out);
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
