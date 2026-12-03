import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sb, configured, runSync, timeLabel, DEMO, fetchStatus, fetchEmployees } from './lib/supabase.js';
import Drivers from './pages/Drivers.jsx';
import Leave from './pages/Leave.jsx';
import Pay from './pages/Pay.jsx';
import Database from './pages/Database.jsx';
import Employees from './pages/Employees.jsx';
import Sales from './pages/Sales.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Status, { STATE, OVERALL } from './pages/Status.jsx';
import Login from './pages/Login.jsx';
import Users, { Account } from './pages/Users.jsx';
import Activity from './pages/Activity.jsx';
import { logActivity } from './lib/activity.js';
import { auth, can } from './lib/auth.js';

const PAGES = [
  { id: 'dash', label: 'แดชบอร์ด', color: '#F97316', icon: '📊', C: Dashboard },
  { id: 'sales', label: 'ยอดขาย', color: '#EA580C', icon: '💰', C: Sales },
  { id: 'drivers', label: 'คนขับ', color: '#18181B', icon: '🚚', C: Drivers },
  { id: 'leave', label: 'วันทำงาน / ลา', color: '#C2410C', icon: '📅', C: Leave },
  { id: 'pay', label: 'ค่าเที่ยว & ค่าจ้าง', color: '#F97316', icon: '💵', C: Pay },
  { id: 'emp', label: 'พนักงาน', color: '#27272A', icon: '👥', C: Employees },
  { id: 'db', label: 'ฐานข้อมูล', color: '#18181B', icon: '🗄️', C: Database },
  { id: 'status', label: 'สถานะระบบ', color: '#EA580C', icon: '📡', C: Status },
  { id: 'users', label: 'ผู้ใช้และสิทธิ์', color: '#18181B', icon: '🔐', C: Users, master: true },
  { id: 'activity', label: 'ประวัติการใช้งาน', color: '#27272A', icon: '📜', C: Activity, master: true },
  { id: 'account', label: 'บัญชีของฉัน', color: '#27272A', icon: '👤', C: Account, hidden: true, master: true }
];
const ONE_MINUTE = 60 * 1000;
const TWO_HOURS = 2 * 60 * 60 * 1000;

export default function App() {
  const [me, setMe] = useState(() => (DEMO ? auth.demoAs('master') : null)); // พรีวิว: ข้ามหน้าล็อกอิน
  const [ready, setReady] = useState(DEMO || !configured);
  useEffect(() => {
    if (ready) return;
    auth.current().then(setMe).catch(() => setMe(null)).finally(() => setReady(true));
  }, [ready]);
  if (!ready) return <div style={{ minHeight: '100vh', background: '#0C0A09' }} />;
  if (!configured) return <Shell me={null} setMe={setMe} />;
  if (!me) return <Login onDone={setMe} />;
  if (me.must_change) return <Login start="change" onDone={setMe} />;
  return <Shell key={me.id} me={me} setMe={setMe} />;
}

