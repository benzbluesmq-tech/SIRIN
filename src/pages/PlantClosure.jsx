import { useEffect, useState } from 'react';
import { sb, fetchClosuresRange, dateLabel, monthRange, DEMO } from '../lib/supabase.js';
import { Banner, Select, Table, DateRange } from '../ui.jsx';
import { departmentsOf, staffIn, staffLabel } from '../lib/staff.js';

const today = () => new Date().toLocaleDateString('sv-SE');
// รายการวันที่ตั้งแต่ from ถึง to (รวมหัวท้าย)
const dayList = (from, to) => {
  const out = []; if (!from || !to || to < from) return out;
  const d = new Date(from + 'T00:00:00Z'); const end = new Date(to + 'T00:00:00Z');
  while (d <= end && out.length < 400) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};

// หน้าปิดแพล้น: บันทึกรายคน แยกจากระบบการลา
// พนักงานรายวัน: วันที่ปิดแพล้นหักค่าจ้างเหมือนวันลา · พนักงานเงินเดือน: ไม่หัก
export default function PlantClosure({ employees, version }) {
  const allDepts = departmentsOf(employees);
  const [dept, setDept] = useState(allDepts[0] || '');
  const staff = staffIn(employees, dept);
  const empById = Object.fromEntries(employees.map((e) => [e.id, e]));
  const [employeeId, setEmployeeId] = useState('');
  const [date, setDate] = useState(today());
  const [to, setTo] = useState(today());
  const [listDept, setListDept] = useState('');
  const [listWho, setListWho] = useState('');
  const [range, setRange] = useState(() => { const [from, to] = monthRange(today().slice(0, 7)); return { from, to }; });
  const [rows, setRows] = useState([]);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!staff.some((e) => String(e.id) === String(employeeId))) {
      setEmployeeId(staff[0] ? String(staff[0].id) : '');
    }
  }, [dept, employees.length]);
  useEffect(() => {
    if (range.from && range.to && range.from <= range.to) fetchClosuresRange(range.from, range.to).then(setRows);
  }, [range.from, range.to, version, tick]);

  const save = async () => {
    setBusy(true); setMsg(null);
    const days = dayList(date, to || date);
    if (!days.length) { setBusy(false); setMsg({ err: true, text: 'วันที่ "ถึง" ต้องไม่ก่อนวันที่ "จาก"' }); return; }
    if (days.length > 62) { setBusy(false); setMsg({ err: true, text: 'เลือกช่วงได้ไม่เกิน 62 วัน' }); return; }
    const payload = days.map((d) => ({ employee_id: Number(employeeId), date: d }));
    const { error } = await sb.from('plant_closures').insert(payload);
    setBusy(false);
    if (error) {
      setMsg({ err: true, text: error.code === '23505' ? 'มีบางวันในช่วงนี้ที่บันทึกปิดแพล้นของคนนี้ไว้แล้ว' : error.message });
      return;
    }
    setMsg({ text: `บันทึกปิดแพล้นแล้ว ${payload.length} วัน` });
    if (date < range.from) setRange((r) => ({ ...r, from: date }));
    if ((to || date) > range.to) setRange((r) => ({ ...r, to: to || date }));
    setTick((t) => t + 1);
  };

  const remove = async (r) => {
    if (!DEMO && !window.confirm(`ลบปิดแพล้นของ ${empById[r.employee_id]?.nickname} วันที่ ${dateLabel(r.date)}?`)) return;
    await sb.from('plant_closures').delete().eq('id', r.id);
    setTick((t) => t + 1);
  };

  const listStaff = staffIn(employees, listDept);
  const shown = rows
    .filter((r) => !listDept || empById[r.employee_id]?.department === listDept)
    .filter((r) => !listWho || String(r.employee_id) === listWho);
  const rangeLabel = `${dateLabel(range.from)} – ${dateLabel(range.to)}`;

  return (
    <>
      <Banner kicker={`ปิดแพล้น · ${rangeLabel}`} title="ปิดแพล้น"
        stats={[['วันปิดแพล้นในช่วงนี้', shown.length], ['จำนวนคน', new Set(shown.map((r) => r.employee_id)).size]]} />
      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16, borderTop: '5px solid #10B981' }}>
        <h2 style={{ margin: 0, fontSize: 18, color: '#047857' }}>บันทึกปิดแพล้น</h2>
        <div className="filters" style={{ padding: 0 }}>
          <Select label="แผนก" value={dept} onChange={setDept} options={allDepts.map((d) => [d, d])} />
          <Select label="ชื่อ" value={employeeId} onChange={setEmployeeId}
            options={staff.length ? staff.map((e) => [String(e.id), staffLabel(e)]) : [['', 'ไม่มีพนักงานในแผนกนี้']]} />
          <label className="field">ตั้งแต่วันที่
            <input type="date" className="sel" value={date} onChange={(e) => { const v = e.target.value; setDate(v); if (!to || to < v) setTo(v); }} />
          </label>
          <label className="field">ถึงวันที่
            <input type="date" className="sel" value={to} min={date} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button type="button" className="btn" disabled={busy || !employeeId || !date} onClick={save}>+ บันทึกปิดแพล้น</button>
        </div>
        {empById[employeeId]?.monthly_wage != null && (
          <div className="msg" style={{ background: '#EEF0FB', color: '#262C5E' }}>พนักงานเงินเดือน · บันทึกไว้เป็นประวัติ ไม่หักค่าแรง</div>
        )}
        {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
      </section>
      <section className="card filters">
        <DateRange value={range} onChange={setRange} />
        <Select label="แผนก" value={listDept} onChange={(v) => { setListDept(v); setListWho(''); }} options={[['', 'ทุกแผนก'], ...allDepts.map((d) => [d, d])]} />
        <Select label="พนักงาน" value={listWho} onChange={setListWho}
          options={[['', 'ทุกคน'], ...listStaff.map((e) => [String(e.id), staffLabel(e)])]} />
      </section>
      <Table head={['วันที่', 'ชื่อ', 'แผนก', 'จัดการ']} empty="ไม่มีการปิดแพล้นในช่วงวันที่นี้"
        foot={[`รวม ${shown.length} วัน`, `${new Set(shown.map((r) => r.employee_id)).size} คน`, '', '']}>
        {shown.map((r) => (
          <tr key={r.id}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(r.date)}</td>
            <td>{empById[r.employee_id]?.nickname || '—'}</td>
            <td>{empById[r.employee_id]?.department || '—'}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="link red" onClick={() => remove(r)}>ลบ</button>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
