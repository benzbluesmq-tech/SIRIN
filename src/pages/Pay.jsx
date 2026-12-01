import { useEffect, useMemo, useState } from 'react';
import { fetchLeaves, matchEmployee, dateLabel, monthLabel, baht } from '../lib/supabase.js';
import { PERIODS, calcPay } from '../lib/pay.js';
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

export default function Pay({ employees, months, month, setMonth, version }) {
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

  const emp = drivers.find((d) => d.nickname === driver);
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
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="คนขับ" value={driver} onChange={setDriver}
          options={drivers.map((d) => [d.nickname, `${d.nickname} · ${d.full_name.replace('นาย ', '')}`])} />
        <Select label="งวด" value={period} onChange={setPeriod} options={PERIODS.map((p) => [String(p.id), p.label])} />
      </section>
      {r && (
        <div className="cards">
          <MoneyCard label="ค่าเที่ยว" value={baht(r.fee)} hint={rateHint} bg="#DBEAFE" fg="#1D4ED8" />
          <MoneyCard label="หัก 3%" value={'−' + baht(r.tax)} hint="จากค่าเที่ยว" bg="#FEE2E2" fg="#B91C1C" />
          {r.isLast && <MoneyCard label="ค่าจ้าง" value={baht(r.wage)} hint={`${r.workDays} วัน × ${emp.daily_wage} (ลา ${r.leaveDays} วัน)`} bg="#D1FAE5" fg="#047857" />}
          {r.isLast && <MoneyCard label="ประกันสังคม" value={'−' + baht(r.social)} hint="ต่อเดือน" bg="#FCE7F3" fg="#BE185D" />}
          <MoneyCard label="ยอดสุทธิ" value={baht(r.net)} hint={PERIODS[Number(period) - 1].label} bg="#EA580C" solid />
        </div>
      )}
      <Table head={['วันที่', 'จำนวนเที่ยว', 'คิว', 'จำนวนเงิน']} empty="ไม่มีเที่ยววิ่งในงวดนี้">
        {(r?.rows || []).map((d) => (
          <tr key={d.date}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(d.date)}</td>
            <td>{d.trips}</td>
            <td>{d.queue}</td>
            <td style={{ color: '#C2410C', fontWeight: 600 }}>{baht(d.amount)} ฿</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
