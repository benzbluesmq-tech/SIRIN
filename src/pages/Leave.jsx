import { useEffect, useState } from 'react';
import { sb, fetchLeaves, dateLabel, monthLabel, DEMO } from '../lib/supabase.js';
import { Banner, Select, MonthSelect, Table } from '../ui.jsx';

const today = () => new Date().toLocaleDateString('sv-SE');

export default function Leave({ employees, months, month, setMonth, version }) {
  const [leaves, setLeaves] = useState([]);
  const [form, setForm] = useState({ id: null, employee_id: '', date: today(), kind: 'full' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);

  const staff = employees;
  const empById = Object.fromEntries(employees.map((e) => [e.id, e]));
  useEffect(() => {
    if (!form.employee_id && staff[0]) setForm((f) => ({ ...f, employee_id: String(staff[0].id) }));
  }, [staff, form.employee_id]);
  useEffect(() => {
    if (month) fetchLeaves(month).then(setLeaves);
  }, [month, version, tick]);

  const save = async () => {
    setBusy(true); setMsg(null);
    const row = { employee_id: Number(form.employee_id), date: form.date, kind: form.kind, days: form.kind === 'full' ? 1 : 0.5 };
    const q = form.id ? sb.from('leaves').update(row).eq('id', form.id) : sb.from('leaves').insert(row);
    const { error } = await q;
    setBusy(false);
    if (error) {
      setMsg({ err: true, text: error.code === '23505' ? 'วันนี้บันทึกการลาของคนนี้ไว้แล้ว' : error.message });
      return;
    }
    setMsg({ text: form.id ? 'แก้ไขแล้ว' : 'บันทึกการลาแล้ว' });
    setForm((f) => ({ ...f, id: null }));
    const m = form.date.slice(0, 7);
    if (m !== month) setMonth(m);
    setTick((t) => t + 1);
  };

  const remove = async (l) => {
    if (!DEMO && !window.confirm(`ลบการลาของ ${empById[l.employee_id]?.nickname} วันที่ ${dateLabel(l.date)}?`)) return;
    await sb.from('leaves').delete().eq('id', l.id);
    setTick((t) => t + 1);
  };

  const full = leaves.filter((l) => l.kind === 'full').length;
  const half = leaves.filter((l) => l.kind === 'half').length;
  const total = leaves.reduce((s, l) => s + Number(l.days), 0);

  return (
    <>
      <Banner kicker={`บันทึกวันลาเต็มวัน / ครึ่งวัน · ${monthLabel(month)}`} title="วันทำงาน / ลา"
        stats={[['ลาเดือนนี้ (วัน)', total], ['ลาเต็มวัน', full], ['ลาครึ่งวัน', half]]} />
      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16, borderTop: '5px solid #10B981' }}>
        <h2 style={{ margin: 0, fontSize: 18, color: '#047857' }}>{form.id ? 'แก้ไขการลา' : 'บันทึกการลา'}</h2>
        <div className="filters" style={{ padding: 0 }}>
          <Select label="ชื่อ" value={form.employee_id} onChange={(v) => setForm({ ...form, employee_id: v })}
            options={staff.map((e) => [String(e.id), `${e.nickname} · ${e.full_name.replace('นาย ', '')}`])} />
          <label className="field">วันที่
            <input type="date" className="sel" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          </label>
          <Select label="ประเภทการลา" value={form.kind} onChange={(v) => setForm({ ...form, kind: v })}
            options={[['full', 'เต็มวัน'], ['half', 'ครึ่งวัน']]} />
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" style={{ flex: 1 }} disabled={busy || !form.employee_id || !form.date} onClick={save}>
              {form.id ? 'บันทึกการแก้ไข' : '+ บันทึกการลา'}
            </button>
            {form.id && <button type="button" className="btn ghost" onClick={() => setForm({ ...form, id: null })}>ยกเลิก</button>}
          </div>
        </div>
        {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
      </section>
      <section className="card filters" style={{ gridTemplateColumns: 'minmax(200px, 320px)' }}>
        <MonthSelect months={[...new Set([today().slice(0, 7), ...months])].sort().reverse()} value={month} onChange={setMonth} />
      </section>
      <Table head={['วันที่', 'ชื่อ', 'ประเภท', 'จำนวนวัน', 'จัดการ']} empty="ยังไม่มีการลาในเดือนนี้">
        {leaves.map((l) => (
          <tr key={l.id}>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(l.date)}</td>
            <td>{empById[l.employee_id]?.nickname || '—'}</td>
            <td><span className="pill" style={l.kind === 'full' ? { background: '#D1FAE5', color: '#047857' } : { background: '#FEF3C7', color: '#B45309' }}>
              {l.kind === 'full' ? 'เต็มวัน' : 'ครึ่งวัน'}</span></td>
            <td>{l.days}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="link" onClick={() => { setForm({ id: l.id, employee_id: String(l.employee_id), date: l.date, kind: l.kind }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>แก้ไข</button>
              <button type="button" className="link red" onClick={() => remove(l)}>ลบ</button>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
