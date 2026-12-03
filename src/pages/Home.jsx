import { useEffect, useRef, useState } from 'react';
import { Logo } from '../ui.jsx';

const KEY = 'sirin.home.wallpaper';
// ย่อรูปก่อนเก็บ (กว้างสุด 1920px) เพื่อไม่ให้เกินพื้นที่เบราว์เซอร์
const shrink = (file) => new Promise((ok, bad) => {
  const img = new Image();
  img.onload = () => {
    const k = Math.min(1, 1920 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => bad(new Error('เปิดรูปไม่ได้'));
  img.src = URL.createObjectURL(file);
});

// หน้าแรกหลังล็อกอิน: เลเยอร์หลัง = รูปพื้นหลัง · เลเยอร์หน้า = การ์ดเบลอ
export default function Home({ me }) {
  const [now, setNow] = useState(new Date());
  const [bg, setBg] = useState(() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } });
  const [err, setErr] = useState('');
  const file = useRef(null);
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setErr('');
    try {
      const url = await shrink(f); setBg(url);
      try { localStorage.setItem(KEY, url); } catch { setErr('รูปใหญ่เกินไป ใช้ได้เฉพาะรอบนี้ (ไม่ถูกจำไว้)'); }
    } catch (x) { setErr(x.message); }
  };
  const clear = () => { setBg(''); try { localStorage.removeItem(KEY); } catch { /* ไม่เป็นไร */ } };
  const date = now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  return (
    <section className="wallpaper" aria-label="หน้าแรก">
      <div className={'wp-bg' + (bg ? ' has' : '')} style={bg ? { backgroundImage: `url(${bg})` } : undefined} aria-hidden="true" />
      <div className="wp-card">
        <Logo onLight style={{ width: '100%', maxWidth: 420, display: 'block', margin: '0 auto' }} />
        <div className="wp-time">{time}</div>
        <div className="wp-date">{date}</div>
        <div className="wp-hi">ยินดีต้อนรับ{me?.login_id ? ` · ${me.login_id}` : ''}</div>
      </div>
      <div className="wp-tools">
        <input ref={file} type="file" accept="image/*" hidden onChange={pick} />
        <button type="button" className="wp-btn" onClick={() => file.current?.click()}>🖼️ {bg ? 'เปลี่ยนรูปพื้นหลัง' : 'ใส่รูปพื้นหลัง'}</button>
        {bg && <button type="button" className="wp-btn" onClick={clear}>ลบรูป</button>}
      </div>
      {err && <div className="msg err wp-err" role="alert">{err}</div>}
    </section>
  );
}
