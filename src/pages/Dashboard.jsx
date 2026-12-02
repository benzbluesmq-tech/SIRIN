import { useEffect, useMemo, useState } from 'react';
import { fetchSales, monthLabel, baht } from '../lib/supabase.js';
import { Banner, Select, MonthSelect } from '../ui.jsx';
import YearTarget from './YearTarget.jsx';

// สีแพล้น (ผ่านการตรวจสีสำหรับผู้มีภาวะตาบอดสีแล้ว)
export const PLANT_COLOR = { 1: '#F97316', 2: '#18181B' };
const q = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 1 });
const norm = (s) => String(s || '').replace(/\s/g, '');

function Tile({ label, value, unit, sub, color }) {
  return (
    <div className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 4, borderTop: `5px solid ${color}` }}>
      <span style={{ fontSize: 13, fontWeight: 600, color: '#52525B' }}>{label}</span>
      <b style={{ fontSize: 30, lineHeight: 1.15, color: '#18181B' }}>{value} <small style={{ fontSize: 15, fontWeight: 500, color: '#71717A' }}>{unit}</small></b>
      {sub && <small style={{ fontSize: 13, color: '#71717A' }}>{sub}</small>}
    </div>
  );
}

function Legend() {
  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13, color: '#3F3F46' }}>
      {[1, 2].map((p) => (
        <span key={p} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <i style={{ width: 12, height: 12, borderRadius: 3, background: PLANT_COLOR[p], display: 'inline-block' }} />แพล้น {p}
        </span>
      ))}
    </div>
  );
}

