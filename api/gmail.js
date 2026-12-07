// รายงานประจำวันจากอีเมล
// Google Apps Script ในบัญชี Gmail ส่งไฟล์ PDF มาที่นี่ (ทุกวัน 20:00 น. หรือกด "ดึงตอนนี้")
// เก็บไฟล์ใน Supabase Storage เท่านั้น ไม่นำเข้าตารางข้อมูลอื่น
//
// POST + x-push-secret  { action: 'has',  ids }                          -> { have: [ids ที่ครบแล้ว] }
// POST + x-push-secret  { action: 'file', message_id, no, name, data, ... } -> บันทึกไฟล์ 1 ไฟล์
// POST + x-push-secret  { action: 'done', message_id, count, ... }          -> ทำเครื่องหมายว่าครบ
// GET  ?date&sender (สิทธิ์ reports) -> { date, rows } รายงานของวันนั้น (ไม่ระบุ = วันล่าสุด) เฉพาะหัวข้อที่เปิดแสดง
// POST {}            (สิทธิ์ reports) -> สั่ง Apps Script ดึงอีเมลตอนนี้
// GET  ?settings=1   (มาสเตอร์)       -> หัวข้อของแต่ละอีเมลผู้ส่ง + ที่ซ่อนไว้
// POST { action: 'settings', sender, hidden } (มาสเตอร์) -> บันทึกหัวข้อที่ซ่อน
import { admin, requireUser, logEvent, body as readBody } from './_lib/auth.js';

export const senderKey = (s) => (String(s || '').match(/<([^>]+)>/)?.[1] || String(s || '')).trim().toLowerCase();
const isDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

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

    const b = req.method === 'POST' ? readBody(req) : {};
    const masterOnly = req.query?.settings || b.action === 'settings';
    const me = await requireUser(req, res, masterOnly ? 'master' : 'reports');
    if (!me) return;
    const sb = admin();

    if (req.query?.settings) {
      const [{ data: rows }, { data: set }] = await Promise.all([
        sb.from('daily_reports').select('sender, files, report_date').order('report_date', { ascending: false }).limit(200),
        sb.from('report_settings').select('*')
      ]);
      const senders = {};
      for (const r of rows || []) {
        const k = senderKey(r.sender);
        const s = senders[k] || (senders[k] = { sender: k, name: String(r.sender).replace(/<.*>/, '').replace(/"/g, '').trim(), topics: {} });
        for (const f of r.files || []) if (!s.topics[f.no]) s.topics[f.no] = String(f.name).replace(/\.pdf$/i, '').replace(/^\d+\.\s*/, '').replace(/\s*\d+\.\d+\.\d+\s*$/, '').trim();
      }
      const hidden = Object.fromEntries((set || []).map((x) => [x.sender, x.hidden || []]));
      return res.json(Object.values(senders).map((s) => ({
        ...s, topics: Object.entries(s.topics).map(([no, label]) => ({ no: Number(no), label })).sort((x, y) => x.no - y.no), hidden: hidden[s.sender] || []
      })));
    }

    if (b.action === 'settings') {
      const sender = senderKey(b.sender);
      const hidden = [...new Set((b.hidden || []).map(Number).filter((n) => n > 0 && n < 100))].sort((x, y) => x - y);
      const { error } = await sb.from('report_settings').upsert({ sender, hidden, updated_at: new Date().toISOString() });
      if (error) throw error;
      await logEvent(me.profile, 'report_settings', `${sender} · ซ่อนหัวข้อ ${hidden.join(', ') || '—'}`);
      return res.json({ ok: true });
    }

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

    const q = req.query || {};
    // ?date=YYYY-MM-DD -> เฉพาะวันนั้น · ไม่ระบุ -> วันล่าสุดที่ระบบดึงไว้
    let day = isDate(q.date) ? q.date : null;
    if (!day) {
      const { data: last } = await sb.from('daily_reports').select('report_date').order('report_date', { ascending: false }).limit(1);
      day = last?.[0]?.report_date || null;
    }
    if (!day) return res.status(200).json({ date: null, rows: [] });
    const query = sb.from('daily_reports').select('*').eq('report_date', day);
    const [{ data: rows, error }, { data: set }] = await Promise.all([
      query.order('report_date', { ascending: false }).order('created_at', { ascending: false }).limit(200),
      sb.from('report_settings').select('*')
    ]);
    if (error) throw error;
    const hidden = Object.fromEntries((set || []).map((x) => [x.sender, new Set(x.hidden || [])]));
    const want = q.sender ? senderKey(q.sender) : '';
    const out = [];
    for (const r of rows || []) {
      const k = senderKey(r.sender);
      if (want && k !== want) continue;
      const shown = (r.files || []).filter((f) => !hidden[k]?.has(f.no));
      const files = await Promise.all(shown.map(async (f) => {
        const { data } = await sb.storage.from(BUCKET).createSignedUrl(f.path, 3600);
        return { ...f, url: data?.signedUrl || null };
      }));
      out.push({ ...r, sender_key: k, total_files: (r.files || []).length, files });
    }
    return res.status(200).json({ date: day, rows: out });
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
