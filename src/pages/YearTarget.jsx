import { useEffect, useMemo, useState } from 'react';
import { fetchSalesRange, fetchTarget, saveTarget, matchEmployee, baht } from '../lib/supabase.js';
import { logActivity } from '../lib/activity.js';

const q = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 1 });
const pctOf = (a, b) => (b ? (a / b) * 100 : 0);
const p1 = (n) => `${n.toLocaleString('th-TH', { maximumFractionDigits: 1 })}%`;

function Progress({ label, done, goal, unit, fmt }) {
  const pc = pctOf(done, goal);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: '1 1 280px', minWidth: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: '#5A6290' }}>{label}</span>
        <b style={{ fontSize: 22, color: pc >= 100 ? '#047857' : '#3A46B5' }}>{goal ? p1(pc) : '—'}</b>
      </div>
      <div style={{ height: 16, borderRadius: 999, background: '#EEF0FB', overflow: 'hidden' }} role="progressbar"
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(100, pc))} aria-label={label}>
        <div style={{ width: `${Math.min(100, pc)}%`, height: '100%', borderRadius: 999, background: pc >= 100 ? '#10B981' : 'linear-gradient(90deg,#B8C2F5,#5B6BE8)' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 13, color: '#5A6290' }}>
        <span>ทำได้ <b style={{ color: '#1F2455' }}>{fmt(done)} {unit}</b></span>
        <span>{goal ? (done >= goal ? 'ถึงเป้าแล้ว 🎉' : `ขาดอีก ${fmt(goal - done)} ${unit}`) : 'ยังไม่ตั้งเป้า'} · เป้า {goal ? `${fmt(goal)} ${unit}` : '—'}</span>
      </div>
    </div>
  );
}

// เป้าประจำปี + สัดส่วนของเซลล์แต่ละคน (ทั้งปี) — แสดงบนแดชบอร์ด
export default function YearTarget({ year, employees, version, isMaster }) {
  const [sales, setSales] = useState([]);
  const [target, setTarget] = useState(null);
  const [edit, setEdit] = useState(null);
  const [err, setErr] = useState(null);

  useEffect(() => {
    if (!year) return;
    let live = true;
    Promise.all([fetchSalesRange(`${year}-01-01`, `${year}-12-31`), fetchTarget(year)])
      .then(([s, t]) => { if (live) { setSales(s); setTarget(t); } });
    return () => { live = false; };
  }, [year, version]);

  const stat = useMemo(() => {
    const by = {};
    let queue = 0;
    let amount = 0;
    for (const s of sales) {
      const emp = matchEmployee(s.salesperson, employees);
      const k = emp?.nickname || s.salesperson || 'ไม่ระบุ';
      const r = (by[k] ||= { name: k, queue: 0, amount: 0 });
      r.queue += Number(s.queue); r.amount += Number(s.total || 0);
      queue += Number(s.queue); amount += Number(s.total || 0);
    }
    return { queue, amount, people: Object.values(by).sort((a, b) => b.amount - a.amount) };
  }, [sales, employees]);

  const save = async () => {
    setErr(null);
    try {
      await saveTarget(year, edit.queue, edit.amount); setTarget({ year, ...edit }); setEdit(null);
      logActivity('target', `ปี ${year + 543} · ${q(edit.queue)} คิว · ${baht(edit.amount)} ฿`);
    } catch (e) { setErr(e.message); }
  };
  const thYear = year + 543;

  return (
    <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 18, borderTop: '5px solid #5B6BE8' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div>
          <h2 style={{ margin: 0, fontSize: 18 }}>🎯 เป้ายอดขายประจำปี {thYear}</h2>
          <small style={{ color: '#7A82A8' }}>รวมเซลล์ทุกคน · นับตั้งแต่ 1 ม.ค. {thYear} ถึงวันนี้</small>
        </div>
        {isMaster && !edit && (
          <button type="button" className="btn ghost" style={{ minHeight: 44, padding: '0 18px' }}
            onClick={() => setEdit({ queue: target?.queue ?? '', amount: target?.amount ?? '' })}>{target ? 'แก้เป้า' : 'ตั้งเป้า'}</button>
        )}
      </div>

      {edit && (
        <div className="filters" style={{ padding: 16, background: '#F5F6FF', borderRadius: 14 }}>
          <label className="field">เป้าจำนวนคิว<input className="sel" inputMode="numeric" value={edit.queue} onChange={(e) => setEdit({ ...edit, queue: e.target.value.replace(/[^\d.]/g, '') })} /></label>
          <label className="field">เป้ายอดเงิน (บาท)<input className="sel" inputMode="numeric" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value.replace(/[^\d.]/g, '') })} /></label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" onClick={save}>บันทึก</button>
            <button type="button" className="btn ghost" onClick={() => setEdit(null)}>ยกเลิก</button>
          </div>
          {err && <div className="msg err">{err}</div>}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 28 }}>
        <Progress label="จำนวนคิว" done={stat.queue} goal={Number(target?.queue) || 0} unit="คิว" fmt={q} />
        <Progress label="ยอดเงิน" done={stat.amount} goal={Number(target?.amount) || 0} unit="฿" fmt={baht} />
      </div>

      <div className="tbl-wrap" style={{ '--c': '#1F2455', borderRadius: 14 }}>
        <table>
          <thead><tr><th>เซลล์</th><th>คิว</th><th>สัดส่วนคิว</th><th>ยอดเงิน</th><th>สัดส่วนยอดเงิน</th></tr></thead>
          <tbody>
            {stat.people.length === 0 && <tr><td className="empty" colSpan={5}>ยังไม่มียอดขายปีนี้</td></tr>}
            {stat.people.map((p) => {
              const sq = pctOf(p.queue, stat.queue);
              const sa = pctOf(p.amount, stat.amount);
              return (
                <tr key={p.name}>
                  <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{p.name}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{q(p.queue)}</td>
                  <td style={{ minWidth: 150 }}><Share v={sq} /></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{baht(p.amount)} ฿</td>
                  <td style={{ minWidth: 150 }}><Share v={sa} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Share({ v }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{ flex: 1, height: 8, borderRadius: 999, background: '#EEF0FB', overflow: 'hidden' }} aria-hidden="true">
        <div style={{ width: `${v}%`, height: '100%', background: '#5B6BE8' }} />
      </div>
      <b style={{ fontSize: 13, minWidth: 48, textAlign: 'right' }}>{p1(v)}</b>
    </div>
  );
}
