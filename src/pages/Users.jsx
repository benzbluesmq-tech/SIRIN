import { useEffect, useState } from 'react';
import { auth, PERMS, can } from '../lib/auth.js';
import { timeLabel } from '../lib/supabase.js';
import { logActivity } from '../lib/activity.js';
import { Banner, Select, Table } from '../ui.jsx';

const EMPTY = { login_id: '', password: '', email: '', role: 'admin' };

// หน้า "ผู้ใช้และสิทธิ์" — มาสเตอร์เท่านั้น
export default function Users({ me }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [open, setOpen] = useState(null); // id ของผู้ใช้ที่กำลังปรับสิทธิ์
  const [msg, setMsg] = useState(null);
  const [cred, setCred] = useState(null); // { login_id, password } ที่เพิ่งตั้งให้
  const [pwFor, setPwFor] = useState(null); // id ของผู้ใช้ที่กำลังตั้งรหัสใหม่
  const [pwNew, setPwNew] = useState('');
  const [show, setShow] = useState(false);
  const [seen, setSeen] = useState({}); // id ที่กดแสดงรหัสอยู่
  const load = () => auth.listUsers().then(setUsers).catch((e) => setMsg({ err: true, text: e.message }));
  useEffect(() => { load(); }, []);

  const act = async (fn, ok) => {
    setMsg(null); setCred(null);
    try {
      const r = await fn();
      if (r?.password) setCred(r); else setMsg({ text: ok });
      load();
    } catch (e) { setMsg({ err: true, text: e.message }); }
  };
  const set = (k) => (v) => setForm({ ...form, [k]: v?.target ? v.target.value : v });

  const toggle = (u, key) => {
    const perms = { ...u.perms, [key]: !u.perms?.[key] };
    setUsers(users.map((x) => (x.id === u.id ? { ...x, perms } : x)));
    auth.setPerms(u.id, perms).catch((e) => setMsg({ err: true, text: e.message }));
  };

  if (me.role !== 'master') return <div className="msg err">หน้านี้สำหรับมาสเตอร์เท่านั้น</div>;
  const admins = users.filter((u) => u.role === 'admin');

  return (
    <>
      <Banner kicker="เพิ่มผู้ใช้ ปรับสิทธิ์ และบังคับออกจากระบบ" title="ผู้ใช้และสิทธิ์"
        stats={[['ผู้ใช้ทั้งหมด', users.length], ['ออนไลน์อยู่', users.filter((u) => u.online).length], ['แอดมิน', admins.length]]} />

      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>เพิ่มผู้ใช้</h2>
        <div className="filters" style={{ padding: 0 }}>
          <label className="field">ไอดีผู้ใช้<input className="sel" autoCapitalize="none" autoComplete="off" value={form.login_id} onChange={set('login_id')} placeholder="Admin0003" /></label>
          <label className="field">รหัสผ่าน (อย่างน้อย 6 ตัว)
            <div style={{ position: 'relative' }}>
              <input className="sel" type={show ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={set('password')} style={{ paddingRight: 64 }} />
              <button type="button" className="link" onClick={() => setShow(!show)} style={{ position: 'absolute', right: 6, top: 6 }}>{show ? 'ซ่อน' : 'แสดง'}</button>
            </div>
          </label>
          <Select label="ระดับ" value={form.role} onChange={set('role')} options={[['admin', 'แอดมิน'], ['master', 'มาสเตอร์']]} />
        </div>
        <small style={{ color: '#7A82A8' }}>
          {form.role === 'admin'
            ? 'คุณตั้งไอดีและรหัสผ่านเอง แล้วนำไปแจก · แอดมินเปลี่ยนรหัสเองไม่ได้'
            : 'รหัสที่ตั้งเป็นรหัสชั่วคราว มาสเตอร์ใหม่ต้องตั้งรหัสของตัวเองตอนเข้าครั้งแรก'}
        </small>
        <div><button type="button" className="btn" onClick={() => act(async () => { const r = await auth.addUser(form); setForm(EMPTY); return r; })}>+ เพิ่มผู้ใช้</button></div>
      </section>

      {cred && (
        <section className="card" style={{ padding: 20, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, border: '2px solid #5B6BE8', background: '#F5F6FF' }} role="status">
          <div style={{ flex: '1 1 260px' }}>
            <b>ตั้งรหัสให้ {cred.login_id} แล้ว</b>
            <div style={{ fontSize: 13, color: '#5A6290' }}>คัดลอกไปแจกได้เลย ดูย้อนหลังได้ในตารางด้านล่าง</div>
          </div>
          <code style={{ fontSize: 18, padding: '10px 14px', borderRadius: 10, background: '#fff', border: '1px solid #C7CEF7' }}>
            ไอดี <b>{cred.login_id}</b> · รหัส <b>{cred.password}</b>
          </code>
          <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(`ไอดี: ${cred.login_id}\nรหัส: ${cred.password}`).then(() => setMsg({ text: 'คัดลอกแล้ว' }))}>คัดลอก</button>
          <button type="button" className="link" onClick={() => setCred(null)}>ปิด</button>
        </section>
      )}

      {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')} role="status">{msg.text}</div>}

      {users.some((u) => u.no_store) && <div className="msg err">ยังดูรหัสผ่านไม่ได้: ต้องรันไฟล์ supabase/migration-passwords.sql ใน Supabase ก่อน</div>}

      <Table head={['ไอดี', 'รหัสผ่าน', 'ระดับ', 'สถานะ', 'ใช้งานล่าสุด', 'จัดการ']} empty="ยังไม่มีผู้ใช้"
        foot={[`รวม ${users.length} ผู้ใช้`, '', `มาสเตอร์ ${users.filter((u) => u.role === 'master').length} · แอดมิน ${users.filter((u) => u.role === 'admin').length}`, `ออนไลน์ ${users.filter((u) => u.online).length}`, '', '']}>
        {users.map((u) => [
          <tr key={u.id}>
            <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{u.login_id}{u.id === me.id && <span className="pill" style={{ marginLeft: 6, background: '#E6E9FB', color: '#3A46B5' }}>คุณ</span>}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {u.password ? <>
                <code>{seen[u.id] ? u.password : '••••••'}</code>
                <button type="button" className="link" onClick={() => setSeen({ ...seen, [u.id]: !seen[u.id] })}>{seen[u.id] ? 'ซ่อน' : 'แสดง'}</button>
              </> : <small style={{ color: '#7A82A8' }}>รอล็อกอินครั้งถัดไป</small>}
            </td>
            <td><span className="pill" style={u.role === 'master' ? { background: '#1F2455', color: '#fff' } : { background: '#EEF0FB', color: '#262C5E' }}>{u.role === 'master' ? 'มาสเตอร์' : 'แอดมิน'}</span></td>
            <td style={{ whiteSpace: 'nowrap' }}><i className="dot" style={{ background: u.online ? '#10B981' : '#9AA1C4' }} />{u.online ? 'ออนไลน์' : u.must_change ? 'ยังไม่เคยเข้า' : 'ออฟไลน์'}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{timeLabel(u.last_seen)}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              {u.role === 'admin' && <button type="button" className="link" onClick={() => setOpen(open === u.id ? null : u.id)}>{open === u.id ? 'ปิดสิทธิ์' : 'ปรับสิทธิ์'}</button>}
              {u.id !== me.id && u.online && <button type="button" className="link" onClick={() => act(() => auth.forceLogout(u.id), `บังคับ ${u.login_id} ออกจากระบบแล้ว`)}>บังคับออก</button>}
              {u.id !== me.id && <button type="button" className="link" onClick={() => { setPwFor(pwFor === u.id ? null : u.id); setPwNew(''); }}>{pwFor === u.id ? 'ยกเลิก' : 'ตั้งรหัสใหม่'}</button>}
              {u.id !== me.id && <button type="button" className="link red" onClick={() => window.confirm(`ลบผู้ใช้ ${u.login_id}?`) && act(() => auth.removeUser(u.id), `ลบ ${u.login_id} แล้ว`)}>ลบ</button>}
            </td>
          </tr>,
          pwFor === u.id && (
            <tr key={u.id + '-pw'}>
              <td colSpan={6} style={{ background: '#F5F6FF' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
                  <label className="field" style={{ flex: '0 1 300px' }}>รหัสผ่านใหม่ของ {u.login_id} (อย่างน้อย 6 ตัว)
                    <input className="sel" type="text" autoComplete="new-password" value={pwNew} onChange={(e) => setPwNew(e.target.value)} autoFocus />
                  </label>
                  <button type="button" className="btn" onClick={() => act(async () => { const r = await auth.resetPassword(u.id, pwNew); setPwFor(null); return r; })}>บันทึกรหัสใหม่</button>
                  <small style={{ color: '#7A82A8', flex: '1 1 220px' }}>รหัสเดิมจะใช้ไม่ได้ทันที และถ้า {u.login_id} เปิดเว็บอยู่จะถูกออกจากระบบ</small>
                </div>
              </td>
            </tr>
          ),
          open === u.id && (
            <tr key={u.id + '-p'}>
              <td colSpan={6} style={{ background: '#F5F6FF' }}><PermEditor u={u} toggle={toggle} /></td>
            </tr>
          )
        ])}
      </Table>
    </>
  );
}

function PermEditor({ u, toggle }) {
  const groups = [...new Set(PERMS.map((p) => p.group))];
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, padding: '6px 0' }}>
      {groups.map((g) => (
        <fieldset key={g} style={{ border: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 240 }}>
          <legend style={{ fontWeight: 700, fontSize: 14, marginBottom: 6 }}>{g}</legend>
          {PERMS.filter((p) => p.group === g).map((p) => (
            <label key={p.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, minHeight: 32, cursor: 'pointer' }}>
              <input type="checkbox" checked={can(u, p.key)} onChange={() => toggle(u, p.key)} style={{ width: 20, height: 20, accentColor: '#5B6BE8' }} />
              {p.label}{p.money && <span className="pill" style={{ background: '#E6E9FB', color: '#3A46B5' }}>ค่าจ้าง</span>}
            </label>
          ))}
        </fieldset>
      ))}
      <small style={{ color: '#7A82A8', alignSelf: 'flex-end' }}>บันทึกทันทีที่ติ๊ก · แอดมินเห็นผลเมื่อโหลดหน้าใหม่</small>
    </div>
  );
}

