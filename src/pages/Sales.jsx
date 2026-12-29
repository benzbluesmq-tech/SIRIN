import { useEffect, useMemo, useState } from 'react';
import YearTarget from './YearTarget.jsx';
import { fetchSalesRange, fetchLeavesRangeWithClosures, matchEmployee, dateLabel, monthLabel, baht } from '../lib/supabase.js';
import { commission, salesWage } from '../lib/commission.js';
import { Banner, Select, Table, DateRange, useDateRange, fullMonthOf } from '../ui.jsx';
import { staffIn, staffLabel } from '../lib/staff.js';

function MoneyCard({ label, value, hint, bg, fg, solid }) {
  return (
    <div className="mcard" style={{ background: bg, boxShadow: solid ? `0 8px 20px ${bg}55` : 'none' }}>
      <span style={{ color: solid ? 'rgba(255,255,255,.9)' : fg }}>{label}</span>
      <b style={{ color: solid ? '#fff' : fg }}>{value}</b>
      <small style={solid ? { color: 'rgba(255,255,255,.85)' } : null}>{hint}</small>
    </div>
  );
}

const q = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 1 });

const PLANT_STYLE = { 1: { background: '#E6E9FB', color: '#3A46B5' }, 2: { background: '#EEF0FB', color: '#262C5E' } }; // ตรงกับสีแพล้นในแดชบอร์ด
const uniq = (arr) => [...new Set(arr.filter((x) => x != null && x !== ''))];

// รวมงานวันเดียวกัน ลูกค้าเดียวกัน เซลคนเดียวกัน เป็นบรรทัดเดียว (แท็กแพลนต์ทั้งหมดที่ส่ง)
function mergeJobs(list) {
  const map = new Map();
  for (const s of list) {
    const key = [s.date, (s.customer || '').replace(/\s/g, ''), s.salesperson || ''].join('|');
    const g = map.get(key);
    if (!g) { map.set(key, { ...s, items: [s] }); continue; }
    g.items.push(s);
  }
  return [...map.values()].map((g) => {
    const it = g.items;
    const prices = uniq(it.map((x) => x.price));
    return {
      ...g,
      key: it.map((x) => x.id).join('-'),
      plants: uniq(it.map((x) => x.plant)).sort(),
      sites: uniq(it.map((x) => x.site)),
      jobTypes: uniq(it.map((x) => x.job_type)),
      queue: it.reduce((a, x) => a + Number(x.queue), 0),
      total: it.reduce((a, x) => a + Number(x.total || 0), 0),
      priceLabel: prices.length === 1 ? baht(prices[0]) : prices.length ? prices.map((p) => baht(p)).join(' / ') : '—'
    };
  });
}

