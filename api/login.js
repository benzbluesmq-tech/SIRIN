// POST /api/login { login_id, password }
//  ทุกคนเข้าด้วยไอดี + รหัสผ่าน -> { session } (ไม่ใช้อีเมล)
import { admin, anon, adminEmail, body, logEvent } from './_lib/auth.js';
import { savePassword } from './_lib/secrets.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  let tried = '';
  const fail = () => { logEvent(null, 'login_fail', `ไอดี ${tried || '(ว่าง)'}`); return res.status(401).json({ error: 'ไอดีหรือรหัสผ่านไม่ถูกต้อง' }); };
  try {
    const { login_id, password } = body(req);
    tried = String(login_id || '').slice(0, 40);
    if (!login_id || !password) return fail();
    const { data: list } = await admin().from('profiles').select('id, login_id, role, email');
    const p = (list || []).find((x) => x.login_id.toLowerCase() === String(login_id).trim().toLowerCase());
    if (!p) return fail();
    const email = p.email || adminEmail(p.login_id); // Master0001 ใช้อีเมลจริงที่ผูกไว้ตอนสร้าง คนอื่นใช้อีเมลภายใน

    const c = anon();
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error || !data?.session) return fail();

    await savePassword(admin(), p.id, password);
    await logEvent(p, 'login');
    const { access_token, refresh_token } = data.session;
    res.status(200).json({ session: { access_token, refresh_token } });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