function Shell({ me, setMe }) {
  const [page, setPage] = useState('dash');
  const [navOpen, setNavOpen] = useState(false);
  const go = (id) => { setPage(id); setNavOpen(false); };
  const touch = useRef(null);
  const [employees, setEmployees] = useState([]);
  const [sources, setSources] = useState([]);
  const [month, setMonth] = useState('');
  const [version, setVersion] = useState(0); // เพิ่มทุกครั้งที่ข้อมูลเที่ยววิ่งเปลี่ยน
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    if (me && await auth.heartbeat().catch(() => false)) {
      await auth.signOut();
      window.alert('มาสเตอร์ให้ออกจากระบบ กรุณาเข้าสู่ระบบใหม่');
      setMe(null);
      return;
    }
    setChecking(true);
    const s = await fetchStatus();
    setStatus(s);
    setHistory((h) => [...h, { ms: s.roundtrip, state: s.overall }].slice(-40));
    setChecking(false);
  }, [me, setMe]);

  useEffect(() => {
    if (!configured) return;
    check();
    const t = setInterval(check, ONE_MINUTE);
    return () => clearInterval(t);
  }, [check, version]);

  const load = useCallback(async () => {
    const [emps, { data: srcs }] = await Promise.all([
      fetchEmployees({ activeOnly: true }).catch(() => []),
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

  const allowed = (p) => (p.master ? me?.role === 'master' : can(me, p.id));
  const visible = PAGES.filter((p) => !p.hidden && allowed(p));
  const cur = PAGES.find((p) => p.id === page && allowed(p)) || visible[0] || PAGES.find((p) => p.id === 'status');
  const logout = async () => { await logActivity('logout'); await auth.signOut(); setMe(null); };
  const latest = sources[0];
  // มือถือ/แท็บเล็ต: ปัดซ้าย-ขวาเพื่อเปลี่ยนหน้า (ไม่ทำงานเมื่อปัดในตารางที่เลื่อนแนวนอนได้ หรือในช่องกรอก)
  const swipeStart = (e) => {
    const t = e.touches[0];
    const scrollable = e.target.closest('.tbl-wrap, input, select, textarea');
    touch.current = scrollable || navOpen ? null : { x: t.clientX, y: t.clientY, at: Date.now() };
  };
  const swipeEnd = (e) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.5 || Date.now() - s.at > 700) return;
    const i = visible.findIndex((p) => p.id === cur.id);
    const next = visible[i + (dx < 0 ? 1 : -1)];
    if (next) { setPage(next.id); window.scrollTo({ top: 0 }); }
  };

  if (!configured) {
    return (
      <div style={{ padding: 32, maxWidth: 640 }}>
        <h1>Si-Rin</h1>
        <p>ยังไม่ได้ตั้งค่าฐานข้อมูล ใส่ VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY ตามคู่มือใน README.md</p>
      </div>
    );
  }

  const shared = { employees, sources, months, month, setMonth, version, reload: afterSync, status, history, recheck: check, checking, me, can: (k) => can(me, k) };

  return (
    <div className="app">
      <button type="button" className="menu-fab" aria-label="เปิดเมนู" onClick={() => setNavOpen(true)}>☰</button>
      <div className={'nav-scrim' + (navOpen ? ' on' : '')} onClick={() => setNavOpen(false)} />
      <nav className={'nav' + (navOpen ? ' open' : '')}>
        <button type="button" className="nav-toggle" aria-label="ปิดเมนู" onClick={() => setNavOpen(false)}>✕</button>
        <div className="brand">
          <div className="logo">S</div>
          <div><b>Si-Rin</b><small>ระบบจัดการดูแลภายใน</small></div>
        </div>
        {visible.map((p) => (
          <button key={p.id} type="button" className={'nav-btn' + (cur.id === p.id ? ' on' : '')}
            style={{ '--c': p.color }} onClick={() => go(p.id)}>
            <span className="nav-ico" aria-hidden="true">{p.icon}</span><span className="nav-lbl">{p.label}</span>
          </button>
        ))}
        <button type="button" className="conn" onClick={() => go('status')} aria-label="ดูสถานะระบบ">
          <span><i className={'dot' + (status?.overall === 'ok' ? ' live' : '')} style={{ background: STATE[status?.overall]?.color || '#94A3B8' }} />{status ? OVERALL[status.overall]?.[0] : 'กำลังเช็กระบบ…'}</span>
          <small>ดึงข้อมูลล่าสุด: {timeLabel(latest?.last_synced)}</small>
        </button>
        <div className="me">
          <button type="button" className="me-id" disabled={me.role !== 'master'} onClick={() => go('account')} aria-label="บัญชีของฉัน">
            <span className="me-av" aria-hidden="true">{me.login_id.slice(0, 1)}</span>
            <span className="nav-lbl"><b>{me.login_id}</b><small>{me.role === 'master' ? 'มาสเตอร์' : 'แอดมิน'}</small></span>
          </button>
          <button type="button" className="me-out" onClick={logout} aria-label="ออกจากระบบ" title="ออกจากระบบ"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg></button>
        </div>
      </nav>
      <main className="main" style={{ '--c': cur.color }} onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
        {DEMO && (
          <div className="msg" style={{ background: '#FEF3C7', color: '#92400E', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: '1 1 260px' }}>พรีวิว · ใช้ข้อมูลตัวอย่าง · ข้ามหน้าล็อกอินให้แล้ว</span>
            <span>ดูแบบ:</span>
            {[['master', 'มาสเตอร์'], ['admin', 'แอดมิน']].map(([r, t]) => (
              <button key={r} type="button" className={'btn' + (me.role === r ? '' : ' ghost')} style={{ minHeight: 36, padding: '0 14px', fontSize: 14, '--c': '#C2410C' }}
                aria-pressed={me.role === r} onClick={() => { setMe(auth.demoAs(r)); setPage('dash'); }}>{t}</button>
            ))}
          </div>
        )}
        <cur.C {...shared} />
      </main>
    </div>
  );
}
