// POST /api/sync  { link }      -> เพิ่มไฟล์ใหม่แล้วดึงข้อมูล
// POST /api/sync  { sourceId }  -> ดึงไฟล์เดิมซ้ำ
// POST /api/sync  {}            -> ดึงไฟล์เดือนล่าสุดทุกชนิด
import { db, syncSource, latestSources } from './_lib/sync.js';
import { toDownloadUrl } from './_lib/parse.js';
import { requireUser, logEvent } from './_lib/auth.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const me = await requireUser(req, res);
    if (!me) return;
    const sb = db();
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    let source;
    if (body.link) {
      if (!toDownloadUrl(body.link)) return res.status(400).json({ error: 'ลิงก์ไม่ถูกต้อง ต้องเป็น Google Sheet หรือไฟล์ Excel บน Google Drive' });
      const { data, error } = await sb.from('sources').insert({ link: body.link.trim() }).select().single();
      if (error) throw error;
      source = data;
    } else if (body.sourceId) {
      const { data } = await sb.from('sources').select('*').eq('id', body.sourceId).single();
      source = data;
    } else {
      const list = await latestSources(sb);
      const results = [];
      for (const s of list) results.push(await syncSource(sb, s));
      return res.status(200).json(results[0] || { error: 'ยังไม่มีไฟล์ข้อมูล' });
    }
    if (!source) return res.status(404).json({ error: 'ยังไม่มีไฟล์ข้อมูล' });
    const result = await syncSource(sb, source);
    const what = `${result.kind === 'sales' ? 'ตารางงาน' : 'ไฟล์น้ำมัน'} ${result.month || ''}`;
    await logEvent(me.profile, body.link ? 'source_add' : 'sync', result.status === 'ok' ? `${what} · ${result.trip_count} รายการ` : `ไม่สำเร็จ · ${result.message}`);
    if (result.status === 'error' && body.link) await sb.from('sources').delete().eq('id', source.id);
    res.status(result.status === 'ok' ? 200 : 422).json(result);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
