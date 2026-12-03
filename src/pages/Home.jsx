import { useEffect, useState } from 'react';
import { Logo } from '../ui.jsx';

// หน้าแรกหลังล็อกอิน: วอลเปเปอร์ของระบบ
export default function Home({ me }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const date = now.toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  return (
    <section className="wallpaper" aria-label="หน้าแรก">
      <div className="wp-card">
        <Logo onLight style={{ width: '100%', maxWidth: 420, display: 'block', margin: '0 auto' }} />
        <div className="wp-time">{time}</div>
        <div className="wp-date">{date}</div>
        <div className="wp-hi">ยินดีต้อนรับ{me?.login_id ? ` · ${me.login_id}` : ''}</div>
        <small>กดปุ่ม ☰ เพื่อเปิดเมนู</small>
      </div>
    </section>
  );
}
