import { useState } from 'react';
import { auth } from '../lib/auth.js';
import { DEMO } from '../lib/supabase.js';

const box = { width: '100%', maxWidth: 400, background: '#fff', borderRadius: 22, padding: 28, display: 'flex', flexDirection: 'column', gap: 16, boxShadow: '0 20px 60px #0006' };

export default function Login({ onDone, start = 'id' }) {
  const [step, setStep] = useState(start); // id -> (มาสเตอร์) otp = รอกดลิงก์ในอีเมล -> change
  const [f, setF] = useState({ id: '', pw: '', pw1: '', pw2: '', otp: '' });
  const [email, setEmail] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const run = async (fn) => {
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
  const [master, setMaster] = useState(start !== 'id');
  const next = (r) => {
    if (r.step === 'done') return onDone(r.user);
    if (r.email) { setEmail(r.email); setMaster(true); }
    setStep(r.step);
  };

  const submit = (e) => {
    e.preventDefault();
    if (step === 'id') run(async () => next(await auth.signIn(f.id, f.pw)));
    if (step === 'change') run(async () => {
      if (f.pw1 !== f.pw2) throw new Error('รหัสผ่านใหม่ 2 ช่องไม่ตรงกัน');
      next(await auth.setFirstPassword(f.pw1));
    });
    if (step === 'otp' && DEMO) run(async () => next(await auth.demoOpenEmailLink()));
  };

  return (
    <div style={{ minHeight: '100vh', background: 'radial-gradient(circle at 20% 10%, #431407, #0C0A09 55%)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, '--c': '#F97316' }}>
      <form onSubmit={submit} style={box}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="logo">S</div>
          <div><b style={{ fontSize: 20 }}>Si-Rin</b><div style={{ fontSize: 13, color: '#71717A' }}>ระบบจัดการดูแลภายใน</div></div>
        </div>

        {master && <Steps step={step} />}

        {step === 'id' && <>
          <h1 style={{ margin: 0, fontSize: 22 }}>เข้าสู่ระบบ</h1>
          <label className="field">ไอดีผู้ใช้<input autoCapitalize="none" className="sel" autoComplete="username" value={f.id} onChange={set('id')} placeholder="เช่น Master0001" autoFocus /></label>
          <label className="field">รหัสผ่าน<input className="sel" type="password" autoComplete="current-password" value={f.pw} onChange={set('pw')} /></label>
        </>}

        {step === 'change' && <>
          <h1 style={{ margin: 0, fontSize: 22 }}>ตั้งรหัสผ่านใหม่</h1>
          <p style={{ margin: 0, fontSize: 14, color: '#52525B' }}>เข้าใช้ครั้งแรกด้วยรหัสชั่วคราว ต้องตั้งรหัสผ่านของตัวเองก่อน (อย่างน้อย 8 ตัว)</p>
          <label className="field">รหัสผ่านใหม่<input className="sel" type="password" autoComplete="new-password" value={f.pw1} onChange={set('pw1')} autoFocus /></label>
          <label className="field">ยืนยันรหัสผ่านใหม่<input className="sel" type="password" autoComplete="new-password" value={f.pw2} onChange={set('pw2')} /></label>
        </>}

        {step === 'otp' && <>
          <h1 style={{ margin: 0, fontSize: 22 }}>เช็กอีเมล</h1>
          <p style={{ margin: 0, fontSize: 15, color: '#3F3F46', lineHeight: 1.6 }}>
            ส่งลิงก์เข้าสู่ระบบไปที่ <b>{email}</b> แล้ว<br />เปิดอีเมลแล้วกดลิงก์ <b>"Sign in"</b> เว็บจะเข้าระบบให้เอง
          </p>
          <small style={{ color: '#71717A' }}>ลิงก์ใช้ได้ครั้งเดียว · ไม่เห็นอีเมล ให้ดูในโฟลเดอร์สแปม · ปิดหน้านี้ได้เลย</small>
          {DEMO && <div className="msg" style={{ background: '#FEF3C7', color: '#92400E' }}>พรีวิว: ไม่ได้ส่งอีเมลจริง กดปุ่มด้านล่างแทนการกดลิงก์</div>}
        </>}

        {err && <div className="msg err" role="alert">{err}</div>}
        {(step !== 'otp' || DEMO) && <button type="submit" className="btn" disabled={busy}>
          {busy ? 'กำลังตรวจสอบ…' : step === 'id' ? 'เข้าสู่ระบบ' : step === 'change' ? 'บันทึกรหัสใหม่และเข้าใช้' : 'จำลองการกดลิงก์ในอีเมล'}
        </button>}
        {step !== 'id' && <button type="button" className="link" onClick={() => { auth.signOut(); if (start !== 'id') onDone(null); setStep('id'); setMaster(false); setErr(null); }}>กลับไปหน้าแรก</button>}
        {DEMO && step === 'id' && (
          <small style={{ color: '#71717A' }}>บัญชีตัวอย่าง: <b>Master0001</b> / 123456 (มาสเตอร์ เข้าครั้งแรก) · <b>Admin0001</b> / Kx7mPq2R (แอดมิน)</small>
        )}
      </form>
    </div>
  );
}

function Steps({ step }) {
  const list = [['id', 'ไอดี'], ['otp', 'ลิงก์ในอีเมล'], ['change', 'รหัสใหม่']];
  const at = list.findIndex(([k]) => k === step);
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', gap: 6 }} aria-label="ขั้นตอน">
      {list.map(([k, t], i) => (
        <li key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: i <= at ? '#C2410C' : '#A1A1AA', fontWeight: i === at ? 700 : 500 }}>
          <span style={{ height: 4, borderRadius: 4, background: i <= at ? '#F97316' : '#E7E5E4' }} />{t}
        </li>
      ))}
    </ol>
  );
}
