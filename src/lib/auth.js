// ระบบล็อกอิน
//  มาสเตอร์: ไอดี + รหัสผ่าน -> กดลิงก์ในอีเมล -> (เข้าครั้งแรก) ตั้งรหัสใหม่
//  แอดมิน  : ไอดี + รหัสที่มาสเตอร์ออกให้ (ไม่ใช้อีเมล · เปลี่ยนรหัสเองไม่ได้)
// พรีวิว (VITE_DEMO=1) ใช้บัญชีจำลองในหน่วยความจำ
import { DEMO, sb, authFetch } from './supabase.js';

// ส่วนที่มาสเตอร์เปิด/ปิดให้แอดมินได้
export const PERMS = [
  { key: 'dash', label: 'แดชบอร์ด', group: 'หน้า' },
  { key: 'sales', label: 'ยอดขาย', group: 'หน้า' },
  { key: 'drivers', label: 'คนขับ', group: 'หน้า' },
  { key: 'leave', label: 'วันทำงาน / ลา', group: 'หน้า' },
  { key: 'pay', label: 'ค่าเที่ยว & ค่าจ้าง', group: 'หน้า', money: true },
  { key: 'emp', label: 'พนักงาน', group: 'หน้า' },
  { key: 'db', label: 'ฐานข้อมูล', group: 'หน้า' },
  { key: 'status', label: 'สถานะระบบ', group: 'หน้า' },
  { key: 'emp_wage', label: 'ค่าแรง / ค่าเที่ยว / เงินเดือน ในหน้าพนักงาน', group: 'ข้อมูลค่าจ้าง', money: true },
  { key: 'sales_pay', label: 'ค่าคอม / เงินเดือน ในหน้ายอดขาย', group: 'ข้อมูลค่าจ้าง', money: true }
];
export const DEFAULT_ADMIN_PERMS = Object.fromEntries(PERMS.map((p) => [p.key, !p.money]));
export const can = (user, key) => !!user && (user.role === 'master' || !!user.perms?.[key]);
export const maskEmail = (e) => String(e || '').replace(/^(.{2}).*(@.*)$/, '$1•••$2');

const LOGIN_AT = 'sirin_login_at';
// กลับมาจากลิงก์ในอีเมล (#access_token=...) — จับไว้ก่อน supabase ล้าง URL
const FROM_EMAIL_LINK = typeof location !== 'undefined' && /access_token=/.test(location.hash);
const markLogin = () => { try { localStorage.setItem(LOGIN_AT, new Date().toISOString()); } catch { /* ไม่เป็นไร */ } };
const loginAt = () => { try { return localStorage.getItem(LOGIN_AT); } catch { return null; } };

