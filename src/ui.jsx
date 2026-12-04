import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { monthLabel, monthRange } from './lib/supabase.js';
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

// ช่วงวันที่ เริ่มต้น = เดือนล่าสุดที่มีข้อมูล
export function useDateRange(month) {
  const [range, setRange] = useState(() => (month ? { from: monthRange(month)[0], to: monthRange(month)[1] } : { from: '', to: '' }));
  useEffect(() => { if (month && !range.from) { const [from, to] = monthRange(month); setRange({ from, to }); } }, [month]);
  return [range, setRange];
}
// true เมื่อช่วงคือ 1 ถึงสิ้นเดือนพอดี -> คืนเดือน 'YYYY-MM'
export const fullMonthOf = ({ from, to }) => {
  if (!from || !to) return null;
  const m = from.slice(0, 7); const [a, b] = monthRange(m);
  return from === a && to === b ? m : null;
};

export function DateRange({ value, onChange }) {
  const set = (k) => (e) => e.target.value && onChange({ ...value, [k]: e.target.value });
  return (
    <>
      <label className="field">ตั้งแต่วันที่<input type="date" className="sel" value={value.from} max={value.to || undefined} onChange={set('from')} /></label>
      <label className="field">ถึงวันที่<input type="date" className="sel" value={value.to} min={value.from || undefined} onChange={set('to')} /></label>
    </>
  );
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

// ไอคอน "เพิ่ม/เปลี่ยนรูป": วงแหวนไล่สีม่วงเว้นช่อง + เครื่องหมายบวกสีชมพู
let gid = 0;
export function AddIcon({ size = 44 }) {
  const [id] = useState(() => `addg${++gid}`);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8A6BC2" /><stop offset="1" stopColor="#6E63B8" /></linearGradient></defs>
      <g transform="rotate(-128 50 50)" fill="none" stroke={`url(#${id})`} strokeWidth="7.5" strokeLinecap="round">
        <circle cx="50" cy="50" r="38" strokeDasharray="4 13 198 23.8" />
      </g>
      <path d="M50 35v30M35 50h30" stroke="#D66BA6" strokeWidth="7.5" strokeLinecap="round" />
    </svg>
  );
}

// ย่อรูปจากเครื่อง (ด้านยาวสุด max px) แล้วคืนเป็น data URL
export const shrinkImage = (file, max = 1920, square = false) => new Promise((ok, bad) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    if (square) { // ตัดกลางเป็นสี่เหลี่ยมจัตุรัสสำหรับรูปโปรไฟล์
      const s = Math.min(img.width, img.height); c.width = c.height = Math.min(max, s);
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, c.width, c.height);
    } else {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    }
    URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', 0.85));
  };
  img.onerror = () => bad(new Error('เปิดรูปไม่ได้'));
  img.src = URL.createObjectURL(file);
});
