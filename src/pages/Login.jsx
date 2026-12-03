import { Logo } from '../ui.jsx';
import { useState } from 'react';
import { auth } from '../lib/auth.js';
import { DEMO } from '../lib/supabase.js';

const box = { width: '100%', maxWidth: 400, background: '#fff', borderRadius: 22, padding: 28, display: 'flex', flexDirection: 'column', gap: 16, boxShadow: '0 20px 60px #0006' };

export default function Login({ onDone, start = 'id' }) {
  const [step, setStep] = useState(start); // id -> (รหัสชั่วคราว) change
  const [f, setF] = useState({ id: '', pw: '', pw1: '', pw2: '', otp: '' });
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
    if (r.step === 'change') setMaster(true);
    setStep(r.step);
  };

  const submit = (e) => {
    e.preventDefault();
    if (step === 'id') run(async () => next(await auth.signIn(f.id, f.pw)));
    if (step === 'change') run(async () => {
      if (f.pw1 !== f.pw2) throw new Error('รหัสผ่านใหม่ 2 ช่องไม่ตรงกัน');
      next(await auth.setFirstPassword(f.pw1));
    });
  };

  return (
    <div style={{ minHeight: '100vh', background: 'radial-gradient(700px 500px at 15% 10%, #8E9CF5aa, transparent 70%), radial-gradient(600px 500px at 90% 90%, #7FE0DEaa, transparent 70%), #E7EAF8', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, '--c': '#5B6BE8' }}>
      <form onSubmit={submit} style={box}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <Logo onLight style={{ width: '100%', maxWidth: 240 }} />
          <div><b style={{ fontSize: 20 }}>Si-Rin</b><div style={{ fontSize: 13, color: '#7A82A8' }}>ระบบจัดการดูแลภายใน</div></div>
        </div>

        {master && <Steps step={step} />}

        {step === 'id' && <>
          <h1 style={{ margin: 0, fontSize: 22 }}>เข้าสู่ระบบ</h1>
          <label className="field">ไอดีผู้ใช้<input autoCapitalize="none" className="sel" autoComplete="username" value={f.id} onChange={set('id')} placeholder="เช่น Master0001" autoFocus /></label>
          <label className="field">รหัสผ่าน<input className="sel" type="password" autoComplete="current-password" value={f.pw} onChange={set('pw')} /></label>
        </>}

        {step === 'change' && <>
          <h1 style={{ margin: 0, fontSize: 22 }}>ตั้งรหัสผ่านใหม่</h1>
          <p style={{ margin: 0, fontSize: 14, color: '#5A6290' }}>เข้าใช้ครั้งแรกด้วยรหัสชั่วคราว ต้องตั้งรหัสผ่านของตัวเองก่อน (อย่างน้อย 8 ตัว)</p>
          <label className="field">รหัสผ่านใหม่<input className="sel" type="password" autoComplete="new-password" value={f.pw1} onChange={set('pw1')} autoFocus /></label>
          <label className="field">ยืนยันรหัสผ่านใหม่<input className="sel" type="password" autoComplete="new-password" value={f.pw2} onChange={set('pw2')} /></label>
        </>}

        {err && <div className="msg err" role="alert">{err}</div>}
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'กำลังตรวจสอบ…' : step === 'id' ? 'เข้าสู่ระบบ' : 'บันทึกรหัสใหม่และเข้าใช้'}
        </button>
        {step !== 'id' && <button type="button" className="link" onClick={() => { auth.signOut(); if (start !== 'id') onDone(null); setStep('id'); setMaster(false); setErr(null); }}>กลับไปหน้าแรก</button>}
        {DEMO && step === 'id' && (
          <small style={{ color: '#7A82A8' }}>บัญชีตัวอย่าง: <b>Master0001</b> / Sirin@2569 (มาสเตอร์ รหัสชั่วคราว) · <b>Admin0001</b> / Kx7mPq2R (แอดมิน)</small>
        )}
      </form>
    </div>
  );
}

function Steps({ step }) {
  const list = [['id', 'ไอดี'], ['change', 'ตั้งรหัสใหม่']];
  const at = list.findIndex(([k]) => k === step);
  return (
    <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', gap: 6 }} aria-label="ขั้นตอน">
      {list.map(([k, t], i) => (
        <li key={k} style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: i <= at ? '#3A46B5' : '#9AA1C4', fontWeight: i === at ? 700 : 500 }}>
          <span style={{ height: 4, borderRadius: 4, background: i <= at ? '#5B6BE8' : '#E3E6F4' }} />{t}
        </li>
      ))}
    </ol>
  );
}
