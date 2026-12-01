// เรียกโดย Vercel Cron / GitHub Actions ทุก 2 ชม. -> ดึงไฟล์เดือนล่าสุดของทุกชนิด
import { db, syncSource, latestSources } from './_lib/sync.js';

export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  try {
    const sb = db();
    const list = await latestSources(sb);
    if (!list.length) return res.json({ skipped: true });
    const results = [];
    for (const s of list) results.push(await syncSource(sb, s));
    res.json(results);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
