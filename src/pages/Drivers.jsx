import { useEffect, useMemo, useState } from 'react';
import { fetchTrips, matchEmployee, dateLabel, monthLabel } from '../lib/supabase.js';
import { PERIODS, inPeriod } from '../lib/pay.js';
import { Banner, Select, MonthSelect, Table } from '../ui.jsx';

export function useTrips(month, version) {
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!month) return;
    let live = true;
    setLoading(true);
    fetchTrips(month).then((t) => live && setTrips(t)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [month, version]);
  return { trips, loading };
}

export const driverList = (employees) => employees.filter((e) => e.department === 'พนักงานขับรถ');

export default function Drivers({ employees, months, month, setMonth, version }) {
  const { trips, loading } = useTrips(month, version);
  const [period, setPeriod] = useState('0');
  const [driver, setDriver] = useState('');

  const drivers = driverList(employees);
  const rows = useMemo(() => {
    const p = PERIODS.find((x) => String(x.id) === period);
    return trips
      .map((t) => ({ ...t, emp: matchEmployee(t.driver_name, employees) }))
      .filter((t) => inPeriod(t.date, p))
      .filter((t) => !driver || (t.emp ? t.emp.nickname === driver : t.driver_name === driver));
  }, [trips, employees, period, driver]);

  const totalQueue = rows.reduce((s, t) => s + Number(t.queue), 0);
  const activeDrivers = new Set(rows.map((t) => t.emp?.nickname || t.driver_name)).size;

  return (
    <>
      <Banner kicker={`รายละเอียดการวิ่งงานรายบุคคล · ${monthLabel(month)}`} title="คนขับ"
        stats={[['เที่ยวรวม', rows.length], ['คิวรวม', totalQueue.toLocaleString('th-TH')], ['คนขับที่วิ่ง', activeDrivers]]} />
      <section className="card filters">
        <MonthSelect months={months} value={month} onChange={setMonth} />
        <Select label="ช่วงวันที่" value={period} onChange={setPeriod}
          options={[['0', 'ทั้งเดือน'], ['1', '1–10'], ['2', '11–20'], ['3', '21–สิ้นเดือน']]} />
        <Select label="คนขับ" value={driver} onChange={setDriver}
          options={[['', 'ทั้งหมด'], ...drivers.map((d) => [d.nickname, `${d.nickname} · ${d.full_name.replace('นาย ', '')}`])]} />
      </section>
      <Table head={['ลำดับ', 'วันที่', 'หน้างาน', 'จำนวนคิว', 'ชื่อคนขับ', 'ทะเบียนรถ']}
        empty={loading ? 'กำลังโหลด…' : 'ไม่มีเที่ยววิ่งในช่วงนี้'}
        foot={[`รวม ${rows.length} เที่ยว`, '', '', `${totalQueue.toLocaleString('th-TH')} คิว`, `${activeDrivers} คน`, '']}>
        {rows.map((t, i) => (
          <tr key={t.id}>
            <td>{i + 1}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(t.date)}</td>
            <td style={{ minWidth: 200 }}>{t.site}</td>
            <td><span className="pill" style={{ background: '#F4F4F5', color: '#27272A' }}>{t.queue} คิว</span></td>
            <td>{t.emp?.nickname || t.driver_name}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{t.truck_plate}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
