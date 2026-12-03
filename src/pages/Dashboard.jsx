import { useEffect, useMemo, useRef, useState } from 'react';
import { fetchSales, fetchSalesRange, fetchTarget, monthLabel, baht } from '../lib/supabase.js';
import { MonthSelect } from '../ui.jsx';
import YearTarget from './YearTarget.jsx';

// สีแพล้น (ผ่านการตรวจสีสำหรับผู้มีภาวะตาบอดสีแล้ว)
export const PLANT_COLOR = { 1: '#5B6BE8', 2: '#2BB8BE' };
const THIS = '#4F5FD8';
const LAST = '#5CD1CF';
const q = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 1 });
const norm = (s) => String(s || '').replace(/\s/g, '');
const dim = (m) => { const [y, mo] = m.split('-').map(Number); return new Date(y, mo, 0).getDate(); };
const prevMonth = (m) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const daily = (sales, m) => {
  const a = Array(dim(m)).fill(0);
  for (const s of sales) { const d = Number(String(s.date).slice(8, 10)); if (d >= 1 && d <= a.length) a[d - 1] += Number(s.queue); }
  return a;
};
const niceStep = (max) => { const raw = Math.max(1, max) / 4; const p = 10 ** Math.floor(Math.log10(raw)); const f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };

/* ---------- กราฟแท่งรายวัน (เดือนนี้ vs เดือนก่อน) ---------- */
function DayChart({ month, cur, prev }) {
  const [hover, setHover] = useState(null);
  const W = 900, H = 290, L = 44, R = 8, T = 14, B = 28;
  const n = cur.length, pw = W - L - R, ph = H - T - B, gw = pw / n, bw = Math.min(14, gw * 0.34);
  const step = niceStep(Math.max(...cur, ...prev, 1));
  const top = step * 4, y = (v) => T + ph - (v / top) * ph;
  const sum = (a) => a.reduce((x, v) => x + v, 0);
  return (
    <div>
      <div style={{ overflowX: 'auto', paddingTop: 4 }}>
        <div style={{ position: 'relative', minWidth: 640 }}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`ยอดคิวรายวัน ${monthLabel(month)} เทียบเดือนก่อน`}>
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i}>
                <line x1={L} x2={W - R} y1={y(step * i)} y2={y(step * i)} stroke="#E6E9F5" strokeDasharray={i ? '4 4' : '0'} />
                <text x={L - 8} y={y(step * i) + 4} textAnchor="end" fontSize="11" fill="#7A82A8">{q(step * i)}</text>
              </g>
            ))}
            {cur.map((v, i) => {
              const x = L + gw * i + gw / 2;
              return (
                <g key={i}>
                  {hover === i && <rect x={L + gw * i} y={T} width={gw} height={ph} rx="8" fill="#4F5FD81a" />}
                  <rect x={x - bw - 1} y={y(v)} width={bw} height={Math.max(0, T + ph - y(v))} rx="4" fill={THIS} />
                  <rect x={x + 1} y={y(prev[i] || 0)} width={bw} height={Math.max(0, T + ph - y(prev[i] || 0))} rx="4" fill={LAST} />
                  <text x={x} y={H - 8} textAnchor="middle" fontSize="11" fill={hover === i ? THIS : '#7A82A8'} fontWeight={hover === i ? 700 : 400}>{i + 1}</text>
                  <rect x={L + gw * i} y={T} width={gw} height={ph + B} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)} />
                </g>
              );
            })}
          </svg>
          {hover != null && (
            <div className="tip" style={{ left: `${((L + gw * (hover + 0.5)) / W) * 100}%` }}>
              <span className="tip-av">{hover + 1}</span>
              <div><b>วันที่ {hover + 1}</b>
                <small>เดือนนี้ {q(cur[hover])} คิว · เดือนก่อน {q(prev[hover] || 0)} คิว</small></div>
            </div>
          )}
        </div>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '8px 28px', marginTop: 10, fontSize: 14, color: '#5A6290' }}>
        <span><i className="dot" style={{ background: THIS }} />เดือนนี้ <b style={{ marginLeft: 8, color: '#252B5C' }}>{q(sum(cur))} คิว</b></span>
        <span><i className="dot" style={{ background: LAST }} />เดือนก่อน <b style={{ marginLeft: 8, color: '#252B5C' }}>{q(sum(prev))} คิว</b></span>
      </div>
    </div>
  );
}