export default function Dashboard({ months, month, setMonth, version, employees, me }) {
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState('queue');
  const [hover, setHover] = useState(null);

  useEffect(() => {
    if (!month) return;
    let live = true;
    setLoading(true);
    fetchSales(month).then((s) => live && setSales(s)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [month, version]);

  const stat = useMemo(() => {
    const plant = { 1: { queue: 0, total: 0, jobs: 0 }, 2: { queue: 0, total: 0, jobs: 0 } };
    const cust = {};
    for (const s of sales) {
      const p = plant[s.plant === 2 ? 2 : 1];
      p.queue += Number(s.queue); p.total += Number(s.total || 0); p.jobs += 1;
      const k = norm(s.customer) || 'ไม่ระบุ';
      const c = (cust[k] ||= { name: s.customer || 'ไม่ระบุ', queue: 0, total: 0, jobs: 0, p1: 0, p2: 0 });
      c.queue += Number(s.queue); c.total += Number(s.total || 0); c.jobs += 1;
      c[s.plant === 2 ? 'p2' : 'p1'] += Number(s.queue);
    }
    const queue = plant[1].queue + plant[2].queue;
    const total = plant[1].total + plant[2].total;
    return { plant, queue, total, jobs: sales.length, customers: Object.values(cust) };
  }, [sales]);

  const top = [...stat.customers].sort((a, b) => b[sortBy] - a[sortBy]).slice(0, 10);
  const maxQ = Math.max(1, ...top.map((c) => c.queue));
  const pct = (n) => (stat.queue ? Math.round((n / stat.queue) * 100) : 0);

  return (
    <>
      <Banner kicker={`ภาพรวมยอดขาย · ${monthLabel(month)}`} title="แดชบอร์ด"
        stats={[['ยอดขายรวม', `${baht(stat.total)} ฿`], ['ลูกค้า', stat.customers.length], ['จำนวนงาน', stat.jobs]]} />
      <section className="card filters" style={{ gridTemplateColumns: 'minmax(200px, 320px)' }}>
        <MonthSelect months={months} value={month} onChange={setMonth} />
      </section>

      <YearTarget year={Number((month || new Date().toISOString()).slice(0, 4))} employees={employees || []} version={version} isMaster={me?.role === 'master'} />

      {!loading && !sales.length ? (
        <div className="card" style={{ padding: 32, textAlign: 'center', color: '#71717A' }}>
          ยังไม่มีข้อมูลยอดขายเดือนนี้ · เพิ่มไฟล์ตารางงานในหน้าฐานข้อมูล
        </div>
      ) : (
        <>
          <div className="cards">
            <Tile label="จำนวนคิวทั้งหมด" value={q(stat.queue)} unit="คิว" sub={`${baht(stat.total)} ฿ · ${stat.jobs} งาน`} color="#F97316" />
            {[1, 2].map((p) => (
              <Tile key={p} label={`แพล้น ${p}`} value={q(stat.plant[p].queue)} unit="คิว"
                sub={`${pct(stat.plant[p].queue)}% ของทั้งหมด · ${baht(stat.plant[p].total)} ฿ · ${stat.plant[p].jobs} งาน`} color={PLANT_COLOR[p]} />
            ))}
          </div>

          <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: 17 }}>สัดส่วนคิวแยกแพล้น</h2>
              <Legend />
            </div>
            <div style={{ display: 'flex', gap: 2, height: 28 }} role="img"
              aria-label={`แพล้น 1 ${q(stat.plant[1].queue)} คิว, แพล้น 2 ${q(stat.plant[2].queue)} คิว`}>
              {[1, 2].map((p) => stat.plant[p].queue > 0 && (
                <div key={p} title={`แพล้น ${p}: ${q(stat.plant[p].queue)} คิว (${pct(stat.plant[p].queue)}%)`}
                  style={{ flex: stat.plant[p].queue, background: PLANT_COLOR[p], borderRadius: 4, minWidth: 4 }} />
              ))}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#3F3F46', flexWrap: 'wrap', gap: 8 }}>
              <span>แพล้น 1 · <b>{q(stat.plant[1].queue)} คิว</b> ({pct(stat.plant[1].queue)}%)</span>
              <span>แพล้น 2 · <b>{q(stat.plant[2].queue)} คิว</b> ({pct(stat.plant[2].queue)}%)</span>
            </div>
          </section>

          <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <h2 style={{ margin: 0, fontSize: 17 }}>ลูกค้าที่ซื้อสูงสุด 10 อันดับ</h2>
                <Legend />
              </div>
              <div style={{ width: 220 }}>
                <Select label="เรียงตาม" value={sortBy} onChange={setSortBy} options={[['queue', 'จำนวนคิว'], ['total', 'ยอดเงิน']]} />
              </div>
            </div>
            <ol style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              {top.map((c, i) => (
                <li key={c.name} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onClick={() => setHover(hover === i ? null : i)}
                  style={{ display: 'grid', gridTemplateColumns: '28px minmax(0, 1fr)', gap: 10, alignItems: 'center', padding: '8px 6px', borderRadius: 10, background: hover === i ? '#F4F4F5' : 'transparent' }}>
                  <span style={{ fontWeight: 700, color: i < 3 ? '#F97316' : '#A1A1AA', textAlign: 'center' }}>{i + 1}</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10, rowGap: 2, fontSize: 14 }}>
                      <span style={{ flex: '1 1 180px', minWidth: 0 }}>{c.name}</span>
                      <span style={{ whiteSpace: 'nowrap', color: '#3F3F46' }}>
                        <b>{q(c.queue)} คิว</b> · {baht(c.total)} ฿
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 2, height: 12, width: `${(c.queue / maxQ) * 100}%`, minWidth: 6 }}
                      title={`แพล้น 1: ${q(c.p1)} คิว · แพล้น 2: ${q(c.p2)} คิว · ${c.jobs} งาน`}>
                      {c.p1 > 0 && <div style={{ flex: c.p1, background: PLANT_COLOR[1], borderRadius: 4 }} />}
                      {c.p2 > 0 && <div style={{ flex: c.p2, background: PLANT_COLOR[2], borderRadius: 4 }} />}
                    </div>
                    {hover === i && (
                      <small style={{ color: '#71717A' }}>
                        แพล้น 1 {q(c.p1)} คิว · แพล้น 2 {q(c.p2)} คิว · {c.jobs} งาน
                      </small>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </>
  );
}
