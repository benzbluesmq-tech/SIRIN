import { useCallback, useEffect, useMemo, useState } from 'react';
import { sb, configured, runSync, timeLabel, DEMO } from './lib/supabase.js';
import { Icons } from './ui.jsx';
import Drivers from './pages/Drivers.jsx';
import Leave from './pages/Leave.jsx';
import Pay from './pages/Pay.jsx';
import Database from './pages/Database.jsx';
import Employees from './pages/Employees.jsx';
import Sales from './pages/Sales.jsx';
import Dashboard from './pages/Dashboard.jsx';

const PAGES = [
  { id: 'dash', label: 'แดชบอร์ด', color: '#4F46E5', icon: Icons.home, C: Dashboard },
  { id: 'sales', label: 'ยอดขาย', color: '#DB2777', icon: Icons.chart, C: Sales },
  { id: 'drivers', label: 'คนขับ', color: '#2563EB', icon: Icons.truck, C: Drivers },
  { id: 'leave', label: 'วันทำงาน / ลา', color: '#059669', icon: Icons.cal, C: Leave },
  { id: 'pay', label: 'ค่าเที่ยว & ค่าจ้าง', color: '#EA580C', icon: Icons.coin, C: Pay },
  { id: 'emp', label: 'พนักงาน', color: '#0D9488', icon: Icons.people, C: Employees },
  { id: 'db', label: 'ฐานข้อมูล', color: '#7C3AED', icon: Icons.db, C: Database }
];
const TWO_HOURS = 2 * 60 * 60 * 1000;

export default function App() {
  const [page, setPage] = useState('dash');
  const [employees, setEmployees] = useState([]);
  const [sources, setSources] = useState([]);
  const [month, setMonth] = useState('');
  const [version, setVersion] = useState(0); // เพิ่มทุกครั้งที่ข้อมูลเที่ยววิ่งเปลี่ยน

  const load = useCallback(async () => {
    const [{ data: emps }, { data: srcs }] = await Promise.all([
      sb.from('employees').select('*').eq('active', true).order('seq'),
      sb.from('sources').select('*').order('month', { ascending: false, nullsFirst: true })
    ]);
    setEmployees(emps || []);
    setSources(srcs || []);
    return srcs || [];
  }, []);

  const afterSync = useCallback(async () => {
    await load();
    setVersion((v) => v + 1);
  }, [load]);

  useEffect(() => {
    if (!configured) return;
    load().then((srcs) => {
      const months = srcs.map((s) => s.month).filter(Boolean);
      setMonth((m) => m || months[0] || '');
      // ดึงอัตโนมัติ: ไฟล์ล่าสุดของแต่ละชนิด ถ้ายังไม่เคยดึง หรือดึงไว้นานเกิน 2 ชม.
      const seen = new Set();
      for (const s of srcs) {
        const k = s.kind || 'trips';
        if (seen.has(k)) continue;
        seen.add(k);
        if (!s.last_synced || Date.now() - new Date(s.last_synced) > TWO_HOURS) {
          runSync({ sourceId: s.id }).then(afterSync).catch(afterSync);
        }
      }
    });
    const t = setInterval(() => runSync({}).then(afterSync).catch(() => {}), TWO_HOURS);
    return () => clearInterval(t);
  }, [load, afterSync]);

  const months = useMemo(() => [...new Set(sources.map((s) => s.month).filter(Boolean))].sort().reverse(), [sources]);
  useEffect(() => {
    if (!month && months[0]) setMonth(months[0]);
  }, [months, month]);

  const cur = PAGES.find((p) => p.id === page);
  const latest = sources[0];

  if (!configured) {
    return (
      <div style={{ padding: 32, maxWidth: 640 }}>
        <h1>Si-Rin</h1>
        <p>ยังไม่ได้ตั้งค่าฐานข้อมูล ใส่ VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY ตามคู่มือใน README.md</p>
      </div>
    );
  }

  const shared = { employees, sources, months, month, setMonth, version, reload: afterSync };

  return (
    <div className="app">
      <nav className="nav">
        <div className="brand">
          <div className="logo">S</div>
          <div><b>Si-Rin</b><small>ระบบจัดการดูแลภายใน</small></div>
        </div>
        {PAGES.map((p) => (
          <button key={p.id} type="button" className={'nav-btn' + (page === p.id ? ' on' : '')}
            style={{ '--c': p.color }} onClick={() => setPage(p.id)}>
            <span className="nav-ico">{p.icon}</span>{p.label}
          </button>
        ))}
        <div className="conn">
          <span><i className="dot" style={{ background: latest?.status === 'error' ? '#F87171' : '#34D399' }} />เชื่อมต่อ Google Sheet</span>
          <small>ดึงล่าสุด: {timeLabel(latest?.last_synced)}</small>
        </div>
      </nav>
      <main className="main" style={{ '--c': cur.color }}>
        {DEMO && <div className="msg" style={{ background: '#FEF3C7', color: '#92400E' }}>พรีวิว · ใช้ข้อมูลตัวอย่าง ข้อมูลจริงจะดึงจาก Google Sheet หลังขึ้นเว็บ</div>}
        <cur.C {...shared} />
      </main>
    </div>
  );
}
