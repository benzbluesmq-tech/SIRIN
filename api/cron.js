// เรียกโดย Vercel Cron ทุก 2 ชม. -> ดึงไฟล์เดือนล่าสุด
import { db, syncSource, latestSource } from './_lib/sync.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  try {
    const sb = db();
    const source = await latestSource(sb);
    if (!source) return res.json({ skipped: true });
    res.json(await syncSource(sb, source));
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
