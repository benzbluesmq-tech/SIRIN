import { useEffect, useMemo, useState } from 'react';
import { fetchTrips, fetchTripsRange, fetchLeavesRangeWithClosures, matchEmployee, dateLabel } from '../lib/supabase.js';
import { todayBkk } from '../lib/pay.js';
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

// จำนวนวันตามปฏิทินในช่วง (นับถึงวันนี้ ตามเวลาไทย เหมือนการคิดค่าจ้าง)
const calendarDays = (from, to) => {
  const end = to < todayBkk() ? to : todayBkk();
  if (!from || !end || end < from) return 0;
  return Math.round((Date.parse(end) - Date.parse(from)) / 86400000) + 1;
};

export default function Drivers({ employees, month, version }) {
  const [range, setRange] = useDateRange(month);
  const [trips, setTrips] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(false);
  const [driver, setDriver] = useState('');
  useEffect(() => {
    if (!range.from || !range.to || range.from > range.to) return;
    let live = true;
    setLoading(true);
    Promise.all([fetchTripsRange(range.from, range.to), fetchLeavesRangeWithClosures(range.from, range.to)])
      .then(([t, lv]) => { if (live) { setTrips(t); setLeaves(lv); } })
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [range.from, range.to, version]);

  const drivers = driverList(employees);
  const rows = useMemo(() => {
    return trips
      .map((t) => ({ ...t, emp: matchEmployee(t.driver_name, employees) }))
      .filter((t) => !driver || (t.emp ? t.emp.nickname === driver : t.driver_name === driver));
  }, [trips, employees, driver]);

  const summary = useMemo(() => {
    const cal = calendarDays(range.from, range.to);
    return drivers.filter((d) => !driver || d.nickname === driver).map((d) => {
      // หักเฉพาะวันลาที่อยู่ในช่วงวันที่ที่นับ (ตั้งแต่วันเริ่มถึงวันนี้หรือวันสิ้นสุดที่เลือก)
      const mine = leaves.filter((l) => l.employee_id === d.id && l.date >= range.from && l.date <= (range.to < todayBkk() ? range.to : todayBkk()));
      const leaveRows = mine.filter((l) => !l.closure);
      const closureRows = mine.filter((l) => l.closure).sort((a, b) => a.date.localeCompare(b.date));
      const leaveDays = leaveRows.reduce((s, l) => s + (l.kind === 'half' ? 0.5 : 1), 0);
      const closureDays = closureRows.reduce((s, l) => s + Number(l.days), 0); // วันที่ลงลาไว้แล้วไม่นับซ้ำ
      const tripCount = trips.filter((t) => matchEmployee(t.driver_name, employees)?.id === d.id).length;
      return { d, cal, leaveDays, closureDays, closureDates: closureRows.map((l) => dateLabel(l.date)), work: Math.max(0, cal - leaveDays - closureDays), tripCount };
    });
  }, [drivers, driver, leaves, trips, employees, range.from, range.to]);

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
      <Table head={['คนขับ', 'วันตามปฏิทิน', 'วันลา', 'วันปิดแพล้น', 'วันทำงาน', 'เที่ยววิ่ง']}
        empty="ไม่มีข้อมูลคนขับ"
        foot={['', '', `${summary.reduce((s, r) => s + r.leaveDays, 0)} วัน`, `${summary.reduce((s, r) => s + r.closureDays, 0)} วัน`, `${summary.reduce((s, r) => s + r.work, 0)} วัน`, `${summary.reduce((s, r) => s + r.tripCount, 0)} เที่ยว`]}>
        {summary.map(({ d, cal, leaveDays, closureDays, closureDates, work, tripCount }) => (
          <tr key={d.id}>
            <td>{d.nickname}</td>
            <td>{cal} วัน</td>
            <td>{leaveDays} วัน</td>
            <td>{closureDays} วัน{closureDates.length > 0 && <div style={{ fontSize: 12, color: '#6B7280' }}>{closureDates.join(', ')}</div>}</td>
            <td><b>{work} วัน</b></td>
            <td>{tripCount} เที่ยว</td>
          </tr>
        ))}
      </Table>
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
