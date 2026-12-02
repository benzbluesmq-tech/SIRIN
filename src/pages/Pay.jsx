import { useEffect, useMemo, useState } from 'react';
import { fetchLeaves, fetchSales, matchEmployee, dateLabel, monthLabel, baht, DEMO, authFetch } from '../lib/supabase.js';
import { PERIODS, calcPay, calcLoadPay, calcDailyPay } from '../lib/pay.js';
import { Banner, Select, MonthSelect, Table } from '../ui.jsx';
import { useTrips, driverList } from './Drivers.jsx';

function MoneyCard({ label, value, hint, bg, fg, solid }) {
  return (
    <div className="mcard" style={{ background: bg, boxShadow: solid ? `0 8px 20px ${bg}55` : 'none' }}>
      <span style={{ color: solid ? 'rgba(255,255,255,.9)' : fg }}>{label}</span>
      <b style={{ color: solid ? '#fff' : fg }}>{value} ฿</b>
      <small style={solid ? { color: 'rgba(255,255,255,.85)' } : null}>{hint}</small>
    </div>
  );
}

function DriverPay({ employees, months, month, setMonth, version, deptSelect }) {
  const { trips } = useTrips(month, version);
  const [leaves, setLeaves] = useState([]);
  const drivers = driverList(employees);
  const [driver, setDriver] = useState('');
  const [period, setPeriod] = useState('1');

  useEffect(() => {
    if (!driver && drivers[0]) setDriver(drivers[0].nickname);
  }, [drivers, driver]);
  useEffect(() => {
    if (month) fetchLeaves(month).then(setLeaves);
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
    return calcPay({ month, periodId: Number(period), emp, trips: mine, leaves: leaves.filter((l) => l.employee_id === emp.id) });
  }, [emp, month, trips, employees, leaves, period]);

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
        <Select label="งวด" value={period} onChange={setPeriod} options={PERIODS.map((p) => [String(p.id), p.label])} />
        <Select label="แบบการคิดค่าเที่ยว" value={curMode} onChange={setMode}
          options={[['normal', `ค่าเที่ยวปกติ · ${base?.trip_rate ?? 90} ฿/เที่ยว`],
            ['min', `ค่าเที่ยวขั้นต่ำ · ≤${base?.mix_max_queue ?? 2} คิว ${base?.mix_rate ?? 40} ฿ / มากกว่า ${base?.trip_rate ?? 90} ฿`]]} />
      </section>
      {r && (
        <div className="cards">
          <MoneyCard label="ค่าเที่ยว" value={baht(r.fee)} hint={rateHint} bg="#F4F4F5" fg="#27272A" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าเที่ยว" bg="#FEE2E2" fg="#B91C1C" />
          {r.isLast && <MoneyCard label="ค่าจ้าง" value={baht(r.wage)} hint={`${r.workDays} วัน × ${emp.daily_wage} (ลา ${r.leaveDays} วัน)`} bg="#D1FAE5" fg="#047857" />}
          {r.isLast && <MoneyCard label="ประกันสังคม" value={'−' + baht(r.social)} hint="ต่อเดือน" bg="#FFEDD5" fg="#C2410C" />}
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={PERIODS[Number(period) - 1].label} bg="#EA580C" solid />
        </div>
      )}
      {r && curMode === 'min' && (
        <div className="msg" style={{ background: '#FFEDD5', color: '#9A3412' }}>
          คิดแบบค่าเที่ยวขั้นต่ำ · มี {r.minTrips} เที่ยวที่คิวไม่เกิน {emp.mix_max_queue} คิว (จ่าย {emp.mix_rate} ฿) จากทั้งหมด {r.tripCount} เที่ยว
        </div>
      )}
      <Table head={curMode === 'min' ? ['วันที่', 'จำนวนเที่ยว', 'เที่ยวขั้นต่ำ', 'คิว', 'จำนวนเงิน'] : ['วันที่', 'จำนวนเที่ยว', 'คิว', 'จำนวนเงิน']} empty="ไม่มีเที่ยววิ่งในงวดนี้">
        {(r?.rows || []).map((d) => (
          <tr key={d.date}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(d.date)}</td>
            <td>{d.trips}</td>
            {curMode === 'min' && <td>{d.minTrips ? <span className="pill" style={{ background: '#FFEDD5', color: '#C2410C' }}>{d.minTrips} เที่ยว</span> : '—'}</td>}
            <td>{d.queue}</td>
            <td style={{ color: '#C2410C', fontWeight: 600 }}>{baht(d.amount)} ฿</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

const DEPTS = [['พนักงานขับรถ', 'คนขับ'], ['พนักงานโหลด', 'พนักงานโหลด'], ['พนักงานโกย', 'พนักงานโกย']];
const short = (e) => `${e.nickname} · ${e.full_name.replace(/^(นาย|นางสาว|นาง)\s*/, '')}${e.plant ? ` (แพล้น ${e.plant})` : ''}`;

function useLeaves(month, version) {
  const [leaves, setLeaves] = useState([]);
  useEffect(() => { if (month) fetchLeaves(month).then(setLeaves); }, [month, version]);
  return leaves;
}

function LoaderPay({ employees, months, month, setMonth, version, deptSelect }) {
  const staff = employees.filter((e) => e.department === 'พนักงานโหลด');
  const [who, setWho] = useState('');
  const [period, setPeriod] = useState('1');
  const [sales, setSales] = useState([]);
  const leaves = useLeaves(month, version);
  useEffect(() => { if (!who && staff[0]) setWho(staff[0].nickname); }, [staff, who]);
  useEffect(() => { if (month) fetchSales(month).then(setSales); }, [month, version]);
  const emp = staff.find((e) => e.nickname === who);
  const r = emp && month ? calcLoadPay({ month, periodId: Number(period), emp, sales, leaves: leaves.filter((l) => l.employee_id === emp.id) }) : null;

  return (
    <>
      <Banner kicker={`ค่าโหลดนับจากเบอร์รถในไฟล์ตารางงาน · ${monthLabel(month)}`} title="ค่าโหลด & ค่าจ้าง"
        stats={[['ยอดสุทธิงวดนี้', r ? `${baht(r.net)} ฿` : '—'], ['โหลดรวม', r ? `${r.trucks} คัน` : '—'], ['แพล้น', emp?.plant ? emp.plant : 'ทั้งหมด']]} />
      <section className="card filters">
        {deptSelect}
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="พนักงานโหลด" value={who} onChange={setWho}
          options={staff.length ? staff.map((e) => [e.nickname, short(e)]) : [['', 'ยังไม่มีพนักงานโหลด']]} />
        <Select label="งวด" value={period} onChange={setPeriod} options={PERIODS.map((p) => [String(p.id), p.label])} />
      </section>
      {r && (
        <div className="cards">
          <MoneyCard label="ค่าโหลด" value={baht(r.fee)} hint={`${r.trucks} คัน × ${r.rate} ฿`} bg="#F4F4F5" fg="#27272A" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าโหลด" bg="#FEE2E2" fg="#B91C1C" />
          {r.isLast && <MoneyCard label={r.salaried ? 'เงินเดือน' : 'ค่าจ้าง'} value={baht(r.wage)} hint={r.salaried ? `เงินเดือน · ลา ${r.leaveDays} วัน ไม่หัก` : `${r.workDays} วัน × ${emp.daily_wage ?? 0} (ลา ${r.leaveDays} วัน)`} bg="#D1FAE5" fg="#047857" />}
          {r.isLast && <MoneyCard label="ประกันสังคม" value={'−' + baht(r.social)} hint="ต่อเดือน" bg="#FFEDD5" fg="#C2410C" />}
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={PERIODS[Number(period) - 1].label} bg="#EA580C" solid />
        </div>
      )}
      <Table head={['วันที่', 'งาน', 'คิว', 'จำนวนคัน', 'จำนวนเงิน']} empty="ไม่มีงานโหลดในงวดนี้ (ต้องมีไฟล์ตารางงานของเดือนนี้)">
        {(r?.rows || []).map((d) => (
          <tr key={d.date}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(d.date)}</td>
            <td>{d.jobs}</td>
            <td>{d.queue}</td>
            <td>{d.trucks}</td>
            <td style={{ color: '#C2410C', fontWeight: 600 }}>{baht(d.amount)} ฿</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

function ShovelPay({ employees, months, month, setMonth, version, deptSelect }) {
  const staff = employees.filter((e) => e.department === 'พนักงานโกย');
  const [who, setWho] = useState('');
  const [period, setPeriod] = useState('1');
  const leaves = useLeaves(month, version);
  useEffect(() => { if (!who && staff[0]) setWho(staff[0].nickname); }, [staff, who]);
  const emp = staff.find((e) => e.nickname === who);
  const r = emp && month ? calcDailyPay({ month, periodId: Number(period), emp, leaves: leaves.filter((l) => l.employee_id === emp.id) }) : null;

  return (
    <>
      <Banner kicker={`ค่าแรงรายวันแยก 3 งวด หักวันลาในระบบ · ${monthLabel(month)}`} title="ค่าจ้างพนักงานโกย"
        stats={[['ยอดสุทธิงวดนี้', r ? `${baht(r.net)} ฿` : '—'], ['วันทำงาน', r ? r.workDays : '—'], ['วันลา', r ? r.leaveDays : '—']]} />
      <section className="card filters">
        {deptSelect}
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="พนักงานโกย" value={who} onChange={setWho}
          options={staff.length ? staff.map((e) => [e.nickname, short(e)]) : [['', 'ยังไม่มีพนักงานโกย']]} />
        <Select label="งวด" value={period} onChange={setPeriod} options={PERIODS.map((p) => [String(p.id), p.label])} />
      </section>
      {r && (
        <div className="cards">
          <MoneyCard label={r.salaried ? 'เงินเดือน' : 'ค่าแรง'} value={baht(r.wage)}
            hint={r.salaried ? (r.isLast ? `จ่ายเต็มในงวด 3 · ลา ${r.leaveDays} วัน ไม่หัก` : 'พนักงานเงินเดือน จ่ายในงวด 3') : `${r.workDays} วัน × ${emp.daily_wage ?? 0} (ลา ${r.leaveDays} วัน จาก ${r.days} วัน)`} bg="#D1FAE5" fg="#047857" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าแรง" bg="#FEE2E2" fg="#B91C1C" />
          {r.isLast && <MoneyCard label="ประกันสังคม" value={'−' + baht(r.social)} hint="ต่อเดือน" bg="#FFEDD5" fg="#C2410C" />}
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={PERIODS[Number(period) - 1].label} bg="#EA580C" solid />
        </div>
      )}
      <Table head={['วันที่ลา', 'ประเภท', 'หมายเหตุ', 'จำนวนวัน']} empty={r?.salaried ? 'ไม่มีการลาในงวดนี้' : 'ไม่มีการลาในงวดนี้ · คิดค่าแรงเต็มทุกวัน'}>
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

function ExportBar({ month }) {
  const [period, setPeriod] = useState('1');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const run = async () => {
    setBusy(true); setMsg(null);
    try {
      if (DEMO) throw new Error('โหมดพรีวิว: ส่งออกไฟล์ได้หลังขึ้นเว็บจริง');
      const res = await authFetch(`/api/export?month=${month}&period=${period}`);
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
    <section className="card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12, borderTop: '5px solid #27272A' }}>
      <div className="filters" style={{ padding: 0 }}>
        <div className="field" style={{ justifyContent: 'center' }}>
          <b style={{ fontSize: 16, color: '#27272A' }}>ส่งออกแบบฟอร์มค่าจ้าง (.xlsx)</b>
          <span style={{ fontWeight: 400 }}>พนักงานขับ + พนักงานทั่วไป (โหลด / โกย) · {monthLabel(month)}</span>
        </div>
        <Select label="งวด" value={period} onChange={setPeriod} options={PERIODS.map((p) => [String(p.id), p.label])} />
        <button type="button" className="btn" style={{ background: '#27272A' }} disabled={busy || !month} onClick={run}>
          {busy ? 'กำลังสร้างไฟล์…' : 'ส่งออก .xlsx'}
        </button>
      </div>
      {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
    </section>
  );
}

export default function Pay(props) {
  const [dept, setDept] = useState('พนักงานขับรถ');
  const deptSelect = <Select label="แผนก" value={dept} onChange={setDept} options={DEPTS} />;
  const C = dept === 'พนักงานโหลด' ? LoaderPay : dept === 'พนักงานโกย' ? ShovelPay : DriverPay;
  return (
    <>
      <C {...props} deptSelect={deptSelect} />
      <ExportBar month={props.month} />
    </>
  );
}
