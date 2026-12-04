// GET/POST /api/bootstrap -> สร้างบัญชีมาสเตอร์คนแรก (ทำได้ครั้งเดียว ถ้ามีมาสเตอร์แล้วจะไม่ทำอะไร)
// ไอดี Master0001 · รหัสชั่วคราว 123456 · ต้องตั้งรหัสใหม่ตอนเข้าครั้งแรก · ทุกครั้งที่เข้าต้องกดลิงก์ในอีเมล
import { admin } from './_lib/auth.js';
import { savePassword } from './_lib/secrets.js';

const MASTER = { login_id: 'Master0001', email: process.env.MASTER_EMAIL || 'benzbluesmq@gmail.com', password: '123456' };

export default async function handler(req, res) {
  try {
    const sb = admin();
    const { data: masters } = await sb.from('profiles').select('id').eq('role', 'master').limit(1);
    if (masters?.length) return res.json({ created: false, message: 'มีมาสเตอร์อยู่แล้ว' });
    let { data, error } = await sb.auth.admin.createUser({ email: MASTER.email, password: MASTER.password, email_confirm: true });
    if (error && /already|registered|exists/i.test(error.message)) {
      const { data: list } = await sb.auth.admin.listUsers({ perPage: 1000 });
      const u = list.users.find((x) => x.email === MASTER.email);
      ({ data, error } = await sb.auth.admin.updateUserById(u.id, { password: MASTER.password }));
    }
    if (error) throw new Error(error.message);
    const { error: e2 } = await sb.from('profiles').upsert({ id: data.user.id, login_id: MASTER.login_id, role: 'master', email: MASTER.email, must_change: true, perms: {} });
    if (e2) throw new Error(e2.message);
    await savePassword(sb, data.user.id, MASTER.password);
    res.json({ created: true, login_id: MASTER.login_id });
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
