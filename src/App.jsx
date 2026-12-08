import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sb, configured, runSync, timeLabel, DEMO, fetchStatus, fetchEmployees } from './lib/supabase.js';
import Drivers from './pages/Drivers.jsx';
import Leave from './pages/Leave.jsx';
import Pay from './pages/Pay.jsx';
import Database from './pages/Database.jsx';
import Employees from './pages/Employees.jsx';
import Sales from './pages/Sales.jsx';
import Shop from './pages/Shop.jsx';
import Concrete from './pages/Concrete.jsx';
import EmpShop from './pages/EmpShop.jsx';
import EmpConcrete from './pages/EmpConcrete.jsx';
import Home from './pages/Home.jsx';
import { STATE, OVERALL } from './pages/Status.jsx';
import Login from './pages/Login.jsx';
import Users, { Account } from './pages/Users.jsx';
import Activity from './pages/Activity.jsx';
import Reports, { ReportTopics } from './pages/Reports.jsx';
import { logActivity } from './lib/activity.js';
import { auth, can } from './lib/auth.js';
import { Logo, AddIcon, shrinkImage } from './ui.jsx';

const PAGES = [
  { id: 'home', label: 'หน้าแรก', color: '#4F5FD8', icon: '🏠', C: Home, hidden: true, always: true },
  { id: 'sales', label: 'ยอดขาย', color: '#5B6BE8', icon: '💰', C: Sales },
  { id: 'drivers', label: 'คนขับ', color: '#3A8FD8', icon: '🚚', C: Drivers },
  { id: 'leave', label: 'วันทำงาน / ลา', color: '#7C5CE0', icon: '📅', C: Leave },
  { id: 'shop', label: 'หน้าร้าน', color: '#5B6BE8', icon: '🏪', C: Shop, parent: 'leave', perm: 'leave' },
  { id: 'concrete', label: 'คอนกรีต', color: '#3A8FD8', icon: '🧱', C: Concrete, parent: 'leave', perm: 'leave' },
  { id: 'pay', label: 'ค่าเที่ยว & ค่าจ้าง', color: '#4F5FD8', icon: '💵', C: Pay },
  { id: 'emp', label: 'พนักงาน', color: '#3A46B5', icon: '👥', C: Employees },
  { id: 'emp_shop', label: 'หน้าร้าน', color: '#3A46B5', icon: '🏪', C: EmpShop, parent: 'emp', perm: 'emp' },
  { id: 'emp_concrete', label: 'คอนกรีต', color: '#3A46B5', icon: '🧱', C: EmpConcrete, parent: 'emp', perm: 'emp' },
  { id: 'reports', label: 'รายงานประจำวัน', color: '#3A8FD8', icon: '📄', C: Reports },
  { id: 'db', label: 'Data', color: '#3A8FD8', icon: '🗄️', C: Database, group: 'settings' },
  { id: 'report_topics', label: 'หัวข้อรายงาน', color: '#3A8FD8', icon: '🗂️', C: ReportTopics, master: true, group: 'settings' },
  { id: 'users', label: 'ผู้ใช้และสิทธิ์', color: '#3A46B5', icon: '🔐', C: Users, master: true, group: 'settings' },
  { id: 'activity', label: 'Log', color: '#5B6BE8', icon: '📜', C: Activity, master: true, group: 'settings' },
  { id: 'account', label: 'บัญชีของฉัน', color: '#3A46B5', icon: '👤', C: Account, hidden: true, master: true }
];
const GROUPS = [
  { id: 'settings', label: 'ตั้งค่า', icon: '⚙️' }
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
  const [page, setPage] = useState('home');
  const [navOpen, setNavOpen] = useState(false);
  // รูปโปรไฟล์: เก็บในเบราว์เซอร์แยกตามไอดีผู้ใช้
  const avKey = `sirin.avatar.${me.login_id}`;
  const [avatar, setAvatar] = useState(() => { try { return localStorage.getItem(avKey) || ''; } catch { return ''; } });
  const avFile = useRef(null);
  const saveAvatar = (url) => { setAvatar(url); try { url ? localStorage.setItem(avKey, url) : localStorage.removeItem(avKey); } catch { /* ไม่เป็นไร */ } };
  const pickAvatar = async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) saveAvatar(await shrinkImage(f, 256, true).catch(() => avatar)); };
  const [groupOpen, setGroupOpen] = useState({});
  const go = (id) => { setPage(id); setNavOpen(false); };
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
    if (me?.role !== 'master') return; // สถานะระบบ: มาสเตอร์เท่านั้น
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

  const allowed = (p) => (p.always ? true : p.master ? me?.role === 'master' : can(me, p.perm || p.id));
  const visible = PAGES.filter((p) => !p.hidden && allowed(p));
  const cur = PAGES.find((p) => p.id === page && allowed(p)) || visible[0] || PAGES[0];
  const logout = async () => { await logActivity('logout'); await auth.signOut(); setMe(null); };
  const latest = sources[0];
  // หน้าที่มีเมนูย่อยเป็นแค่ตัวเปิด/ปิดเมนู ไม่มีหน้าข้อมูลของตัวเอง
  const pages = visible.filter((p) => !visible.some((k) => k.parent === p.id));
  const idx = pages.findIndex((p) => p.id === cur.id);
  const prev = pages[idx - 1], next = pages[idx + 1];
  const goPage = (p) => { setPage(p.id); window.scrollTo({ top: 0, behavior: 'smooth' }); };

  if (!configured) {
    return (
      <div style={{ padding: 32, maxWidth: 640 }}>
        <h1>Si-Rin</h1>
        <p>ยังไม่ได้ตั้งค่าฐานข้อมูล ใส่ VITE_SUPABASE_URL และ VITE_SUPABASE_ANON_KEY ตามคู่มือใน README.md</p>
      </div>
    );
  }

  const shared = { goTo: (id) => setPage(id), canGo: (id) => visible.some((p) => p.id === id), employees, sources, months, month, setMonth, version, reload: afterSync, status, history, recheck: check, checking, me, can: (k) => can(me, k) };

  return (
    <div className="app">
      <button type="button" className="menu-fab" aria-label="เปิดเมนู" onClick={() => setNavOpen(true)}>☰</button>
      <div className={'nav-scrim' + (navOpen ? ' on' : '')} onClick={() => setNavOpen(false)} />
      <nav className={'nav' + (navOpen ? ' open' : '')}>
        <button type="button" className="nav-toggle" aria-label="ปิดเมนู" onClick={() => setNavOpen(false)}>✕</button>
        <button type="button" className="brand" onClick={() => go('home')} aria-label="กลับหน้าแรก" style={{ border: 0, background: 'none', cursor: 'pointer', textAlign: 'inherit' }}>
          <Logo onLight />
          <small>Si-Rin · ระบบจัดการดูแลภายใน</small>
        </button>
        <div className="profile">
          <div className="pf-wrap">
            <span className="pf-av" aria-hidden="true">{avatar ? <img src={avatar} alt="" /> : me.login_id.slice(0, 1)}</span>
            <input ref={avFile} type="file" accept="image/*" hidden onChange={pickAvatar} />
            <button type="button" className="pf-add" onClick={() => avFile.current?.click()} aria-label="เปลี่ยนรูปโปรไฟล์" title="เปลี่ยนรูปโปรไฟล์"><AddIcon size={30} /></button>
          </div>
          <button type="button" className="pf-name" disabled={me.role !== 'master'} onClick={() => go('account')} aria-label="บัญชีของฉัน">
            <b>{me.login_id} <i className="dot live" style={{ margin: 0, background: '#10B981' }} /></b>
            <small>Status : {me.role === 'master' ? 'Master' : 'Admin'}</small>
          </button>
          {avatar && <button type="button" className="link" style={{ fontSize: 12 }} onClick={() => saveAvatar('')}>ลบรูปโปรไฟล์</button>}
        </div>
        {visible.filter((p) => !p.group && !p.parent).map((p) => {
          const kids = visible.filter((k) => k.parent === p.id);
          const open = kids.length > 0 && (!!groupOpen[p.id] || kids.some((k) => k.id === cur.id));
          return (
            <Fragment key={p.id}>
              <button type="button" className={'nav-btn' + (cur.id === p.id ? ' on' : '') + (open ? ' open' : '')}
                style={{ '--c': p.color }} aria-expanded={kids.length ? open : undefined}
                onClick={() => (kids.length ? setGroupOpen((o) => ({ ...o, [p.id]: !o[p.id] })) : go(p.id))}>
                <span className="nav-ico" aria-hidden="true">{p.icon}</span><span className="nav-lbl">{p.label}</span>
                {kids.length > 0 && <span className="chev" aria-hidden="true">▼</span>}
              </button>
              {open && (
                <div className="nav-sub">
                  {kids.map((k) => (
                    <button key={k.id} type="button" className={'nav-btn child' + (cur.id === k.id ? ' on' : '')} onClick={() => go(k.id)}>
                      <span className="nav-ico" aria-hidden="true">{k.icon}</span><span className="nav-lbl">{k.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
        {GROUPS.map((g) => {
          const kids = visible.filter((p) => p.group === g.id);
          if (kids.length === 0) return null;
          const onKid = kids.some((k) => k.id === cur.id);
          const open = !!groupOpen[g.id] || onKid;
          return (
            <Fragment key={g.id}>
              <button type="button" className={'nav-btn' + (open ? ' open' : '') + (onKid ? ' on' : '')} aria-expanded={open} onClick={() => setGroupOpen((o) => ({ ...o, [g.id]: !o[g.id] }))}>
                <span className="nav-ico" aria-hidden="true">{g.icon}</span><span className="nav-lbl">{g.label}</span><span className="chev" aria-hidden="true">▼</span>
              </button>
              {open && (
                <div className="nav-sub">
                  {kids.map((p) => (
                    <button key={p.id} type="button" className={'nav-btn child' + (cur.id === p.id ? ' on' : '')} onClick={() => go(p.id)}>
                      <span className="nav-ico" aria-hidden="true">{p.icon}</span><span className="nav-lbl">{p.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </Fragment>
          );
        })}
        {me.role === 'master' ? (
          <button type="button" className="conn" onClick={() => go('db')} aria-label="ดูสถานะระบบ">
            <span><i className={'dot' + (status?.overall === 'ok' ? ' live' : '')} style={{ background: STATE[status?.overall]?.color || '#94A3B8' }} />{status ? OVERALL[status.overall]?.[0] : 'กำลังเช็กระบบ…'}</span>
            <small>ดึงข้อมูลล่าสุด: {timeLabel(latest?.last_synced)}</small>
          </button>
        ) : <div style={{ marginTop: 'auto' }} />}
        <button type="button" className="logout" onClick={logout}>
          <span className="nav-ico" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="M16 17l5-5-5-5" /><path d="M21 12H9" /></svg></span>Log Out
        </button>
      </nav>
      <main className="main" style={{ '--c': cur.color }}>
        {DEMO && (
          <div className="msg" style={{ background: '#FEF3C7', color: '#92400E', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <span style={{ flex: '1 1 260px' }}>พรีวิว · ใช้ข้อมูลตัวอย่าง · ข้ามหน้าล็อกอินให้แล้ว</span>
            <span>ดูแบบ:</span>
            {[['master', 'มาสเตอร์'], ['admin', 'แอดมิน']].map(([r, t]) => (
              <button key={r} type="button" className={'btn' + (me.role === r ? '' : ' ghost')} style={{ minHeight: 36, padding: '0 14px', fontSize: 14, '--c': '#3A46B5' }}
                aria-pressed={me.role === r} onClick={() => { setMe(auth.demoAs(r)); setPage('home'); }}>{t}</button>
            ))}
          </div>
        )}
        <cur.C {...shared} />
      </main>
      {prev && (
        <button type="button" className="pager left" onClick={() => goPage(prev)} aria-label={`ไปหน้า ${prev.label}`}>
          <span className="arr" aria-hidden="true">‹</span><span className="plbl"><small>ก่อนหน้า</small>{prev.label}</span>
        </button>
      )}
      {next && (
        <button type="button" className="pager right" onClick={() => goPage(next)} aria-label={`ไปหน้า ${next.label}`}>
          <span className="plbl"><small>ถัดไป</small>{next.label}</span><span className="arr" aria-hidden="true">›</span>
        </button>
      )}
    </div>
  );
}
