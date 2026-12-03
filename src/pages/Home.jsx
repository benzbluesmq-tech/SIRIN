import { useEffect, useRef, useState } from 'react';
import { Logo, AddIcon, shrinkImage } from '../ui.jsx';

const KEY = 'sirin.home.wallpaper';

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
      const url = await shrinkImage(f); setBg(url);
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
        <button type="button" className="add-btn" onClick={() => file.current?.click()} aria-label={bg ? 'เปลี่ยนรูปพื้นหลัง' : 'ใส่รูปพื้นหลัง'} title={bg ? 'เปลี่ยนรูปพื้นหลัง' : 'ใส่รูปพื้นหลัง'}><AddIcon size={46} /></button>
        {bg && <button type="button" className="add-btn sm" onClick={clear} aria-label="ลบรูปพื้นหลัง" title="ลบรูปพื้นหลัง">✕</button>}
      </div>
      {err && <div className="msg err wp-err" role="alert">{err}</div>}
    </section>
  );
}
