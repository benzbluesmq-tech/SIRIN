import { useLayoutEffect, useRef, useState } from 'react';
import { monthLabel } from './lib/supabase.js';
import logoLight from './assets/logo.png';
import logoDark from './assets/logo-dark.png';

// โลโก้ สิระชัยกรุ๊ป
// พื้นเข้ม (เมนู) ใช้ตัวอักษรไทยสีขาว · พื้นสว่าง (หน้าล็อกอิน) ใช้สีดำตามต้นฉบับ
export function Logo({ style, onLight }) {
  return <img className="logo-img" src={onLight ? logoLight : logoDark} alt="สิระชัยกรุ๊ป SRC Sirachai-Group" style={style} />;
}

export function Banner({ kicker, title, stats }) {
  return (
    <header className="banner">
      <div>
        <h1>{title}</h1>
      </div>
      <div className="stats">
        {stats.map(([label, value]) => (
          <div className="stat" key={label}><span>{label}</span><b>{value}</b></div>
        ))}
      </div>
    </header>
  );
}

export function Select({ label, value, onChange, options }) {
  return (
    <label className="field">{label}
      <select className="sel" value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

export function MonthSelect({ months, value, onChange }) {
  const opts = months.length ? months.map((m) => [m, monthLabel(m)]) : [['', 'ยังไม่มีข้อมูล']];
  return <Select label="เดือน" value={value} onChange={onChange} options={opts} />;
}

// foot: แถวรวมท้ายตาราง — array ยาวเท่า head (ช่องว่างใส่ '') แสดงเมื่อมีข้อมูล
export function Table({ head, children, empty, colSpan, foot }) {
  const rows = Array.isArray(children) ? children.filter(Boolean) : children;
  const isEmpty = Array.isArray(rows) && rows.length === 0;
  // แสดงสูงสุด 25 แถว เกินนั้นเลื่อนดูในกรอบ (หัวตาราง/แถวรวมค้างไว้)
  const box = useRef(null);
  const [maxH, setMaxH] = useState(null);
  const count = Array.isArray(rows) ? rows.length : 0;
  useLayoutEffect(() => {
    const trs = box.current?.querySelectorAll('tbody tr');
    if (!trs || trs.length <= 25) { setMaxH(null); return; }
    const top = box.current.querySelector('table').getBoundingClientRect().top;
    const foot = box.current.querySelector('tfoot')?.getBoundingClientRect().height || 0;
    setMaxH(Math.ceil(trs[24].getBoundingClientRect().bottom - top + foot));
  }, [count, children]);
  return (
    <section className="card tbl-wrap" ref={box} style={maxH ? { maxHeight: maxH, overflowY: 'auto' } : undefined}>
      <table>
        <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>
          {isEmpty ? <tr><td className="empty" colSpan={colSpan || head.length}>{empty || 'ไม่มีข้อมูล'}</td></tr> : rows}
        </tbody>
        {foot && !isEmpty && (
          <tfoot><tr>{foot.map((f, i) => <td key={i}>{f}</td>)}</tr></tfoot>
        )}
      </table>
    </section>
  );
}

export const Icons = {
  pulse: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 12h4l3-8 4 16 3-8h4" /></svg>,
  truck: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="18" r="2" /><circle cx="17" cy="18" r="2" /></svg>,
  cal: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  coin: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></svg>,
  people: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5" /><circle cx="17" cy="9" r="2.5" /><path d="M16.5 14.6c2.4.2 4.2 1.9 5 4.9" /></svg>,
  home: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></svg>,
  chart: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  db: <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /><circle cx="8" cy="6" r="1" /><circle cx="8" cy="12" r="1" /><circle cx="8" cy="18" r="1" /></svg>
};
