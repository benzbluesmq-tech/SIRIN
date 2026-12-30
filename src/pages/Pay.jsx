import { useEffect, useMemo, useState } from 'react';
import { fetchLeavesWithClosures, fetchSales, fetchTransfers, addTransfer, removeTransfer, matchEmployee, dateLabel, monthLabel, baht, DEMO, authFetch } from '../lib/supabase.js';
import { logActivity } from '../lib/activity.js';
import { PERIODS, periodOf, calcPay, calcLoadPay, calcDailyPay } from '../lib/pay.js';
import { Banner, Select, MonthSelect, Table } from '../ui.jsx';
import { departmentsOf } from '../lib/staff.js';
import { useTrips, driverList } from './Drivers.jsx';
import Payslip from '../Payslip.jsx';

function MoneyCard({ label, value, hint, bg, fg, solid }) {
  return (
    <div className="mcard" style={{ background: bg, boxShadow: solid ? `0 8px 20px ${bg}55` : 'none' }}>
      <span style={{ color: solid ? 'rgba(255,255,255,.9)' : fg }}>{label}</span>
      <b style={{ color: solid ? '#fff' : fg }}>{value} ฿</b>
      <small style={solid ? { color: 'rgba(255,255,255,.85)' } : null}>{hint}</small>
    </div>
  );
}

// งวด (วิธีคิดเงิน) กับ วันที่ (ช่วงวันที่นับ) เลือกแยกกัน · เปลี่ยนงวด = วันที่กลับเป็นช่วงปกติของงวดนั้น
const pad = (d) => String(d).padStart(2, '0');
function usePeriod(month) {
  const [period, setPeriod] = useState('1');
  const [span, setSpan] = useState('1'); // ช่วงวันที่ 1–10 / 11–20 / 21–สิ้นเดือน (id เดียวกับ PERIODS)
  const { from, to } = periodOf(Number(span), null, month);
  return {
    period, setPeriod: (v) => { setPeriod(v); setSpan(v); }, span, setSpan,
    range: { from, to }, custom: span !== period, reset: () => setSpan(period),
    spans: PERIODS.map((x) => { const d = periodOf(x.id, null, month); return [String(x.id), `วันที่ ${d.from}–${d.to}`]; }),
    dates: { from: `${month}-${pad(from)}`, to: `${month}-${pad(to)}` },
    text: month ? `งวด ${period} · วันที่ ${from}–${to} ${monthLabel(month)}` : ''
  };
}

function PeriodPick({ p, item }) {
  const first = item === 'ค่าแรง' ? 'ค่าแรง หัก 3%' : `${item} หัก 3%`;
  const last = item === 'ค่าแรง' ? 'ค่าแรง หัก 3% หักประกันสังคม' : `${item} หัก 3% + ค่าแรง หักวันลา หักประกันสังคม`;
  return (
    <>
      <Select label="งวด" value={p.period} onChange={p.setPeriod} options={['1', '2', '3'].map((id) => [id, `งวด ${id} · ${id === '3' ? last : first}`])} />
      <Select label="วันที่" value={p.span} onChange={p.setSpan} options={p.spans} />
    </>
  );
}

function PeriodNote({ p }) {
  if (!p.custom) return null;
  return (
    <div className="msg" style={{ background: '#FEF3C7', color: '#92400E' }}>
      ⚠️ งวด {p.period} แต่เลือกวันที่ {p.range.from}–{p.range.to} ซึ่งเป็นวันของงวด {p.span} ตามปกติ · ตรวจว่าไม่จ่ายซ้ำ{' '}
      <button type="button" className="link" onClick={p.reset}>ใช้วันที่ปกติ</button>
    </div>
  );
}

// งวด 3: ค่าแรงเต็ม แล้วแยกบรรทัดหักวันลา (เงินเดือน = ไม่หัก)
function WageCards({ r, emp }) {
  if (!r.isLast) return null;
  const daily = Number(emp.daily_wage ?? 0);
  const full = r.salaried ? r.wage : r.calDays * daily;
  return (
    <>
      <MoneyCard label={r.salaried ? 'เงินเดือน' : 'ค่าแรง'} value={baht(full)} hint={r.salaried ? `ลา ${r.leaveDays} วัน ไม่หัก` : `${r.calDays} วัน × ${daily} ฿`} bg="#D1FAE5" fg="#047857" />
      {!r.salaried && <MoneyCard label="หักวันลา" value={'−' + baht(full - r.wage)} hint={`ลา/ปิดแพล้น ${r.leaveDays} วัน · เหลือ ${r.workDays} วัน`} bg="#FEF3C7" fg="#92400E" />}
      <MoneyCard label="ประกันสังคม" value={'−' + baht(r.social)} hint="ต่อเดือน" bg="#E6E9FB" fg="#3A46B5" />
    </>
  );
}

