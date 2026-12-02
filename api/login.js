// POST /api/login { login_id, password }
//  แอดมิน  -> { session }                (ไอดี + รหัสที่มาสเตอร์ออกให้)
//  มาสเตอร์ -> { step: 'otp', email }     (ส่งลิงก์เข้าสู่ระบบเข้าอีเมลแล้ว)
import { admin, anon, adminEmail, body, logEvent } from './_lib/auth.js';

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
    const email = p.role === 'master' ? p.email : adminEmail(p.login_id);

    const c = anon();
    const { data, error } = await c.auth.signInWithPassword({ email, password });
    if (error || !data?.session) return fail();

    if (p.role !== 'master') {
      await logEvent(p, 'login');
      const { access_token, refresh_token } = data.session;
      return res.status(200).json({ session: { access_token, refresh_token } });
    }
    // มาสเตอร์: รหัสผ่านถูกแล้ว -> ยกเลิกเซสชันนี้ แล้วส่งลิงก์เข้าสู่ระบบเข้าอีเมล (กดแล้วกลับมาที่ Site URL พร้อมเซสชัน)
    await c.auth.signOut().catch(() => {});
    const otp = await anon().auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
    if (otp.error) return res.status(429).json({ error: 'ส่งอีเมลไม่ได้ตอนนี้ ลองใหม่ในอีกสักครู่ (' + otp.error.message + ')' });
    res.status(200).json({ step: 'otp', email });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