// หน้า "บัญชีของฉัน" — ทุกคนเปลี่ยนรหัสผ่านตัวเองได้
export function Account({ me }) {
  const [f, setF] = useState({ old: '', a: '', b: '' });
  const [msg, setMsg] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setMsg(null);
    try {
      if (f.a !== f.b) throw new Error('รหัสผ่านใหม่ 2 ช่องไม่ตรงกัน');
      await auth.changePassword(f.old, f.a);
      logActivity('password');
      setF({ old: '', a: '', b: '' }); setMsg({ text: 'เปลี่ยนรหัสผ่านแล้ว' });
    } catch (e) { setMsg({ err: true, text: e.message }); }
  };
  return (
    <>
      <Banner kicker="เปลี่ยนรหัสผ่านของคุณ" title="บัญชีของฉัน" stats={[['ไอดี', me.login_id], ['ระดับ', me.role === 'master' ? 'มาสเตอร์' : 'แอดมิน']]} />
      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560 }}>
        <h2 style={{ margin: 0, fontSize: 18 }}>เปลี่ยนรหัสผ่าน</h2>
        <label className="field">รหัสผ่านเดิม<input className="sel" type="password" autoComplete="current-password" value={f.old} onChange={set('old')} /></label>
        <label className="field">รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)<input className="sel" type="password" autoComplete="new-password" value={f.a} onChange={set('a')} /></label>
        <label className="field">ยืนยันรหัสผ่านใหม่<input className="sel" type="password" autoComplete="new-password" value={f.b} onChange={set('b')} /></label>
        <div><button type="button" className="btn" onClick={save}>บันทึก</button></div>
        {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
      </section>
    </>
  );
}
