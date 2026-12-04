import { useEffect, useMemo, useState } from 'react';
import { fetchTrips, fetchTripsRange, matchEmployee, dateLabel } from '../lib/supabase.js';
import { Banner, Select, Table, DateRange, useDateRange } from '../ui.jsx';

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

export default function Drivers({ employees, month, version }) {
  const [range, setRange] = useDateRange(month);
  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [driver, setDriver] = useState('');
  useEffect(() => {
    if (!range.from || !range.to || range.from > range.to) return;
    let live = true;
    setLoading(true);
    fetchTripsRange(range.from, range.to).then((t) => live && setTrips(t)).finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [range.from, range.to, version]);

  const drivers = driverList(employees);
  const rows = useMemo(() => {
    return trips
      .map((t) => ({ ...t, emp: matchEmployee(t.driver_name, employees) }))
      .filter((t) => !driver || (t.emp ? t.emp.nickname === driver : t.driver_name === driver));
  }, [trips, employees, driver]);

  const totalQueue = rows.reduce((s, t) => s + Number(t.queue), 0);
  const activeDrivers = new Set(rows.map((t) => t.emp?.nickname || t.driver_name)).size;

  return (
    <>
      <Banner kicker={`รายละเอียดการวิ่งงานรายบุคคล · ${dateLabel(range.from)} – ${dateLabel(range.to)}`} title="คนขับ"
        stats={[['เที่ยวรวม', rows.length], ['คิวรวม', totalQueue.toLocaleString('th-TH')], ['คนขับที่วิ่ง', activeDrivers]]} />
      <section className="card filters">
        <DateRange value={range} onChange={setRange} />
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
            <td><span className="pill" style={{ background: '#EEF0FB', color: '#262C5E' }}>{t.queue} คิว</span></td>
            <td>{t.emp?.nickname || t.driver_name}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{t.truck_plate}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