/* ---------- วงแหวน % / เกจครึ่งวงกลม ---------- */
function Ring({ pct, color = THIS }) {
  const r = 22, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
      <circle cx="28" cy="28" r={r} fill="none" stroke="#E6E9F5" strokeWidth="5" />
      <circle cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(p / 100) * c} ${c}`} transform="rotate(-90 28 28)" />
      <circle cx="28" cy="28" r="9" fill="none" stroke={color} strokeWidth="2" opacity=".35" />
      <circle cx="28" cy="28" r="3" fill={color} />
    </svg>
  );
}
function Gauge({ value, max }) {
  const pct = max ? Math.min(100, (value / max) * 100) : 0;
  const ang = Math.PI - (Math.PI * pct) / 100;
  const px = 90 + 70 * Math.cos(ang), py = 90 - 70 * Math.sin(ang);
  return (
    <svg viewBox="0 0 180 112" width="100%" style={{ maxWidth: 220 }} role="img" aria-label={`${q(value)} จาก ${q(max)} คิว`}>
      <defs><linearGradient id="gg" x1="0" x2="1"><stop offset="0" stopColor="#7B8AF0" /><stop offset="1" stopColor="#4F5FD8" /></linearGradient></defs>
      <path d="M20 90 A70 70 0 0 1 160 90" fill="none" stroke="#E6E9F5" strokeWidth="9" strokeLinecap="round" />
      <path d="M20 90 A70 70 0 0 1 160 90" pathLength="100" fill="none" stroke="url(#gg)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${pct} 100`} />
      {max > 0 && <circle cx={px} cy={py} r="6" fill="#fff" stroke="#4F5FD8" strokeWidth="3" />}
      <text x="90" y="82" textAnchor="middle" fontSize="11" fill="#7A82A8">คิวเดือนนี้</text>
      <text x="90" y="104" textAnchor="middle" fontSize="24" fontWeight="700" fill="#252B5C">{q(value)}</text>
      <text x="14" y="108" fontSize="10" fill="#9AA1C4">0</text>
      <text x="166" y="108" fontSize="10" fill="#9AA1C4" textAnchor="end">{max ? q(max) : ''}</text>
    </svg>
  );
}
function Spark({ data, color }) {
  const mx = Math.max(1, ...data), w = 96, h = 28;
  const pts = data.map((v, i) => `${(i / Math.max(1, data.length - 1)) * w},${h - 3 - (v / mx) * (h - 6)}`).join(' ');
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /></svg>;
}

/* ---------- การ์ดรายการเลื่อนได้ (แบบ Folder Data) ---------- */
function ListCard({ title, sub, head, search, setSearch, children, empty }) {
  const box = useRef(null);
  return (
    <section className="card side-card">
      <div className="side-head"><div><h2>{title}</h2><small>{sub}</small></div>{head}</div>
      {setSearch && (
        <label className="search"><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหา…" aria-label="ค้นหา" /><span aria-hidden="true">🔍</span></label>
      )}
      <div className="side-list" ref={box}>{children}{empty}</div>
      <button type="button" className="btn scroll-btn" onClick={() => box.current?.scrollBy({ top: 150, behavior: 'smooth' })}>เลื่อนดูเพิ่ม ↓</button>
    </section>
  );
}
const Item = ({ icon, color, title, sub, value, valueSub }) => (
  <div className="item">
    <span className="item-ic" style={{ background: `linear-gradient(135deg,${color}aa,${color})` }}>{icon}</span>
    <div className="item-tx"><b>{title}</b><small>{sub}</small></div>
    <div className="item-val"><b>{value}</b><small>{valueSub}</small></div>
  </div>
);