async function api(url, payload) {
  const res = await authFetch(url, payload === undefined ? {} : {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload)
  });
  const json = await res.json().catch(() => ({ error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' }));
  if (!res.ok) throw new Error(json.error || 'ทำรายการไม่สำเร็จ');
  return json;
}
async function myProfile() {
  const { data: s } = await sb.auth.getUser();
  if (!s?.user) return null;
  const { data } = await sb.from('profiles').select('id, login_id, role, perms, email, must_change, force_logout_at').eq('id', s.user.id).single();
  return data || null;
}

// ---------- บัญชีจำลอง (พรีวิว) ----------
const ago = (m) => new Date(Date.now() - m * 60000).toISOString();
const demo = {
  users: [
    { id: 1, login_id: 'Master0001', email: 'benzbluesmq@gmail.com', role: 'master', password: '123456', must_change: true, perms: {}, last_seen: ago(3), online: true },
    { id: 2, login_id: 'Admin0001', email: null, role: 'admin', password: 'Kx7mPq2R', must_change: false, perms: { ...DEFAULT_ADMIN_PERMS }, last_seen: ago(1), online: true },
    { id: 3, login_id: 'Admin0002', email: null, role: 'admin', password: 'h4TzW9ne', must_change: false, perms: { ...DEFAULT_ADMIN_PERMS }, last_seen: ago(60 * 26), online: false }
  ],
  pending: null, me: null, nextId: 10
};
const wait = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const pub = (u) => u && ({ id: u.id, login_id: u.login_id, email: u.email, role: u.role, perms: u.perms, must_change: u.must_change, last_seen: u.last_seen, online: u.online });

function checkPassword(pw) {
  if (String(pw || '').length < 8) throw new Error('รหัสผ่านใหม่อย่างน้อย 8 ตัว');
  if (/^(\d)\1+$|^12345678|^password$/i.test(pw)) throw new Error('รหัสนี้เดาง่ายเกินไป');
}

export const auth = {
  // ผู้ใช้ที่ล็อกอินอยู่ (หรือ null)
  current: async () => {
    if (DEMO) return pub(demo.me);
    await sb.auth.getSession(); // รอให้อ่านเซสชันจากลิงก์อีเมล (ถ้ามี)
    const p = await myProfile();
    if (!p) return null;
    if (FROM_EMAIL_LINK) { markLogin(); sb.rpc('log_activity', { p_action: 'login', p_detail: 'ผ่านลิงก์ในอีเมล' }).then(() => {}, () => {}); }
    return p; // must_change = true -> หน้าเว็บพาไปตั้งรหัสใหม่

  },

  // ขั้นที่ 1 -> { step: 'done', user } (แอดมิน) | { step: 'otp', email } (มาสเตอร์)
  signIn: async (loginId, password) => {
    if (DEMO) {
      await wait();
      const u = demo.users.find((x) => x.login_id.toLowerCase() === String(loginId).trim().toLowerCase());
      if (!u || u.password !== password) throw new Error('ไอดีหรือรหัสผ่านไม่ถูกต้อง');
      demo.pending = u;
      if (u.role === 'master') return { step: 'otp', email: maskEmail(u.email) };
      demo.me = u; u.online = true; u.last_seen = new Date().toISOString();
      return { step: 'done', user: pub(u) };
    }
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login_id: loginId, password }) });
    const j = await r.json().catch(() => ({ error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้' }));
    if (!r.ok) throw new Error(j.error || 'เข้าสู่ระบบไม่สำเร็จ');
    if (j.step === 'otp') { demo.pending = { email: j.email }; return { step: 'otp', email: maskEmail(j.email) }; }
    const { error } = await sb.auth.setSession(j.session);
    if (error) throw new Error(error.message);
    markLogin();
    return { step: 'done', user: await myProfile() };
  },

  // พรีวิวเท่านั้น: จำลองการกดลิงก์ในอีเมล (เว็บจริงเปิดลิงก์แล้วเข้าเว็บเอง)
  demoOpenEmailLink: async () => {
    await wait();
    if (demo.pending.must_change) return { step: 'change' };
    demo.me = demo.pending; demo.me.online = true; demo.me.last_seen = new Date().toISOString();
    return { step: 'done', user: pub(demo.me) };
  },

  // ขั้นที่ 3 (มาสเตอร์ เข้าครั้งแรก): ตั้งรหัสผ่านใหม่
  setFirstPassword: async (pw) => {
    checkPassword(pw);
    if (DEMO) {
      await wait();
      Object.assign(demo.pending, { password: pw, must_change: false, online: true, last_seen: new Date().toISOString() });
      demo.me = demo.pending;
      return { step: 'done', user: pub(demo.me) };
    }
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) throw new Error(error.message);
    await sb.rpc('password_changed');
    return { step: 'done', user: await myProfile() };
  },

  // พรีวิวเท่านั้น: ข้ามหน้าล็อกอิน เข้าเป็นมาสเตอร์หรือแอดมินทันที
  demoAs: (role) => {
    const u = demo.users.find((x) => x.role === role);
    Object.assign(u, { must_change: false, online: true, last_seen: new Date().toISOString() });
    demo.me = u;
    return pub(u);
  },

  signOut: async () => {
    if (DEMO) { if (demo.me) demo.me.online = false; demo.me = null; return; }
    await sb.auth.signOut();
  },

  // ทุก 1 นาที: บันทึกเวลาใช้งาน + เช็กว่าโดนมาสเตอร์บังคับออกไหม (true = โดนบังคับออก)
  heartbeat: async () => {
    if (DEMO) return demo.me && !demo.me.online;
    await sb.rpc('touch');
    const p = await myProfile();
    if (!p) return true;
    const at = loginAt();
    return !!(p.force_logout_at && at && new Date(p.force_logout_at) > new Date(at));
  },

  // มาสเตอร์เปลี่ยนรหัสตัวเอง
  changePassword: async (oldPw, newPw) => {
    checkPassword(newPw);
    if (DEMO) {
      await wait();
      if (demo.me.password !== oldPw) throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
      demo.me.password = newPw; return;
    }
    const p = await myProfile();
    const { error: e1 } = await sb.auth.signInWithPassword({ email: p.email, password: oldPw });
    if (e1) throw new Error('รหัสผ่านเดิมไม่ถูกต้อง');
    const { error } = await sb.auth.updateUser({ password: newPw });
    if (error) throw new Error(error.message);
  },

  // ---------- มาสเตอร์เท่านั้น ----------
  listUsers: async () => {
    if (!DEMO) return api('/api/users');
    await wait(200); return demo.users.map(pub);
  },
  // มาสเตอร์ตั้งไอดีและรหัสผ่านเอง -> คืน { login_id, password } ไว้คัดลอกไปแจก
  addUser: async ({ login_id, password, role, email }) => {
    if (!DEMO) return api('/api/users', { action: 'create', login_id, password, role, email });
    await wait();
    if (String(password || '').length < 6) throw new Error('รหัสผ่านอย่างน้อย 6 ตัว');
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(login_id || '')) throw new Error('ไอดีใช้ได้เฉพาะอังกฤษ/ตัวเลข 3–30 ตัว');
    if (demo.users.some((u) => u.login_id.toLowerCase() === login_id.toLowerCase())) throw new Error(`ไอดี ${login_id} มีอยู่แล้ว`);
    if (role === 'master' && !/^\S+@\S+\.\S+$/.test(email || '')) throw new Error('มาสเตอร์ต้องมีอีเมลสำหรับรับลิงก์เข้าสู่ระบบ');
    demo.users.push({ id: demo.nextId++, login_id, email: role === 'master' ? email : null, role, password, must_change: role === 'master', perms: role === 'admin' ? { ...DEFAULT_ADMIN_PERMS } : {}, last_seen: null, online: false });
    return { login_id, password };
  },
  setPerms: async (id, perms) => {
    if (!DEMO) return api('/api/users', { action: 'perms', id, perms });
    await wait(150); demo.users.find((u) => u.id === id).perms = perms;
  },
  forceLogout: async (id) => {
    if (!DEMO) return api('/api/users', { action: 'logout', id });
    await wait(); demo.users.find((x) => x.id === id).online = false;
  },
  resetPassword: async (id, password) => {
    if (!DEMO) return api('/api/users', { action: 'reset', id, password });
    await wait();
    if (String(password || '').length < 6) throw new Error('รหัสผ่านอย่างน้อย 6 ตัว');
    const u = demo.users.find((x) => x.id === id);
    Object.assign(u, { password, online: false, must_change: u.role === 'master' });
    return { login_id: u.login_id, password: u.password };
  },
  removeUser: async (id) => {
    if (!DEMO) return api('/api/users', { action: 'delete', id });
    await wait();
    if (id === demo.me.id) throw new Error('ลบบัญชีตัวเองไม่ได้');
    demo.users = demo.users.filter((u) => u.id !== id);
  }
};