export default function Sales({ employees, month: lastMonth, version, can, me }) {
  const [range, setRange] = useDateRange(lastMonth);
  const month = fullMonthOf(range); // ค่าคอม/เงินเดือนคิดรายเดือน: แสดงเมื่อเลือก 1 ถึงสิ้นเดือน
  const money = (can ? can('sales_pay') : true) && !!month;
  const lockedPay = (can ? can('sales_pay') : true) && !month;
  const [sales, setSales] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [who, setWho] = useState('');

  useEffect(() => {
    if (!range.from || !range.to || range.from > range.to) return;
    let live = true;
    setLoading(true);
    Promise.all([fetchSalesRange(range.from, range.to), fetchLeavesRangeWithClosures(range.from, range.to)])
      .then(([s, l]) => { if (live) { setSales(s); setLeaves(l); } })
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [range.from, range.to, version]);

  // รวมยอดรายพนักงานขาย (จับคู่ชื่อในชีตกับข้อมูลพนักงาน)
  const people = useMemo(() => {
    const map = {};
    for (const s of sales) {
      const emp = matchEmployee(s.salesperson, employees);
      const key = emp?.nickname || s.salesperson || 'ไม่ระบุ';
      const p = (map[key] ||= { key, emp, jobSet: new Set(), queue: 0, total: 0 });
      p.jobSet.add([s.date, (s.customer || '').replace(/\s/g, '')].join('|'));
      p.queue += Number(s.queue);
      p.total += Number(s.total || 0);
    }
    for (const e of employees.filter((x) => x.department === 'พนักงานขาย')) {
      map[e.nickname] ||= { key: e.nickname, emp: e, jobSet: new Set(), queue: 0, total: 0 };
    }
    return Object.values(map)
      .map((p) => ({ ...p, jobs: p.jobSet.size, com: commission(p.queue, p.emp) }))
      .sort((a, b) => b.queue - a.queue);
  }, [sales, employees]);

  const sel = people.find((p) => p.key === who);
  const rows = sales
    .filter((s) => !who || (matchEmployee(s.salesperson, employees)?.nickname || s.salesperson || 'ไม่ระบุ') === who)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.plant - b.plant) || (a.seq - b.seq));
  const merged = mergeJobs(rows);
  const totQueue = rows.reduce((s, r) => s + Number(r.queue), 0);
  const totSales = rows.reduce((s, r) => s + Number(r.total || 0), 0);

  const wage = sel && month ? salesWage({ month, emp: sel.emp, leaves: leaves.filter((l) => l.employee_id === sel.emp?.id) }) : null;
  const net = wage ? wage.base + sel.com.amount - wage.social : 0;
  const pct = sel ? Math.min(100, (sel.queue / sel.com.threshold) * 100) : 0;

  return (
    <>
      <Banner kicker={`ยอดขาย · ${dateLabel(range.from)} – ${dateLabel(range.to)}`} title="ยอดขาย"
        stats={[['ยอดขายรวม', `${baht(totSales)} ฿`], ['คิวรวม', q(totQueue)], ['จำนวนงาน', merged.length]]} />
      <section className="card filters">
        <DateRange value={range} onChange={setRange} />
        {/* ตัวเลือกมาจากรายชื่อหน้าพนักงาน (แผนกพนักงานขาย) */}
        <Select label="พนักงานขาย" value={who} onChange={setWho}
          options={[['', 'ทั้งหมด'], ...staffIn(employees, 'พนักงานขาย').map((e) => [e.nickname, staffLabel(e)])]} />
      </section>

      {lockedPay && <div className="msg" style={{ background: '#EEF0FB', color: '#5A6290' }}>ค่าคอม / เงินเดือน คิดเป็นรายเดือน · เลือกวันที่ 1 ถึงสิ้นเดือนเพื่อดู</div>}

      {!who && (
        <Table head={money ? ['พนักงานขาย', 'งาน', 'คิว', 'ยอดขาย', 'ค่าคอมมิชชั่น'] : ['พนักงานขาย', 'งาน', 'คิว', 'ยอดขาย']} empty={loading ? 'กำลังโหลด…' : 'ยังไม่มีข้อมูลยอดขายในช่วงนี้'}
          foot={[`รวม ${people.length} คน`, people.reduce((a, p) => a + p.jobs, 0), `${q(people.reduce((a, p) => a + p.queue, 0))} คิว`, `${baht(people.reduce((a, p) => a + p.total, 0))} ฿`, ...(money ? [`${baht(people.reduce((a, p) => a + p.com.amount, 0))} ฿`] : [])]}>
          {people.map((p) => (
            <tr key={p.key} style={{ cursor: p.emp ? 'pointer' : 'default' }} onClick={() => p.emp && setWho(p.key)}>
              <td style={{ fontWeight: 600 }}>{p.key}{!p.emp && <span className="pill" style={{ marginLeft: 8, background: '#EEF0FB', color: '#7A82A8' }}>ยังไม่อยู่ในรายชื่อพนักงาน</span>}</td>
              <td>{p.jobs}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{q(p.queue)} คิว</td>
              <td style={{ whiteSpace: 'nowrap' }}>{baht(p.total)} ฿</td>
              {money && <td style={{ whiteSpace: 'nowrap', fontWeight: 600, color: p.com.amount ? '#3A46B5' : '#9AA1C4' }}>
                {p.com.amount ? `${baht(p.com.amount)} ฿` : `0 ฿ (ยังไม่ถึง ${p.com.threshold} คิว)`}
              </td>}
            </tr>
          ))}
        </Table>
      )}

      {sel && !money && !lockedPay && <div className="msg" style={{ background: '#EEF0FB', color: '#5A6290' }}>🔒 ค่าคอม / เงินเดือน ดูได้เฉพาะผู้มีสิทธิ์ข้อมูลค่าจ้าง</div>}
      {sel && money && (
        <>
          <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, fontSize: 14 }}>
              <b>คิวรวม {monthLabel(month)} {q(sel.queue)} คิว</b>
              <span style={{ color: '#7A82A8' }}>เกณฑ์ค่าคอม {sel.com.threshold} คิว · ส่วนที่เกินจ่ายคิวละ {sel.com.rate} ฿</span>
            </div>
            <div style={{ height: 14, borderRadius: 999, background: '#E6E9FB', overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: sel.queue > sel.com.threshold ? '#4F5FD8' : '#B8C2F5' }} />
            </div>
            <small style={{ color: '#7A82A8' }}>
              {sel.queue > sel.com.threshold
                ? `เกินเกณฑ์ ${q(sel.com.extra)} คิว`
                : `อีก ${q(sel.com.threshold - sel.queue)} คิว จะเริ่มได้ค่าคอม`}
            </small>
          </section>
          <div className="cards">
            <MoneyCard label="ค่าคอมมิชชั่น" value={`${baht(sel.com.amount)} ฿`} hint={`${q(sel.com.extra)} คิว × ${sel.com.rate} ฿`} bg="#E6E9FB" fg="#3A46B5" />
            {sel.emp ? (
              <>
                <MoneyCard label={wage.monthly ? 'เงินเดือน' : 'ค่าแรง'} value={`${baht(wage.base)} ฿`}
                  hint={wage.monthly ? `ลา ${wage.leaveDays} วัน` : `${wage.workDays} วัน × ${sel.emp.daily_wage ?? 0} (ลา ${wage.leaveDays} วัน)`} bg="#D1FAE5" fg="#047857" />
                <MoneyCard label="ประกันสังคม" value={`−${baht(wage.social)} ฿`} hint="ต่อเดือน" bg="#FEE2E2" fg="#B91C1C" />
                <MoneyCard label="ยอดสุทธิ" value={`${baht(net)} ฿`} hint="ค่าแรง + ค่าคอม − ประกันสังคม" bg="#4F5FD8" solid />
              </>
            ) : (
              <div className="msg" style={{ background: '#EEF0FB', color: '#5A6290', alignSelf: 'center' }}>
                เพิ่ม "{sel.key}" ในหน้าพนักงาน (แผนกพนักงานขาย) เพื่อคำนวณเงินเดือนและยอดสุทธิ
              </div>
            )}
          </div>
        </>
      )}

      <Table head={['วันที่', 'หน้างาน', 'ลูกค้า', 'คิว', 'ราคา/คิว', 'ยอดรวม', 'พนักงานขาย']}
        empty={loading ? 'กำลังโหลด…' : 'ไม่มีรายการขาย'}
        foot={[`รวม ${merged.length} รายการ`, '', '', `${q(merged.reduce((a, s) => a + Number(s.queue), 0))} คิว`, '', `${baht(merged.reduce((a, s) => a + Number(s.total), 0))} ฿`, '']}>
        {merged.map((s) => (
          <tr key={s.key}>
            <td style={{ whiteSpace: 'nowrap' }}>
              {dateLabel(s.date)}
              <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                {s.plants.map((p) => <span key={p} className="pill" style={PLANT_STYLE[p] || PLANT_STYLE[1]}>แพล้น {p}</span>)}
              </div>
            </td>
            <td style={{ minWidth: 160 }}>{s.sites.join(' · ')}<div style={{ fontSize: 12, color: '#7A82A8' }}>{s.jobTypes.join(' · ')}{s.items.length > 1 && ` · รวม ${s.items.length} รายการ`}</div></td>
            <td style={{ minWidth: 160 }}>{s.customer}</td>
            <td style={{ whiteSpace: 'nowrap' }}><span className="pill" style={{ background: '#E6E9FB', color: '#3A46B5' }}>{q(s.queue)} คิว</span></td>
            <td style={{ whiteSpace: 'nowrap' }}>{s.priceLabel}</td>
            <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{baht(s.total)} ฿</td>
            <td style={{ whiteSpace: 'nowrap' }}>{s.salesperson || '—'}</td>
          </tr>
        ))}
      </Table>
      <YearTarget year={Number((range.to || lastMonth || new Date().toISOString()).slice(0, 4))} employees={employees || []} version={version} isMaster={me?.role === 'master'} />
    </>
  );
}
