// /api/users — จัดการผู้ใช้ (มาสเตอร์เท่านั้น)
// GET               -> รายชื่อผู้ใช้
// POST { action }   -> create | reset | perms | logout | delete | remember
import { admin, anon, requireUser, adminEmail, body, logEvent } from './_lib/auth.js';
import { savePassword, unseal } from './_lib/secrets.js';

const okPassword = (p) => typeof p === 'string' && p.length >= 6 && p.length <= 72;

const DEFAULT_ADMIN_PERMS = { dash: true, sales: true, drivers: true, leave: true, pay: false, emp: true, reports: true, db: true, status: true, emp_wage: false, sales_pay: false };
const ONLINE_MS = 3 * 60 * 1000;
const PERM_LABEL = { dash: 'แดชบอร์ด', sales: 'ยอดขาย', drivers: 'คนขับ', leave: 'วันทำงาน/ลา', pay: 'ค่าเที่ยว & ค่าจ้าง', emp: 'พนักงาน', reports: 'รายงานประจำวัน', db: 'ฐานข้อมูล', shop: 'หน้าร้าน', concrete: 'คอนกรีต', status: 'สถานะระบบ', emp_wage: 'ค่าแรงในหน้าพนักงาน', sales_pay: 'ค่าคอม/เงินเดือนในหน้ายอดขาย' };

export default async function handler(req, res) {
  try {
    const me = await requireUser(req, res, 'master');
    if (!me) return;
    const sb = admin();

    if (req.method === 'GET') {
      const { data, error } = await sb.from('profiles').select('*').order('created_at');
      if (error) throw new Error(error.message);
      const { data: secrets, error: e1 } = await sb.from('user_secrets').select('id, secret');
      const saved = new Map((secrets || []).map((s) => [s.id, s.secret]));
      res.setHeader('Cache-Control', 'no-store');
      return res.json(data.map((p) => ({
        ...p,
        online: !!p.last_seen && Date.now() - new Date(p.last_seen) < ONLINE_MS,
        password: saved.has(p.id) ? unseal(saved.get(p.id), p.id) : null,
        no_store: !!e1 // ยังไม่ได้รัน migration-passwords.sql
      })));
    }

    const b = body(req);
    const target = b.id ? (await sb.from('profiles').select('*').eq('id', b.id).single()).data : null;
    if (b.id && !target) return res.status(404).json({ error: 'ไม่พบผู้ใช้' });
    if (target && target.id === me.profile.id && ['reset', 'logout', 'delete'].includes(b.action)) {
      return res.status(400).json({ error: 'ทำกับบัญชีตัวเองไม่ได้' });
    }

    switch (b.action) {
      // มาสเตอร์เปลี่ยนรหัสตัวเองแล้ว -> ตรวจว่าเป็นรหัสจริง แล้วเก็บสำเนา
      case 'remember': {
        const email = me.profile.email || adminEmail(me.profile.login_id);
        const { error } = await anon().auth.signInWithPassword({ email, password: String(b.password || '') });
        if (error) return res.status(400).json({ error: 'รหัสผ่านไม่ถูกต้อง' });
        await savePassword(sb, me.profile.id, b.password);
        return res.json({ ok: true });
      }
      case 'create': {
        const login_id = String(b.login_id || '').trim();
        if (!/^[A-Za-z0-9_.-]{3,30}$/.test(login_id)) return res.status(400).json({ error: 'ไอดีใช้ได้เฉพาะอังกฤษ/ตัวเลข 3–30 ตัว' });
        const { data: all } = await sb.from('profiles').select('login_id');
        if (all.some((p) => p.login_id.toLowerCase() === login_id.toLowerCase())) return res.status(400).json({ error: `ไอดี ${login_id} มีอยู่แล้ว` });
        const role = b.role === 'master' ? 'master' : 'admin';
        const password = b.password;
        if (!okPassword(password)) return res.status(400).json({ error: 'รหัสผ่านอย่างน้อย 6 ตัว' });
        const email = adminEmail(login_id);
        const { data, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
        if (error) throw new Error(error.message);
        const { error: e2 } = await sb.from('profiles').insert({
          id: data.user.id, login_id, role, email: null,
          perms: role === 'admin' ? DEFAULT_ADMIN_PERMS : {}, must_change: role === 'master'
        });
        if (e2) { await sb.auth.admin.deleteUser(data.user.id); throw new Error(e2.message); }
        await savePassword(sb, data.user.id, password);
        await logEvent(me.profile, 'user_add', `${login_id} (${role === 'master' ? 'มาสเตอร์' : 'แอดมิน'})`);
        return res.json({ login_id, password });
      }
      case 'reset': {
        const password = b.password;
        if (!okPassword(password)) return res.status(400).json({ error: 'รหัสผ่านอย่างน้อย 6 ตัว' });
        const { error } = await sb.auth.admin.updateUserById(target.id, { password });
        if (error) throw new Error(error.message);
        await sb.from('profiles').update({ force_logout_at: new Date().toISOString(), must_change: target.role === 'master' }).eq('id', target.id);
        await savePassword(sb, target.id, password);
        await logEvent(me.profile, 'user_reset', target.login_id);
        return res.json({ login_id: target.login_id, password });
      }
      case 'perms': {
        if (target.role !== 'admin') return res.status(400).json({ error: 'ปรับสิทธิ์ได้เฉพาะแอดมิน' });
        const perms = Object.fromEntries(Object.keys(DEFAULT_ADMIN_PERMS).map((k) => [k, !!b.perms?.[k]]));
        const { error } = await sb.from('profiles').update({ perms }).eq('id', target.id);
        if (error) throw new Error(error.message);
        const on = Object.entries(perms).filter(([k, v]) => v && !target.perms?.[k]).map(([k]) => PERM_LABEL[k] || k);
        const off = Object.entries(perms).filter(([k, v]) => !v && target.perms?.[k]).map(([k]) => PERM_LABEL[k] || k);
        await logEvent(me.profile, 'user_perms', `${target.login_id}${on.length ? ' · เปิด: ' + on.join(', ') : ''}${off.length ? ' · ปิด: ' + off.join(', ') : ''}`);
        return res.json({ ok: true });
      }
      case 'logout': {
        await sb.from('profiles').update({ force_logout_at: new Date().toISOString(), last_seen: null }).eq('id', target.id);
        await logEvent(me.profile, 'user_kick', target.login_id);
        return res.json({ ok: true });
      }
      case 'delete': {
        const { error } = await sb.auth.admin.deleteUser(target.id);
        if (error) throw new Error(error.message);
        await logEvent(me.profile, 'user_delete', target.login_id);
        return res.json({ ok: true });
      }
      default:
        return res.status(400).json({ error: 'action ไม่ถูกต้อง' });
    }
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
