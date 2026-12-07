// รายงานประจำวันจาก Gmail: ดึงไฟล์ PDF ที่แนบมากับอีเมลของผู้ส่งที่กำหนด
// เก็บไฟล์ไว้ใน Supabase Storage (ไม่นำเข้าตารางข้อมูลอื่น)
// GET  + Authorization: Bearer CRON_SECRET  -> ดึงอีเมล 3 วันล่าสุด (Vercel Cron ทุกวัน 20:00 น.)
// GET  (มาสเตอร์ล็อกอิน)                    -> รายการรายงานพร้อมลิงก์ PDF
// POST (มาสเตอร์ล็อกอิน)                    -> ดึงอีเมลย้อนหลัง 7 วันตอนนี้
import { admin, requireUser, logEvent } from './_lib/auth.js';

const BUCKET = 'daily-reports';
const GAPI = 'https://gmail.googleapis.com/gmail/v1/users/me';
const SENDERS = (process.env.GMAIL_SENDERS || 'Sirachaino01@gmail.com,concrete2src@gmail.com')
  .split(',').map((s) => s.trim()).filter(Boolean);

const bkkDate = (ms) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });

async function accessToken() {
  const { GMAIL_CLIENT_ID: id, GMAIL_CLIENT_SECRET: secret, GMAIL_REFRESH_TOKEN: refresh } = process.env;
  if (!id || !secret || !refresh) {
    throw new Error('ยังไม่ได้ตั้งค่า GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET / GMAIL_REFRESH_TOKEN ใน Vercel');
  }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: 'refresh_token' })
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) throw new Error('ต่อ Gmail ไม่ได้ ตรวจ GMAIL_REFRESH_TOKEN');
  return j.access_token;
}

async function gget(token, path) {
  const r = await fetch(GAPI + path, { headers: { authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Gmail ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

// หาไฟล์ PDF ทั้งหมดในอีเมล (ชิ้นส่วนซ้อนกันได้)
function pdfParts(part, out = []) {
  if (part.filename && part.body?.attachmentId && /\.pdf$/i.test(part.filename)) {
    out.push({ name: part.filename, attachmentId: part.body.attachmentId });
  }
  (part.parts || []).forEach((p) => pdfParts(p, out));
  return out;
}

const fileNo = (name) => parseInt(name, 10) || 99; // "1.รายงานโกดัง ..." -> 1

export async function syncRecent(days = 3) {
  const sb = admin();
  const token = await accessToken();
  const q = `(${SENDERS.map((s) => `from:${s}`).join(' OR ')}) has:attachment newer_than:${days}d`;
  const list = await gget(token, `/messages?q=${encodeURIComponent(q)}&maxResults=50`);
  const ids = (list.messages || []).map((m) => m.id);
  const result = { found: ids.length, saved: 0, skipped: 0, errors: [] };

  for (const id of ids) {
    const { data: exists } = await sb.from('daily_reports').select('message_id').eq('message_id', id).maybeSingle();
    if (exists) { result.skipped++; continue; }
    try {
      const msg = await gget(token, `/messages/${id}?format=full`);
      const headers = Object.fromEntries((msg.payload.headers || []).map((h) => [h.name.toLowerCase(), h.value]));
      const pdfs = pdfParts(msg.payload).sort((a, b) => fileNo(a.name) - fileNo(b.name));
      if (!pdfs.length) { result.skipped++; continue; }

      const files = [];
      for (let i = 0; i < pdfs.length; i++) {
        const f = pdfs[i];
        const a = await gget(token, `/messages/${id}/attachments/${f.attachmentId}`);
        const buf = Buffer.from(a.data.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
        const path = `${id}/${i + 1}.pdf`; // ชื่อในระบบใช้ตัวเลข ชื่อจริงเก็บในคอลัมน์ name
        const up = await sb.storage.from(BUCKET).upload(path, buf, { contentType: 'application/pdf', upsert: true });
        if (up.error) throw up.error;
        files.push({ no: fileNo(f.name), name: f.name, path });
      }

      const { error } = await sb.from('daily_reports').insert({
        message_id: id,
        report_date: bkkDate(Number(msg.internalDate)),
        sender: headers.from || '',
        subject: headers.subject || '',
        files
      });
      if (error) throw error;
      result.saved++;
    } catch (e) {
      result.errors.push(`${id}: ${String(e.message || e)}`);
    }
  }
  return result;
}

export default async function handler(req, res) {
  try {
    const secret = process.env.CRON_SECRET;
    if (req.method === 'GET' && secret && req.headers.authorization === `Bearer ${secret}`) {
      return res.status(200).json(await syncRecent(3));
    }

    const me = await requireUser(req, res, 'master');
    if (!me) return;

    if (req.method === 'POST') {
      const result = await syncRecent(7);
      await logEvent(me.profile, 'report_sync', `พบ ${result.found} อีเมล · บันทึกใหม่ ${result.saved}${result.errors.length ? ' · ผิดพลาด ' + result.errors.length : ''}`);
      return res.status(result.errors.length && !result.saved ? 422 : 200).json(result);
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
