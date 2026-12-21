import { useEffect, useRef, useState } from 'react';
import { Logo, AddIcon, shrinkImage, Table } from '../ui.jsx';
import { fetchSalesRange, moveJobPlant, fetchMixes } from '../lib/supabase.js';
import { buildMaterialsPdf, mixByStrength } from '../lib/materialsPdf.js';
import { downloadPdf } from '../lib/leavePdf.js';

const KEY = 'sirin.home.wallpaper';
const PLANTS = [1, 2];
// วันที่ "วันนี้" ตามเวลาไทย (YYYY-MM-DD)
const bangkokDay = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(d);
const qty = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 1 });
// ประเภทรถ: ตัดจำนวนราง ออก เหลือแค่ประเภท (เช่น "10 ลอ 2 ราง" -> "10 ลอ")
const truckOnly = (v) => String(v || '').replace(/\d+\s*ราง/g, '').replace(/\s+/g, ' ').trim() || '—';
const dayLabel = (s) => new Date(`${s}T00:00:00`).toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// แถวสรุปท้ายตารางในชีท (จำนวนรถ / จำนวนคนขับ) ที่หลุดมาจากไฟล์เก่า
const isSummaryRow = (j) => !j.site && /ล[้]?อ\s*:|^คนขับ\s*\d+\s*คน/.test(String(j.customer || '').trim());
const t = (v) => (v == null || v === '' ? '—' : v);
const money = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const shiftDay = (s, n) => { const d = new Date(`${s}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// ลำดับคอลัมน์ตามไฟล์ตารางงาน
const HEAD = ['ลำดับ', 'เวลา', 'ที่อยู่หน้างาน', 'ประเภทงาน', 'ชื่อลูกค้า', 'เบอร์ติดต่อ', 'Strength', 'จำนวน', 'ประเภทรถ', 'หมายเหตุ', 'พนักงานขาย', 'โยกงาน'];

// สรุปการใช้วัตถุดิบ (คอนกรีตตาม Strength): คิวรวมของแต่ละเกรด
// เลขกำลังอัดนำหน้า เช่น "240ลดหิน20%" -> 240, "280 ทั่วไป" -> 280
const ksc = (v) => { const m = String(v ?? '').match(/\d+/); return m ? Number(m[0]) : null; };
// ปริมาณซีเมนต์ (กก./คิว) ของแต่ละ Str. จากหน้าสูตรผสม
export function cementByStrength(mixes) {
  const map = {};
  for (const m of mixes || []) {
    const k = ksc(m.cube_ksc) ?? ksc(m.name);
    if (k == null || map[k] != null) continue;
    map[k] = (m.materials || []).filter((x) => x.group === 'ซีเมนต์').reduce((a, x) => a + Number(x.kg || 0), 0);
  }
  return map;
}

// สรุปการใช้วัตถุดิบ: ซีเมนต์ = จำนวนคิว × ซีเมนต์ต่อคิวของ Str. นั้น
function StrengthSummary({ list, cement }) {
  const sum = {};
  for (const j of list) { const k = j.strength || '—'; sum[k] = (sum[k] || 0) + Number(j.queue || 0); }
  let total = 0; let missing = false;
  const lines = Object.entries(sum).map(([k, v]) => {
    const per = cement[ksc(k)];
    if (per == null) { missing = true; return <span key={k}>{k}: {qty(v)} คิว · ไม่มีสูตร</span>; }
    total += v * per;
    return <span key={k}>{k}: {qty(v)} คิว × {qty(per)} = {qty(v * per)} กก.</span>;
  });
  return (
    <span className="str-sum">
      {lines}
      <b>ซีเมนต์รวม {qty(total)} กก.{missing ? ' (ไม่รวม Str. ที่ไม่มีสูตร)' : ''}</b>
    </span>
  );
}

// แถวงานหนึ่งรายการ พร้อมปุ่มโยกไปแพล้นอื่น
function JobRow({ j, no, canMove, onMove }) {
  const others = PLANTS.filter((p) => p !== j.plant);
  const [to, setTo] = useState(others[0] ?? '');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await onMove(j, Number(to)); } finally { setBusy(false); }
  };
  return (
    <tr className={j.queue_note ? 'row-wait' : undefined}>
      <td>{no}</td>
      <td>{t(j.time)}</td>
      <td className="wrap">{t(j.site)}</td>
      <td>{t(j.job_type)}</td>
      <td className="wrap">{t(j.customer)}</td>
      <td>{t(j.phone)}</td>
      <td>{t(j.strength)}</td>
      <td>{j.queue_note ? <span className="q-wait" title={j.queue_note}>{j.queue ? `${qty(j.queue)} ` : ''}รอ</span> : qty(j.queue)}</td>
      <td>{truckOnly(j.truck_type)}</td>
      <td className="wrap">{t(j.note)}</td>
      <td>{t(j.salesperson)}</td>
      <td>
        {canMove && others.length > 0 && (
          <span className="job-move">
            <select value={to} onChange={(e) => setTo(e.target.value)} disabled={busy} aria-label="แพล้นที่จะโยกไป">
              {others.map((p) => <option key={p} value={p}>แพล้น {p}</option>)}
            </select>
            <button type="button" className="btn-sm" onClick={go} disabled={busy}>{busy ? '…' : 'โยก'}</button>
          </span>
        )}
      </td>
    </tr>
  );
}

// หน้าแรกหลังล็อกอิน: เลเยอร์หลัง = รูปพื้นหลัง · เลเยอร์หน้า = การ์ดเบลอ + ตารางงานของวันนี้แยกตามแพล้น
export default function Home({ version, can }) {
  const [now, setNow] = useState(new Date());
  const [bg, setBg] = useState(() => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } });
  const [err, setErr] = useState('');
  const [jobs, setJobs] = useState(null);
  const [jobsErr, setJobsErr] = useState('');
  const [reload, setReload] = useState(0);
  const file = useRef(null);
  const canMove = can ? can('sales') : true;
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30000); return () => clearInterval(t); }, []);
  const today = bangkokDay(now);
  const [day, setDay] = useState(today);
  const [mixes, setMixes] = useState([]);
  useEffect(() => { fetchMixes().then(setMixes).catch(() => setMixes([])); }, [version]);
  const cement = cementByStrength(mixes);
  const [pdfBusy, setPdfBusy] = useState(false);
  const exportPdf = async () => {
    setPdfBusy(true); setJobsErr('');
    try {
      const sections = groups.map((p) => ({ title: `แพล้น ${p}`, jobs: rowsOf(p) })).filter((x) => x.jobs.length);
      const bytes = await buildMaterialsPdf({ dateText: dayLabel(day), sections, mixMap: mixByStrength(mixes) });
      downloadPdf(bytes, `วัตถุดิบ ${day}.pdf`);
    } catch (x) { setJobsErr(`สร้าง PDF ไม่สำเร็จ: ${x.message}`); }
    finally { setPdfBusy(false); }
  };
  useEffect(() => {
    let live = true;
    setJobsErr('');
    if (!day) return () => { live = false; };
    fetchSalesRange(day, day)
      .then((rows) => { if (live) setJobs(rows.filter((j) => !isSummaryRow(j)).sort((a, b) => (a.seq || 0) - (b.seq || 0))); })
      .catch((x) => { if (live) { setJobs([]); setJobsErr(x.message || 'โหลดตารางงานไม่สำเร็จ'); } });
    return () => { live = false; };
  }, [day, version, reload]);
  const moveJob = async (j, to) => {
    setJobsErr('');
    try { await moveJobPlant(j, to); setReload((n) => n + 1); } catch (x) { setJobsErr(x.message); }
  };
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    setErr('');
    try {
      const url = await shrinkImage(f); setBg(url);
      try { localStorage.setItem(KEY, url); } catch { setErr('รูปใหญ่เกินไป ใช้ได้เฉพาะรอบนี้ (ไม่ถูกจำไว้)'); }
    } catch (x) { setErr(x.message); }
  };
  const clear = () => { setBg(''); try { localStorage.removeItem(KEY); } catch { /* ไม่เป็นไร */ } };
  const groups = [...PLANTS, ...new Set((jobs || []).map((j) => j.plant).filter((p) => !PLANTS.includes(p)))];
  const rowsOf = (p) => (jobs || []).filter((j) => j.plant === p);
  return (
    <section className="wallpaper" aria-label="หน้าแรก">
      <div className={'wp-bg' + (bg ? ' has' : '')} style={bg ? { backgroundImage: `url(${bg})` } : undefined} aria-hidden="true" />
      <div className="wp-sched">
        <div className="sched-top">
          <h3>ตารางงาน <small>{day ? dayLabel(day) : ''}{jobs ? ` · ${jobs.length} รายการ` : ''}</small></h3>
          <div className="day-pick">
            <button type="button" className="btn-sm" onClick={() => setDay((d) => shiftDay(d || today, -1))} aria-label="วันก่อนหน้า">‹</button>
            <input type="date" className="sel" value={day} onChange={(e) => setDay(e.target.value)} aria-label="เลือกวันที่" />
            <button type="button" className="btn-sm" onClick={() => setDay((d) => shiftDay(d || today, 1))} aria-label="วันถัดไป">›</button>
            {day !== today && <button type="button" className="btn-sm ghost" onClick={() => setDay(today)}>วันนี้</button>}
            {jobs && jobs.length > 0 && (
              <button type="button" className="pdf-btn" onClick={exportPdf} disabled={pdfBusy} title="ส่งออกวัตถุดิบที่ต้องใช้ของวันนี้เป็น PDF">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0-4.5-4.5M12 15l4.5-4.5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" /></svg>
                <span>{pdfBusy ? 'กำลังสร้าง…' : 'ส่งออกวัตถุดิบ'}</span>
                <em>PDF</em>
              </button>
            )}
          </div>
        </div>
        {jobsErr && <div className="msg err" role="alert">{jobsErr}</div>}
        {jobs && jobs.length === 0 && <div className="sched-empty">{day === today ? 'วันนี้ยังไม่มีตารางงาน' : 'ไม่มีตารางงานในวันที่เลือก'}</div>}
        {jobs && groups.map((p) => {
          const list = rowsOf(p);
          return (
            <div className="plant-block" key={p}>
              <div className="plant-head">
                <b>แพล้น {p}</b>
                <span>{list.length} งาน · {qty(list.reduce((a, j) => a + Number(j.queue || 0), 0))} คิว{list.some((j) => j.queue_note) ? ` · รอคิว ${list.filter((j) => j.queue_note).length} งาน` : ''}</span>
              </div>
              {list.length > 0 && (
                <Table head={HEAD}
                  foot={[`รวม ${list.length} งาน`, '', '', '', '', '', '', qty(list.reduce((a, j) => a + Number(j.queue || 0), 0)), '', '', '', '']}>
                  {list.map((j, i) => <JobRow key={j.id} j={j} no={i + 1} canMove={canMove} onMove={moveJob} />)}
                </Table>
              )}
              {list.length > 0 && <div className="cement-box"><StrengthSummary list={list} cement={cement} /></div>}
            </div>
          );
        })}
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
