// ประวัติการใช้งาน (ตาราง activity_log) — มาสเตอร์ดูได้คนเดียว
import { DEMO, sb } from './supabase.js';

// ชนิดกิจกรรม: ไอคอน + ชื่อ + กลุ่ม (ใช้กรอง)
export const ACTIONS = {
  login: { icon: '🔓', label: 'เข้าสู่ระบบ', group: 'login' },
  login_fail: { icon: '⛔', label: 'เข้าสู่ระบบไม่สำเร็จ', group: 'login', warn: true },
  logout: { icon: '🚪', label: 'ออกจากระบบ', group: 'login' },
  password: { icon: '🔑', label: 'เปลี่ยนรหัสผ่าน', group: 'login' },
  user_add: { icon: '➕', label: 'เพิ่มผู้ใช้', group: 'users' },
  user_reset: { icon: '🔁', label: 'ตั้งรหัสใหม่', group: 'users' },
  user_perms: { icon: '🛡️', label: 'ปรับสิทธิ์', group: 'users' },
  user_kick: { icon: '⏏️', label: 'บังคับออกจากระบบ', group: 'users', warn: true },
  user_delete: { icon: '🗑️', label: 'ลบผู้ใช้', group: 'users', warn: true },
  emp_add: { icon: '👤', label: 'เพิ่มพนักงาน', group: 'data' },
  emp_edit: { icon: '✏️', label: 'แก้ข้อมูลพนักงาน', group: 'data' },
  emp_toggle: { icon: '⏸️', label: 'เปิด/ปิดใช้งานพนักงาน', group: 'data' },
  leave_add: { icon: '📅', label: 'บันทึกการลา', group: 'data' },
  leave_edit: { icon: '📅', label: 'แก้การลา', group: 'data' },
  leave_delete: { icon: '🗑️', label: 'ลบการลา', group: 'data', warn: true },
  leave_pdf: { icon: '📄', label: 'ส่งออกใบลา', group: 'data' },
  load_transfer: { icon: '🔀', label: 'โยกค่าโหลด', group: 'data' },
  load_transfer_undo: { icon: '↩️', label: 'ยกเลิกโยกค่าโหลด', group: 'data', warn: true },
  target: { icon: '🎯', label: 'ตั้งเป้าประจำปี', group: 'data' },
  sync: { icon: '🔄', label: 'ดึงข้อมูล', group: 'files' },
  report_sync: { icon: '📧', label: 'ดึงรายงานจากอีเมล', group: 'files' },
  report_settings: { icon: '🗂️', label: 'ตั้งหัวข้อรายงาน', group: 'files' },
  source_add: { icon: '📎', label: 'เพิ่มไฟล์ข้อมูล', group: 'files' },
  source_delete: { icon: '🗑️', label: 'ลบไฟล์ข้อมูล', group: 'files', warn: true },
  export: { icon: '📤', label: 'ส่งออกไฟล์ค่าจ้าง', group: 'files' }
};
export const GROUPS = [['', 'ทุกประเภท'], ['login', 'เข้า/ออกระบบ'], ['users', 'ผู้ใช้และสิทธิ์'], ['data', 'แก้ไขข้อมูล'], ['files', 'ไฟล์และการดึงข้อมูล']];

// ---------- ข้อมูลตัวอย่าง (พรีวิว) ----------
const at = (dayAgo, h, m) => { const d = new Date(); d.setDate(d.getDate() - dayAgo); d.setHours(h, m, 0, 0); return d.toISOString(); };
const demoLog = [
  [0, 15, 12, 'Master0001', 'login', 'ผ่านลิงก์ในอีเมล'],
  [0, 15, 14, 'Master0001', 'user_add', 'Admin0003 (แอดมิน)'],
  [0, 15, 16, 'Master0001', 'user_perms', 'Admin0001 · เปิด: ค่าคอม / เงินเดือน ในหน้ายอดขาย'],
  [0, 14, 40, 'Admin0001', 'leave_add', 'มิกซ์ · 2 ธ.ค. 69 · เต็มวัน · ลาป่วย'],
  [0, 14, 31, 'Admin0001', 'sync', 'ไฟล์น้ำมัน ธ.ค. 69 · 8 รายการ'],
  [0, 13, 58, '—', 'login_fail', 'ไอดี admin01 · รหัสผ่านไม่ถูกต้อง'],
  [0, 13, 57, '—', 'login_fail', 'ไอดี admin01 · รหัสผ่านไม่ถูกต้อง'],
  [0, 11, 40, 'Admin0002', 'emp_edit', 'บอม · เปลี่ยนรถประจำเป็น 83-0144'],
  [0, 9, 5, 'Admin0001', 'login', ''],
  [1, 17, 30, 'Master0001', 'export', 'ค่าจ้าง พ.ย. 69 · งวด 3'],
  [1, 16, 2, 'Master0001', 'user_kick', 'Admin0002'],
  [1, 10, 15, 'Admin0002', 'source_add', 'ตารางงาน ธ.ค. 69'],
  [2, 14, 20, 'Master0001', 'target', 'ปี 2569 · 12,000 คิว · 24,000,000 ฿'],
  [2, 8, 55, 'Admin0001', 'leave_delete', 'ไนท์ · 22 พ.ย. 69']
].map(([d, h, m, who, action, detail], i) => ({ id: i + 1, at: at(d, h, m), login_id: who, action, detail }));

export async function logActivity(action, detail = '') {
  if (DEMO) {
    demoLog.unshift({ id: Date.now(), at: new Date().toISOString(), login_id: 'Master0001', action, detail });
    return;
  }
  await sb.rpc('log_activity', { p_action: action, p_detail: String(detail || '') }).then(() => {}, () => {});
}

export async function fetchActivity(from, to) {
  if (DEMO) return demoLog.filter((r) => r.at.slice(0, 10) >= from && r.at.slice(0, 10) <= to).sort((a, b) => b.at.localeCompare(a.at));
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sb.from('activity_log').select('*')
      .gte('at', `${from}T00:00:00+07:00`).lte('at', `${to}T23:59:59+07:00`)
      .order('at', { ascending: false }).range(i, i + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}