function DriverPay({ me, employees, months, month, setMonth, version, deptSelect, per }) {
  const { period, range } = per;
  const { trips } = useTrips(month, version);
  const [leaves, setLeaves] = useState([]);
  const drivers = driverList(employees);
  const [driver, setDriver] = useState('');

  useEffect(() => {
    if (!driver && drivers[0]) setDriver(drivers[0].nickname);
  }, [drivers, driver]);
  useEffect(() => {
    if (month) fetchLeavesWithClosures(month).then(setLeaves);
  }, [month, version]);

  const base = drivers.find((d) => d.nickname === driver);
  const [mode, setMode] = useState('');
  const defaultMode = base?.mix_rate != null ? 'min' : 'normal';
  const curMode = mode || defaultMode;
  useEffect(() => { setMode(''); }, [driver]);
  const emp = base && (curMode === 'normal'
    ? { ...base, mix_rate: null, mix_max_queue: null }
    : { ...base, mix_rate: base.mix_rate ?? 40, mix_max_queue: base.mix_max_queue ?? 2 });
  const r = useMemo(() => {
    if (!emp || !month) return null;
    const mine = trips.filter((t) => matchEmployee(t.driver_name, employees)?.id === emp.id);
    return calcPay({ month, periodId: Number(period), emp, trips: mine, leaves: leaves.filter((l) => l.employee_id === emp.id), range });
  }, [emp, month, trips, employees, leaves, period, range.from, range.to]);

  const rateHint = emp?.mix_rate != null
    ? `≤${emp.mix_max_queue} คิว ${emp.mix_rate} ฿ · มากกว่า ${emp.trip_rate} ฿`
    : `${emp?.trip_rate ?? 90} ฿/เที่ยว`;

  return (
    <>
      <Banner kicker={`คำนวณแยก 3 งวดต่อเดือน · ${monthLabel(month)}`} title="ค่าเที่ยว & ค่าจ้าง"
        stats={[['ยอดสุทธิงวดนี้', r ? `${baht(r.net)} ฿` : '—'], ['เที่ยวรวม', r?.tripCount ?? '—'], ['คิวรวม', r?.queue ?? '—']]} />
      <section className="card filters">
        {deptSelect}
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="คนขับ" value={driver} onChange={setDriver}
          options={drivers.map((d) => [d.nickname, `${d.nickname} · ${d.full_name.replace('นาย ', '')}`])} />
        <PeriodPick p={per} item="ค่าเที่ยว" />
        <Select label="แบบการคิดค่าเที่ยว" value={curMode} onChange={setMode}
          options={[['normal', `ค่าเที่ยวปกติ · ${base?.trip_rate ?? 90} ฿/เที่ยว`],
            ['min', `ค่าเที่ยวขั้นต่ำ · ≤${base?.mix_max_queue ?? 2} คิว ${base?.mix_rate ?? 40} ฿ / มากกว่า ${base?.trip_rate ?? 90} ฿`]]} />
      </section>
      <PeriodNote p={per} />
      {r && (
        <div className="cards">
          <MoneyCard label="ค่าเที่ยว" value={baht(r.fee)} hint={rateHint} bg="#EEF0FB" fg="#262C5E" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าเที่ยว" bg="#FEE2E2" fg="#B91C1C" />
          <WageCards r={r} emp={emp} />
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={per.text} bg="#4F5FD8" solid />
        </div>
      )}
      {r && curMode === 'min' && (
        <div className="msg" style={{ background: '#E6E9FB', color: '#2F3A9A' }}>
          คิดแบบค่าเที่ยวขั้นต่ำ · มี {r.minTrips} เที่ยวที่คิวไม่เกิน {emp.mix_max_queue} คิว (จ่าย {emp.mix_rate} ฿) จากทั้งหมด {r.tripCount} เที่ยว
        </div>
      )}
      {r?.halfRuns > 0 && (
        <div className="msg" style={{ background: '#FEF3C7', color: '#92400E' }}>
          ⚠️ มี {r.halfRuns} วันที่ {emp.nickname} วิ่งงานแต่ลงลาครึ่งวันไว้ในระบบลา (แถวสีเหลือง) · ตรวจสอบก่อนจ่าย
        </div>
      )}
      {r && <Payslip me={me} people={drivers} who={driver} onWho={setDriver} emp={emp} r={r} month={month} periodId={Number(period)} range={range} />}
      <Table head={curMode === 'min' ? ['วันที่', 'จำนวนเที่ยว', 'เที่ยวขั้นต่ำ', 'คิว', 'จำนวนเงิน', 'หมายเหตุ'] : ['วันที่', 'จำนวนเที่ยว', 'คิว', 'จำนวนเงิน', 'หมายเหตุ']} empty="ไม่มีเที่ยววิ่งในงวดนี้"
        foot={curMode === 'min'
          ? [`รวม ${r?.rows.length ?? 0} วัน`, r?.tripCount ?? 0, `${r?.minTrips ?? 0} เที่ยว`, (r?.queue ?? 0).toLocaleString('th-TH'), `${baht(r?.fee)} ฿`, '']
          : [`รวม ${r?.rows.length ?? 0} วัน`, r?.tripCount ?? 0, (r?.queue ?? 0).toLocaleString('th-TH'), `${baht(r?.fee)} ฿`, '']}>
        {(r?.rows || []).map((d) => (
          <tr key={d.date} className={d.halfLeave ? 'hl-leave' : ''}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(d.date)}</td>
            <td>{d.trips}</td>
            {curMode === 'min' && <td>{d.minTrips ? <span className="pill" style={{ background: '#E6E9FB', color: '#3A46B5' }}>{d.minTrips} เที่ยว</span> : '—'}</td>}
            <td>{d.queue}</td>
            <td style={{ color: '#3A46B5', fontWeight: 600 }}>{baht(d.amount)} ฿</td>
            <td>{d.remark ? <span className="tag" style={{ margin: 0, background: '#F59E0B', color: '#fff' }}>{d.remark}</span> : ''}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

const short = (e) => `${e.nickname} · ${e.full_name.replace(/^(นาย|นางสาว|นาง)\s*/, '')}${e.plant ? ` (แพล้น ${e.plant})` : ''}`;

function useLeaves(month, version) {
  const [leaves, setLeaves] = useState([]);
  useEffect(() => { if (month) fetchLeavesWithClosures(month).then(setLeaves); }, [month, version]);
  return leaves;
}

function LoaderPay({ me, employees, months, month, setMonth, version, deptSelect, per }) {
  const { period, range } = per;
  const staff = employees.filter((e) => e.department === 'พนักงานโหลด');
  const [who, setWho] = useState('');
  const [sales, setSales] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [tick, setTick] = useState(0);
  const [pick, setPick] = useState(null);
  const [msg, setMsg] = useState(null);
  const leaves = useLeaves(month, version);
  useEffect(() => { if (!who && staff[0]) setWho(staff[0].nickname); }, [staff, who]);
  useEffect(() => { if (month) fetchSales(month).then(setSales); }, [month, version]);
  useEffect(() => { if (month) fetchTransfers(month).then(setTransfers); }, [month, version, tick]);
  useEffect(() => { setPick(null); setMsg(null); }, [who, period, month, range.from, range.to]);
  const emp = staff.find((e) => e.nickname === who);
  const r = emp && month ? calcLoadPay({ month, periodId: Number(period), emp, sales, transfers, employees, leaves: leaves.filter((l) => l.employee_id === emp.id), range }) : null;
  // คนรับโยก: พนักงานโหลด / โกย ที่ทำงานอยู่ ยกเว้นตัวเอง
  const takers = employees.filter((e) => e.active !== false && e.id !== emp?.id && ['พนักงานโหลด', 'พนักงานโกย'].includes(e.department));

  const [toId, setToId] = useState('');
  const [amt, setAmt] = useState('');
  const openPick = (row) => { setPick(row.key); setToId(''); setAmt(String(row.gross)); };
  const doMove = async (row) => {
    const to = employees.find((e) => e.id === Number(toId));
    if (!to) { setMsg({ err: true, text: 'เลือกคนรับก่อน' }); return; }
    const n = Number(amt);
    if (!(n > 0) || n > row.gross) { setMsg({ err: true, text: `จำนวนเงินต้องมากกว่า 0 และไม่เกิน ${baht(row.gross)} ฿` }); return; }
    try {
      await addTransfer({ date: row.date, plant: emp.plant ?? null, from_employee_id: emp.id, to_employee_id: to.id, amount: n >= row.gross ? null : n });
      logActivity('load_transfer', `${dateLabel(row.date)} · ${emp.nickname} → ${to.nickname} · ${baht(n)} ฿${n < row.gross ? ` (จาก ${baht(row.gross)} ฿)` : ''}`);
      setMsg({ text: `โยกค่าโหลด ${dateLabel(row.date)} ให้ ${to.nickname} ${baht(n)} ฿ แล้ว` });
      setPick(null); setTick((t) => t + 1);
    } catch (e) { setMsg({ err: true, text: e.message }); }
  };
  const undo = async (row) => {
    if (!window.confirm(`ยกเลิกการโยกค่าโหลดวันที่ ${dateLabel(row.date)}?`)) return;
    try {
      await removeTransfer(row.transferId);
      logActivity('load_transfer_undo', `${dateLabel(row.date)} · ${row.outTo ? `${emp.nickname} → ${row.outTo}` : `${row.inFrom} → ${emp.nickname}`}`);
      setMsg({ text: 'ยกเลิกการโยกแล้ว' }); setTick((t) => t + 1);
    } catch (e) { setMsg({ err: true, text: e.message }); }
  };
  const paid = (r?.rows || []).filter((d) => d.amount > 0);

  return (
    <>
      <Banner kicker={`ค่าโหลดนับจากเบอร์รถในไฟล์ตารางงาน · ${monthLabel(month)}`} title="ค่าโหลด & ค่าจ้าง"
        stats={[['ยอดสุทธิงวดนี้', r ? `${baht(r.net)} ฿` : '—'], ['โหลดรวม', r ? `${r.trucks} คัน` : '—'], ['แพล้น', emp?.plant ? emp.plant : 'ทั้งหมด']]} />
      <section className="card filters">
        {deptSelect}
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="พนักงานโหลด" value={who} onChange={setWho}
          options={staff.length ? staff.map((e) => [e.nickname, short(e)]) : [['', 'ยังไม่มีพนักงานโหลด']]} />
        <PeriodPick p={per} item="ค่าโหลด" />
      </section>
      <PeriodNote p={per} />
      {r && (
        <div className="cards">
          <MoneyCard label="ค่าโหลด" value={baht(r.fee)} hint={`${r.trucks} คัน × ${r.rate} ฿`} bg="#EEF0FB" fg="#262C5E" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าโหลด" bg="#FEE2E2" fg="#B91C1C" />
          <WageCards r={r} emp={emp} />
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={per.text} bg="#4F5FD8" solid />
        </div>
      )}
      {r?.conflicts > 0 && (
        <div className="msg" style={{ background: '#FEF3C7', color: '#92400E' }}>
          ⚠️ มี {r.conflicts} วันที่ {emp.nickname} ลาแต่ยังได้ค่าโหลด (แถวสีเหลือง) · กด "โยก" แล้วเลือกคนที่มาโหลดแทน
        </div>
      )}
      {r && <Payslip me={me} people={staff} who={who} onWho={setWho} emp={emp} r={r} month={month} periodId={Number(period)} range={range} />}
      {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
      <Table head={['วันที่', 'งาน', 'คิว', 'จำนวนคัน', 'จำนวนเงิน', 'โยกค่าโหลด']} empty="ไม่มีงานโหลดในงวดนี้ (ต้องมีไฟล์ตารางงานของเดือนนี้)"
        foot={[`รวม ${new Set(paid.map((d) => d.date)).size} วัน`, paid.reduce((a, d) => a + d.jobs, 0), paid.reduce((a, d) => a + d.queue, 0).toLocaleString('th-TH'), `${r?.trucks ?? 0} คัน`, `${baht(r?.fee)} ฿`, r?.outCount || r?.inCount ? `โยกออก ${r.outCount} · รับ ${r.inCount}` : '']}>
        {(r?.rows || []).map((d) => {
          const warn = d.leave && !d.outTo && !d.inFrom;
          return (
            <tr key={d.key} className={warn ? 'hl-leave' : d.outTo && !d.partial ? 'row-out' : d.inFrom ? 'row-in' : ''}>
              <td style={{ whiteSpace: 'nowrap' }}>
                {dateLabel(d.date)}
                {d.leave && <span className="tag" style={{ background: '#F59E0B', color: '#fff' }}>{d.leave.kind === 'half' ? 'ลาครึ่งวัน' : 'ลา'}</span>}
              </td>
              <td>{d.jobs}</td>
              <td>{d.queue}</td>
              <td>{d.outTo && !d.partial ? <s>{d.trucks}</s> : d.trucks}</td>
              <td style={{ color: d.outTo && !d.partial ? '#9AA1C4' : '#3A46B5', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {d.outTo || d.partial ? <><s style={{ color: '#9AA1C4', fontWeight: 400 }}>{baht(d.gross)}</s> {baht(d.amount)} ฿</> : `${baht(d.amount)} ฿`}
              </td>
              <td style={{ whiteSpace: 'nowrap' }}>
                {d.outTo ? (
                  <>→ {d.outTo} {baht(d.moved)} ฿ <button type="button" className="link red" onClick={() => undo(d)}>ยกเลิก</button></>
                ) : d.inFrom ? (
                  <><span className="tag" style={{ margin: 0, background: '#D1FAE5', color: '#047857' }}>รับแทน {d.inFrom}{d.inPlant ? ` · แพล้น ${d.inPlant}` : ''}{d.partial ? ` · ${baht(d.moved)} ฿` : ''}</span> <button type="button" className="link red" onClick={() => undo(d)}>ยกเลิก</button></>
                ) : pick === d.key ? (
                  <span style={{ display: 'inline-flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <select className="mini-sel" value={toId} autoFocus onChange={(e) => setToId(e.target.value)}>
                      <option value="" disabled>เลือกคนรับ…</option>
                      {takers.map((e) => <option key={e.id} value={e.id}>{e.nickname}{e.plant ? ` (แพล้น ${e.plant})` : ''}</option>)}
                    </select>
                    <input className="mini-sel" type="number" inputMode="decimal" min="1" max={d.gross} step="any" value={amt}
                      onChange={(e) => setAmt(e.target.value)} style={{ width: 90 }} aria-label="จำนวนเงินที่โยก" /> ฿
                    <button type="button" className="link" style={{ fontWeight: 700 }} onClick={() => doMove(d)}>ยืนยัน</button>
                    <button type="button" className="link" onClick={() => setPick(null)}>ปิด</button>
                  </span>
                ) : (
                  <button type="button" className={'link' + (warn ? ' red' : '')} style={warn ? { fontWeight: 700 } : null} onClick={() => openPick(d)}>โยก</button>
                )}
              </td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}

function ShovelPay({ me, employees, months, month, setMonth, version, deptSelect, per }) {
  const { period, range } = per;
  const staff = employees.filter((e) => e.department === 'พนักงานโกย');
  const [who, setWho] = useState('');
  const leaves = useLeaves(month, version);
  useEffect(() => { if (!who && staff[0]) setWho(staff[0].nickname); }, [staff, who]);
  const emp = staff.find((e) => e.nickname === who);
  const r = emp && month ? calcDailyPay({ month, periodId: Number(period), emp, leaves: leaves.filter((l) => l.employee_id === emp.id), range }) : null;

  return (
    <>
      <Banner kicker={`ค่าแรงรายวันแยก 3 งวด หักวันลาในระบบ · ${monthLabel(month)}`} title="ค่าจ้างพนักงานโกย"
        stats={[['ยอดสุทธิงวดนี้', r ? `${baht(r.net)} ฿` : '—'], ['วันทำงาน', r ? r.workDays : '—'], ['วันลา', r ? r.leaveDays : '—']]} />
      <section className="card filters">
        {deptSelect}
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="พนักงานโกย" value={who} onChange={setWho}
          options={staff.length ? staff.map((e) => [e.nickname, short(e)]) : [['', 'ยังไม่มีพนักงานโกย']]} />
        <PeriodPick p={per} item="ค่าแรง" />
      </section>
      <PeriodNote p={per} />
      {r && (
        <div className="cards">
          <MoneyCard label={r.salaried ? 'เงินเดือน' : 'ค่าแรง'} value={baht(r.wage)}
            hint={r.salaried ? (r.isLast ? `จ่ายเต็มในงวด 3 · ลา ${r.leaveDays} วัน ไม่หัก` : 'พนักงานเงินเดือน จ่ายในงวด 3') : `${r.workDays} วัน × ${emp.daily_wage ?? 0} (ลา ${r.leaveDays} วัน จาก ${r.days} วัน)`} bg="#D1FAE5" fg="#047857" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าแรง" bg="#FEE2E2" fg="#B91C1C" />
          {r.isLast && <MoneyCard label="ประกันสังคม" value={'−' + baht(r.social)} hint="ต่อเดือน" bg="#E6E9FB" fg="#3A46B5" />}
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={per.text} bg="#4F5FD8" solid />
        </div>
      )}
      {r && <Payslip me={me} people={staff} who={who} onWho={setWho} emp={emp} r={r} month={month} periodId={Number(period)} range={range} />}
      <Table head={['วันที่ลา', 'ประเภท', 'หมายเหตุ', 'จำนวนวัน']} empty={r?.salaried ? 'ไม่มีการลาในงวดนี้' : 'ไม่มีการลาในงวดนี้ · คิดค่าแรงเต็มทุกวัน'}
        foot={[`รวม ${r?.leaves.length ?? 0} รายการ`, '', '', `${r?.leaveDays ?? 0} วัน`]}>
        {(r?.leaves || []).map((l) => (
          <tr key={l.id}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(l.date)}</td>
            <td>{l.kind === 'full' ? 'เต็มวัน' : 'ครึ่งวัน'}</td>
            <td>{l.note || '—'}</td>
            <td>{l.days}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

function ExportBar({ month, per }) {
  const { period, dates } = per;
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    try {
      if (DEMO) throw new Error('โหมดพรีวิว: ส่งออกไฟล์ได้หลังขึ้นเว็บจริง');
      const res = await authFetch(`/api/export?month=${month}&period=${period}&from=${dates.from}&to=${dates.to}`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'ส่งออกไม่สำเร็จ');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ค่าจ้าง_${monthLabel(month)}_งวด${period}.xlsx`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setMsg({ text: 'ส่งออกแล้ว' });
    } catch (e) {
      setMsg({ err: true, text: e.message });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12, borderTop: '5px solid #262C5E' }}>
      <div className="filters" style={{ padding: 0 }}>
        <div className="field" style={{ justifyContent: 'center' }}>
          <b style={{ fontSize: 16, color: '#262C5E' }}>ค่าจ้าง (.xlsx)</b>
        </div>
        <div className="field" style={{ justifyContent: 'center' }}>{per.text}</div>
        <button type="button" className="btn" style={{ background: '#262C5E' }} disabled={busy || !month} onClick={run} aria-label="ดาวน์โหลดไฟล์ค่าจ้าง .xlsx" title="ดาวน์โหลด .xlsx">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>{busy ? '…' : null}
        </button>
      </div>
      {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
    </section>
  );
}

export default function Pay(props) {
  const [dept, setDept] = useState('พนักงานขับรถ');
  const per = usePeriod(props.month); // ใช้ร่วมกันทุกแผนก สลิป และไฟล์ Excel
  // แผนกจากหน้าพนักงาน (ยกเว้นพนักงานขาย ค่าจ้างอยู่หน้ายอดขาย)
  const payDepts = departmentsOf(props.employees).filter((d) => d !== 'พนักงานขาย');
  const deptSelect = <Select label="แผนก" value={dept} onChange={setDept} options={payDepts.map((d) => [d, d])} />;
  const C = dept === 'พนักงานโหลด' ? LoaderPay : dept === 'พนักงานโกย' ? ShovelPay : dept === 'พนักงานขับรถ' ? DriverPay : null;
  return (
    <>
      {C ? <C {...props} per={per} deptSelect={deptSelect} /> : <>{deptSelect}<div className="msg">แผนกนี้ยังไม่มีหน้าคำนวณค่าจ้าง</div></>}
      <ExportBar month={props.month} per={per} />
    </>
  );
}