export default function Dashboard({ months, month, setMonth, version, employees, me, goTo, canGo }) {
  const [sales, setSales] = useState([]);
  const [prevSales, setPrevSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [year, setYear] = useState({ queue: 0, amount: 0, target: null });
  const [sortBy, setSortBy] = useState('queue');
  const [sellSort, setSellSort] = useState('queue');
  const [sel, setSel] = useState(null);
  const [cq, setCq] = useState('');
  const [tab, setTab] = useState('all');

  useEffect(() => {
    if (!month) return;
    let live = true;
    setLoading(true);
    Promise.all([fetchSales(month), fetchSales(prevMonth(month)).catch(() => [])])
      .then(([s, p]) => { if (live) { setSales(s); setPrevSales(p); } })
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [month, version]);

  const yr = Number((month || new Date().toISOString()).slice(0, 4));
  useEffect(() => {
    let live = true;
    Promise.all([fetchSalesRange(`${yr}-01-01`, `${yr}-12-31`), fetchTarget(yr)]).then(([s, t]) => {
      if (live) setYear({ queue: s.reduce((a, x) => a + Number(x.queue), 0), amount: s.reduce((a, x) => a + Number(x.total || 0), 0), target: t });
    }).catch(() => {});
    return () => { live = false; };
  }, [yr, version]);

  const stat = useMemo(() => {
    const plant = { 1: { queue: 0, total: 0, jobs: 0 }, 2: { queue: 0, total: 0, jobs: 0 } };
    const cust = {}, sellers = {}, sites = { 1: {}, 2: {} };
    const dm = month ? dim(month) : 30;
    for (const s of sales) {
      const pl = s.plant === 2 ? 2 : 1;
      const p = plant[pl];
      p.queue += Number(s.queue); p.total += Number(s.total || 0); p.jobs += 1;
      const k = norm(s.customer) || 'ไม่ระบุ';
      const c = (cust[k] ||= { name: s.customer || 'ไม่ระบุ', queue: 0, total: 0, jobs: 0, p1: 0, p2: 0 });
      c.queue += Number(s.queue); c.total += Number(s.total || 0); c.jobs += 1; c[pl === 2 ? 'p2' : 'p1'] += Number(s.queue);
      const sk = s.salesperson || 'ไม่ระบุ';
      const se = (sellers[sk] ||= { name: sk, queue: 0, total: 0, jobs: 0, days: Array(dm).fill(0) });
      se.queue += Number(s.queue); se.total += Number(s.total || 0); se.jobs += 1;
      const d = Number(String(s.date).slice(8, 10)); if (d >= 1 && d <= dm) se.days[d - 1] += Number(s.queue);
      const st = String(s.site || 'ไม่ระบุ').trim() || 'ไม่ระบุ';
      const so = (sites[pl][st] ||= { name: st, queue: 0, jobs: 0, plant: pl });
      so.queue += Number(s.queue); so.jobs += 1;
    }
    const queue = plant[1].queue + plant[2].queue;
    const total = plant[1].total + plant[2].total;
    return { plant, queue, total, jobs: sales.length, customers: Object.values(cust), sellers: Object.values(sellers), sites };
  }, [sales, month]);

  const cur = useMemo(() => (month ? daily(sales, month) : []), [sales, month]);
  const prev = useMemo(() => { if (!month) return []; const a = daily(prevSales, prevMonth(month)); return cur.map((_, i) => a[i] || 0); }, [prevSales, month, cur]);

  const top = [...stat.customers].filter((c) => !cq.trim() || norm(c.name).includes(norm(cq))).sort((a, b) => b[sortBy] - a[sortBy]).slice(0, 10);
  const sellers = [...stat.sellers].sort((a, b) => b[sellSort] - a[sellSort]);
  const chosen = sellers.find((s) => s.name === sel) || sellers[0];
  const siteList = Object.values(tab === 'all' ? { ...stat.sites[1], ...Object.fromEntries(Object.entries(stat.sites[2]).map(([k, v]) => [`2|${k}`, v])) } : stat.sites[tab]).sort((a, b) => b.queue - a.queue).slice(0, 12);
  const pct = (n) => (stat.queue ? Math.round((n / stat.queue) * 100) : 0);
  const tq = Number(year.target?.queue) || 0, ta = Number(year.target?.amount) || 0;
  const monthGoal = tq ? Math.round(tq / 12) : 0;
  const avgDay = cur.length ? stat.queue / cur.length : 0;
  const thYear = yr + 543;

  // ---------- จัดหน้า: ซ่อน / ย้ายช่อง (จำค่าไว้ในเบราว์เซอร์) ----------
  const DEFAULT = { main: ['chart', 'sellers', 'target', 'gauge', 'year'], side: ['customers', 'plants'], hidden: [] };
  const [layout, setLayout] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem('sirin.dash.layout') || 'null');
      const all = [...DEFAULT.main, ...DEFAULT.side];
      if (v && all.every((k) => [...v.main, ...v.side, ...v.hidden].includes(k))) return v;
    } catch { /* ไม่เป็นไร */ }
    return DEFAULT;
  });
  const [edit, setEdit] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [copied, setCopied] = useState(false);
  const save = (l) => { setLayout(l); try { localStorage.setItem('sirin.dash.layout', JSON.stringify(l)); } catch { /* ไม่เป็นไร */ } };
  const colOf = (id) => (layout.main.includes(id) ? 'main' : layout.side.includes(id) ? 'side' : null);
  const move = (id, dir) => { // ขึ้น/ลงในคอลัมน์เดิม
    const c = colOf(id); if (!c) return;
    const a = [...layout[c]]; const i = a.indexOf(id); const j = i + dir;
    if (j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]]; save({ ...layout, [c]: a });
  };
  const swapCol = (id) => { const c = colOf(id); if (!c) return; const o = c === 'main' ? 'side' : 'main'; save({ ...layout, [c]: layout[c].filter((x) => x !== id), [o]: [...layout[o], id] }); };
  const hide = (id) => save({ main: layout.main.filter((x) => x !== id), side: layout.side.filter((x) => x !== id), hidden: [...layout.hidden, id] });
  const show = (id) => save({ ...layout, hidden: layout.hidden.filter((x) => x !== id), main: [...layout.main, id] });
  const drop = (target, col) => { // ลากไปวางก่อน target (หรือท้ายคอลัมน์)
    if (!dragId || dragId === target) return;
    const strip = (a) => a.filter((x) => x !== dragId);
    const l = { main: strip(layout.main), side: strip(layout.side), hidden: layout.hidden };
    const arr = l[col]; const at = target ? arr.indexOf(target) : -1;
    arr.splice(at < 0 ? arr.length : at, 0, dragId); save(l); setDragId(null);
  };

  const W = {
    chart: { title: 'กราฟยอดคิวรายวัน', basis: '100%', node: (
      <section className="card" style={{ padding: 22 }}>
        <div className="side-head"><div><h2>ยอดคิวรายวัน</h2><small>{monthLabel(month)} เทียบเดือนก่อน · แตะแท่งเพื่อดูรายละเอียด</small></div></div>
        <DayChart month={month} cur={cur} prev={prev} />
      </section>) },
    sellers: { title: 'ตารางยอดขายรายเซลล์', basis: '100%', node: (
      <section className="card" style={{ padding: 22, minWidth: 0 }}>
        <div className="side-head" style={{ flexWrap: 'wrap' }}>
          <div><h2>ยอดขายรายเซลล์</h2><small>{monthLabel(month)} · แตะแถวเพื่อดูกราฟรายวัน</small></div>
          <div className="chips"><span>เรียงตาม:</span>
            {[['queue', 'คิว'], ['total', 'ยอดเงิน']].map(([k, t]) => (
              <button key={k} type="button" className={sellSort === k ? 'on' : ''} onClick={() => setSellSort(k)}>{t}</button>
            ))}
          </div>
        </div>
        <div className="tbl-wrap">
          <table className="plain">
            <thead><tr><th>ที่</th><th>เซลล์</th><th>งาน</th><th>คิว</th><th>ยอดเงิน</th><th>สัดส่วน</th><th>กราฟรายวัน</th></tr></thead>
            <tbody>
              {sellers.map((s, i) => (
                <tr key={s.name} className={chosen?.name === s.name ? 'row-sel' : ''} onClick={() => setSel(s.name)} style={{ cursor: 'pointer' }}>
                  <td>{String(i + 1).padStart(2, '0')}</td>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{s.name}</td>
                  <td>{s.jobs}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{q(s.queue)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{baht(s.total)} ฿</td>
                  <td><span className="pill" style={{ background: chosen?.name === s.name ? '#ffffff33' : '#E6E9FB', color: chosen?.name === s.name ? '#fff' : '#3A46B5' }}>{pct(s.queue)}%</span></td>
                  <td><Spark data={s.days} color={chosen?.name === s.name ? '#fff' : '#10B981'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>) },
    target: { title: 'วงแหวนเป้าประจำปี', basis: '260px', node: (
      <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
        {[['เป้าจำนวนคิว', year.queue, tq, 'คิว', q, THIS], ['เป้ายอดเงิน', year.amount, ta, '฿', baht, '#2BB8BE']].map(([label, done, goal, unit, fmt, col]) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Ring pct={goal ? (done / goal) * 100 : 0} color={col} />
            <div style={{ minWidth: 0 }}>
              <b style={{ fontSize: 22, color: '#252B5C' }}>{goal ? `${((done / goal) * 100).toLocaleString('th-TH', { maximumFractionDigits: 1 })}%` : '—'}</b>
              <small style={{ display: 'block', color: '#7A82A8', fontSize: 12 }}>{label} ปี {thYear}</small>
              <small style={{ display: 'block', color: '#9AA1C4', fontSize: 11 }}>{fmt(done)} / {goal ? fmt(goal) : 'ยังไม่ตั้งเป้า'} {unit}</small>
            </div>
          </div>
        ))}
      </section>) },
    gauge: { title: 'เกจคิวเดือนนี้', basis: '260px', node: (
      <section className="card" style={{ padding: '14px 18px 16px', textAlign: 'center', height: '100%' }}>
        <Gauge value={stat.queue} max={monthGoal || Math.ceil((prev.reduce((a, v) => a + v, 0) || stat.queue) * 1.25)} />
        <span className="pill" style={{ background: 'linear-gradient(135deg,#7B8AF0,#4F5FD8)', color: '#fff', padding: '5px 14px' }}>เฉลี่ย {q(avgDay)} คิว/วัน</span>
        <small style={{ display: 'block', color: '#9AA1C4', marginTop: 6 }}>{monthGoal ? `เป้าเฉลี่ยเดือนละ ${q(monthGoal)} คิว` : 'ยังไม่ตั้งเป้าประจำปี'}</small>
      </section>) },
    year: { title: 'เป้ายอดขายประจำปี + สัดส่วนเซลล์', basis: '100%', node: (
      <YearTarget year={yr} employees={employees || []} version={version} isMaster={me?.role === 'master'} />) },
    customers: { title: 'ลูกค้าสูงสุด', basis: '100%', node: (
      <ListCard title="ลูกค้าสูงสุด" sub="10 อันดับแรก" search={cq} setSearch={setCq}
        head={<select className="mini-sel" value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label="เรียงตาม"><option value="queue">จำนวนคิว</option><option value="total">ยอดเงิน</option></select>}
        empty={!top.length && <div className="empty-s">ไม่พบลูกค้า</div>}>
        {top.map((c, i) => (
          <Item key={c.name} icon={i + 1} color={i === 0 ? '#4F5FD8' : i < 3 ? '#5CD1CF' : '#9AA7F5'} title={c.name}
            sub={`${c.jobs} งาน · แพล้น 1: ${q(c.p1)} · แพล้น 2: ${q(c.p2)}`} value={sortBy === 'queue' ? `${q(c.queue)} คิว` : `${baht(c.total)} ฿`} valueSub={sortBy === 'queue' ? `${baht(c.total)} ฿` : `${q(c.queue)} คิว`} />
        ))}
      </ListCard>) },
    plants: { title: 'หน้างานแยกแพล้น', basis: '100%', node: (
      <ListCard title="หน้างานแยกแพล้น" sub={`แพล้น 1 ${q(stat.plant[1].queue)} คิว · แพล้น 2 ${q(stat.plant[2].queue)} คิว`}
        head={<span aria-hidden="true" style={{ color: '#7A82A8', fontSize: 20, letterSpacing: 2 }}>···</span>}>
        <div className="tabs">
          {[['all', 'ทั้งหมด'], [1, 'แพล้น 1'], [2, 'แพล้น 2']].map(([k, t]) => (
            <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>
          ))}
        </div>
        {siteList.map((s, i) => (
          <Item key={`${s.plant}-${s.name}`} icon={i + 1} color={PLANT_COLOR[s.plant]} title={s.name}
            sub={`${s.jobs} งาน · แพล้น ${s.plant}`} value={`${q(s.queue)} คิว`} valueSub={`${pct(s.queue)}%`} />
        ))}
      </ListCard>) }
  };

  const wrap = (id) => {
    const w = W[id]; if (!w) return null;
    if (!edit) return <div key={id} className="wg" style={{ flex: `1 1 ${w.basis}`, minWidth: 0 }}>{w.node}</div>;
    const col = colOf(id);
    return (
      <div key={id} className={'wg editing' + (dragId === id ? ' dragging' : '')} style={{ flex: `1 1 ${w.basis}`, minWidth: 0 }}
        draggable onDragStart={(e) => { setDragId(id); e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', id); } catch { /* ไม่เป็นไร */ } }}
        onDragEnd={() => setDragId(null)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(id, col); }}>
        <div className="wg-bar" role="toolbar" aria-label={`จัดการช่อง ${w.title}`}>
          <span className="wg-grip" title="ลากเพื่อย้าย">⠿ {w.title}</span>
          <button type="button" onClick={() => move(id, -1)} aria-label="เลื่อนขึ้น" title="เลื่อนขึ้น">▲</button>
          <button type="button" onClick={() => move(id, 1)} aria-label="เลื่อนลง" title="เลื่อนลง">▼</button>
          <button type="button" onClick={() => swapCol(id)} aria-label="ย้ายไปอีกฝั่ง" title="ย้ายไปอีกฝั่ง">⇄</button>
          <button type="button" className="x" onClick={() => hide(id)} aria-label="ซ่อนช่องนี้" title="ซ่อนช่องนี้">✕</button>
        </div>
        <div className="wg-body">{w.node}</div>
      </div>
    );
  };

  const summary = () => `เลย์เอาต์แดชบอร์ด\nคอลัมน์ซ้าย (ใหญ่): ${layout.main.map((k) => W[k].title).join(' → ') || '-'}\nคอลัมน์ขวา: ${layout.side.map((k) => W[k].title).join(' → ') || '-'}\nซ่อน: ${layout.hidden.map((k) => W[k].title).join(', ') || '-'}`;
  const copy = async () => { try { await navigator.clipboard.writeText(summary()); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('คัดลอกข้อความนี้', summary()); } };

  return (
    <>
      <header className="banner hero">
        <div style={{ flex: '1 1 320px' }}>
          <span className="k">ภาพรวมยอดขาย · {monthLabel(month)}</span>
          <h1>แดชบอร์ดยอดขาย</h1>
          <p>ยอดขาย {baht(stat.total)} ฿ จาก {stat.jobs} งาน · ลูกค้า {stat.customers.length} ราย</p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 14 }}>
            {(!canGo || canGo('sales')) && <button type="button" className="btn" onClick={() => goTo?.('sales')}>ดูยอดขาย</button>}
            {(!canGo || canGo('pay')) && <button type="button" className="btn ghost" onClick={() => goTo?.('pay')}>ค่าเที่ยว &amp; ค่าจ้าง</button>}
            <button type="button" className={'btn ghost' + (edit ? ' active' : '')} aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? '✓ เสร็จสิ้นการจัดหน้า' : '✏️ จัดหน้า'}</button>
          </div>
        </div>
        <div className="stats" style={{ flex: '0 1 300px', flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="hero-month"><MonthSelect months={months} value={month} onChange={setMonth} /></div>
        </div>
      </header>

      {edit && (
        <section className="card edit-panel" role="region" aria-label="จัดหน้าแดชบอร์ด">
          <div>
            <b>โหมดจัดหน้า</b>
            <small>ลากช่องไปวาง หรือใช้ปุ่ม ▲ ▼ ⇄ · กด ✕ เพื่อซ่อน · จำค่าไว้ในเบราว์เซอร์นี้</small>
          </div>
          <div className="hidden-list">
            {layout.hidden.length ? (<><span>ช่องที่ซ่อน:</span>{layout.hidden.map((k) => <button key={k} type="button" className="chip-add" onClick={() => show(k)}>＋ {W[k].title}</button>)}</>) : <span>ยังไม่ได้ซ่อนช่องใด</span>}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn ghost" style={{ minHeight: 38, padding: '0 16px' }} onClick={() => save(DEFAULT)}>รีเซ็ต</button>
            <button type="button" className="btn ghost" style={{ minHeight: 38, padding: '0 16px' }} onClick={copy}>{copied ? 'คัดลอกแล้ว ✓' : 'คัดลอกสรุปเลย์เอาต์'}</button>
          </div>
        </section>
      )}

      {!loading && !sales.length ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: '#7A82A8' }}>
          ยังไม่มีข้อมูลยอดขายเดือนนี้ · เพิ่มไฟล์ตารางงานในหน้า Data
        </div>
      ) : (
        <div className={'dash' + (layout.side.length ? '' : ' one')}>
          <div className={'dash-main' + (edit ? ' zone' : '')} onDragOver={(e) => edit && e.preventDefault()} onDrop={() => edit && drop(null, 'main')}>
            {layout.main.map(wrap)}
            {edit && !layout.main.length && <div className="empty-zone">ลากช่องมาวางที่นี่</div>}
          </div>
          {(layout.side.length > 0 || edit) && (
            <aside className={'dash-side' + (edit ? ' zone' : '')} onDragOver={(e) => edit && e.preventDefault()} onDrop={() => edit && drop(null, 'side')}>
              {layout.side.map(wrap)}
              {edit && !layout.side.length && <div className="empty-zone">ลากช่องมาวางที่นี่</div>}
            </aside>
          )}
        </div>
      )}
    </>
  );
}
