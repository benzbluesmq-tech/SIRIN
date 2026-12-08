import { useEffect, useState } from 'react';
import { sb, fetchLeavesRange, dateLabel, monthRange, DEMO } from '../lib/supabase.js';
import { logActivity } from '../lib/activity.js';
import { Banner, Select, Table, DateRange } from '../ui.jsx';
import { buildLeavePdf, downloadPdf } from '../lib/leavePdf.js';
import { divisionOfDept } from '../lib/division.js';

const DEPTS = ['พนักงานขับรถ', 'พนักงานขาย', 'พนักงานโหลด', 'พนักงานโกย'];

const today = () => new Date().toLocaleDateString('sv-SE');
// รายการวันที่ตั้งแต่ from ถึง to (รวมหัวท้าย)
const dayList = (from, to) => {
  const out = []; if (!from || !to || to < from) return out;
  const d = new Date(from + 'T00:00:00Z'); const end = new Date(to + 'T00:00:00Z');
  while (d <= end && out.length < 400) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
};
const REASONS = ['ลากิจ', 'ลาป่วย', 'ปิดแพล้น', 'อื่นๆ'];
const REASON_STYLE = {
  'ลากิจ': { background: '#EEF0FB', color: '#262C5E' },
  'ลาป่วย': { background: '#FEE2E2', color: '#B91C1C' },
  'ปิดแพล้น': { background: '#EEF0FB', color: '#454C7C' },
  'อื่นๆ': { background: '#EEF0FB', color: '#5A6290' }
};
// note เก็บเป็น "ลากิจ" หรือ "อื่นๆ: รายละเอียด"
// เบอร์ติดต่อ (ลากิจ) ต่อท้ายเป็น " [โทร:0812345678]"
const splitNote = (note) => {
  let n = String(note || '');
  const m = n.match(/\s*\[โทร:([^\]]*)\]\s*$/);
  const phone = m ? m[1].trim() : '';
  if (m) n = n.slice(0, m.index);
  const r = REASONS.find((x) => n === x || n.startsWith(x + ':'));
  return r ? { reason: r, detail: n.slice(r.length + 1).trim(), phone } : { reason: n ? 'อื่นๆ' : 'ลากิจ', detail: n, phone };
};

export default function Leave({ employees, version, division, embedded }) {
  const [leaves, setLeaves] = useState([]);
  const [form, setForm] = useState({ id: null, employee_id: '', date: today(), to: today(), kind: 'full', reason: 'ลากิจ', detail: '', phone: '' });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const [pick, setPick] = useState(new Set());
  const [pdfBusy, setPdfBusy] = useState(false);

  const deptOpts = division ? DEPTS.filter((d) => divisionOfDept(d) === division) : DEPTS;
  const pool = division ? employees.filter((e) => divisionOfDept(e.department) === division) : employees;
  const [dept, setDept] = useState(deptOpts[0] || 'พนักงานขับรถ');
  const [listDept, setListDept] = useState('');
  const [listWho, setListWho] = useState('');
  const [range, setRange] = useState(() => {
    const [from, to] = monthRange(today().slice(0, 7));
    return { from, to };
  });
  const staff = pool.filter((e) => e.department === dept);
  const empById = Object.fromEntries(employees.map((e) => [e.id, e]));
  useEffect(() => {
    if (!staff.some((e) => String(e.id) === String(form.employee_id))) {
      setForm((f) => ({ ...f, employee_id: staff[0] ? String(staff[0].id) : '' }));
    }
  }, [dept, employees.length]);
  useEffect(() => {
    if (range.from && range.to && range.from <= range.to) fetchLeavesRange(range.from, range.to).then(setLeaves);
  }, [range.from, range.to, version, tick]);

  const save = async () => {
    setBusy(true); setMsg(null);
    const phone = form.reason === 'ลากิจ' ? String(form.phone || '').replace(/[^0-9-]/g, '') : '';
    const note = (form.detail.trim() ? `${form.reason}: ${form.detail.trim()}` : form.reason) + (phone ? ` [โทร:${phone}]` : '');
    const to = form.id ? form.date : (form.to || form.date);
    const days = dayList(form.date, to);
    if (!days.length) { setBusy(false); setMsg({ err: true, text: 'วันที่ "ถึง" ต้องไม่ก่อนวันที่ "จาก"' }); return; }
    if (days.length > 62) { setBusy(false); setMsg({ err: true, text: 'เลือกช่วงลาได้ไม่เกิน 62 วัน' }); return; }
    const base = { employee_id: Number(form.employee_id), kind: form.kind, days: form.kind === 'full' ? 1 : 0.5, note };
    const rows = days.map((date) => ({ ...base, date }));
    const q = form.id ? sb.from('leaves').update(rows[0]).eq('id', form.id) : sb.from('leaves').insert(rows);
    const { error } = await q;
    setBusy(false);
    if (error) {
      setMsg({ err: true, text: error.code === '23505' ? (rows.length > 1 ? 'มีบางวันในช่วงนี้ที่บันทึกการลาของคนนี้ไว้แล้ว' : 'วันนี้บันทึกการลาของคนนี้ไว้แล้ว') : error.message });
      return;
    }
    const when = rows.length > 1 ? `${dateLabel(form.date)} – ${dateLabel(to)} (${rows.length} วัน)` : dateLabel(form.date);
    logActivity(form.id ? 'leave_edit' : 'leave_add', `${empById[base.employee_id]?.nickname || ''} · ${when} · ${base.kind === 'full' ? 'เต็มวัน' : 'ครึ่งวัน'} · ${note}`);
    setMsg({ text: form.id ? 'แก้ไขแล้ว' : `บันทึกการลาแล้ว ${rows.length} วัน` });
    setForm((f) => ({ ...f, id: null, detail: '', phone: '' }));
    if (form.date < range.from) setRange((r) => ({ ...r, from: form.date }));
    if (to > range.to) setRange((r) => ({ ...r, to }));
    setTick((t) => t + 1);
  };

  const remove = async (l) => {
    if (!DEMO && !window.confirm(`ลบการลาของ ${empById[l.employee_id]?.nickname} วันที่ ${dateLabel(l.date)}?`)) return;
    await sb.from('leaves').delete().eq('id', l.id);
    logActivity('leave_delete', `${empById[l.employee_id]?.nickname || ''} · ${dateLabel(l.date)}`);
    setTick((t) => t + 1);
  };

  const listStaff = pool.filter((e) => !listDept || e.department === listDept);
  const shown = leaves
    .filter((l) => !division || (empById[l.employee_id] && divisionOfDept(empById[l.employee_id].department) === division))
    .filter((l) => !listDept || empById[l.employee_id]?.department === listDept)
    .filter((l) => !listWho || String(l.employee_id) === listWho);
  const full = shown.filter((l) => l.kind === 'full').length;
  const half = shown.filter((l) => l.kind === 'half').length;
  const total = shown.reduce((s, l) => s + Number(l.days), 0);
  const canPdf = (l) => splitNote(l.note).reason !== 'ปิดแพล้น';
  const pdfRows = shown.filter(canPdf);
  const picked = pdfRows.filter((l) => pick.has(l.id));
  const toggle = (id) => setPick((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = pdfRows.length > 0 && picked.length === pdfRows.length;
  const exportPdf = async () => {
    setPdfBusy(true); setMsg(null);
    try {
      // รวมวันลาติดกันของคนเดียวกัน (ประเภท/หมายเหตุเดียวกัน) เป็นใบลาฉบับเดียว
      const items = [];
      for (const l of [...picked].sort((a, b) => a.employee_id - b.employee_id || a.date.localeCompare(b.date))) {
        const last = items[items.length - 1];
        if (last && last.leave.employee_id === l.employee_id && last.leave.kind === l.kind && last.note === l.note && dayList(last.leave.to, l.date).length === 2) {
          last.leave = { ...last.leave, to: l.date, days: Number(last.leave.days) + Number(l.days) };
        } else items.push({ note: l.note, leave: { ...l, to: l.date }, emp: empById[l.employee_id], ...splitNote(l.note) });
      }
      const bytes = await buildLeavePdf(items);
      downloadPdf(bytes, items.length === 1 ? `ใบลา ${items[0].emp?.nickname || ''} ${items[0].leave.date}.pdf` : `ใบลา ${items.length} ฉบับ.pdf`);
      logActivity('leave_pdf', `ส่งออกใบลา ${items.length} ฉบับ`);
    } catch (e) { setMsg({ err: true, text: 'สร้างใบลาไม่สำเร็จ: ' + e.message }); }
    setPdfBusy(false);
  };
  const rangeLabel = `${dateLabel(range.from)} – ${dateLabel(range.to)}`;

  return (
    <>
      {!embedded && <Banner kicker={`บันทึกวันลาเต็มวัน / ครึ่งวัน · ${rangeLabel}`} title="วันทำงาน / ลา"
        stats={[['ลาในช่วงนี้ (วัน)', total], ['ลาเต็มวัน', full], ['ลาครึ่งวัน', half]]} />}
      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16, borderTop: '5px solid #10B981' }}>
        <h2 style={{ margin: 0, fontSize: 18, color: '#047857' }}>{form.id ? 'แก้ไขการลา' : 'บันทึกการลา'}</h2>
        <div className="filters" style={{ padding: 0 }}>
          <Select label="แผนก" value={dept} onChange={setDept} options={deptOpts.map((d) => [d, d])} />
          <Select label="ชื่อ" value={form.employee_id} onChange={(v) => setForm({ ...form, employee_id: v })}
            options={staff.length ? staff.map((e) => [String(e.id), `${e.nickname} · ${e.full_name.replace(/^(นาย|นางสาว|นาง|คุณ)\s*/, '')}`]) : [['', 'ไม่มีพนักงานในแผนกนี้']]} />
          <label className="field">{form.id ? 'วันที่' : 'ลาตั้งแต่วันที่'}
            <input type="date" className="sel" value={form.date} onChange={(e) => { const v = e.target.value; setForm({ ...form, date: v, to: !form.to || form.to < v ? v : form.to }); }} />
          </label>
          {!form.id && (
            <label className="field">ถึงวันที่
              <input type="date" className="sel" value={form.to || form.date} min={form.date} onChange={(e) => setForm({ ...form, to: e.target.value })} />
            </label>
          )}
          <Select label="ประเภทการลา" value={form.kind} onChange={(v) => setForm({ ...form, kind: v })}
            options={[['full', 'เต็มวัน'], ['half', 'ครึ่งวัน']]} />
          <Select label="หมายเหตุ" value={form.reason} onChange={(v) => setForm({ ...form, reason: v })}
            options={REASONS.map((r) => [r, r])} />
          <label className="field">ช่องหมายเหตุ (ไม่บังคับ)
            <input className="sel" value={form.detail} placeholder="เช่น ไปธุระที่อำเภอ / มาโหลดแทนแพล้น 1" onChange={(e) => setForm({ ...form, detail: e.target.value })} />
          </label>
          {form.reason === 'ลากิจ' && (
            <label className="field">เบอร์ติดต่อระหว่างลา (ไม่บังคับ)
              <input className="sel" type="tel" inputMode="tel" maxLength={12} value={form.phone || ''} placeholder="0812345678" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn" style={{ flex: 1 }} disabled={busy || !form.employee_id || !form.date} onClick={save}>
              {form.id ? 'บันทึกการแก้ไข' : '+ บันทึกการลา'}
            </button>
            {form.id && <button type="button" className="btn ghost" onClick={() => setForm({ ...form, id: null })}>ยกเลิก</button>}
          </div>
        </div>
        {empById[form.employee_id]?.monthly_wage != null && (
          <div className="msg" style={{ background: '#EEF0FB', color: '#262C5E' }}>พนักงานเงินเดือน · บันทึกการลาไว้เป็นประวัติ ไม่หักค่าแรง</div>
        )}
        {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
      </section>
      <section className="card filters">
        <DateRange value={range} onChange={setRange} />
        <Select label="แผนก" value={listDept} onChange={(v) => { setListDept(v); setListWho(''); }} options={[['', 'ทุกแผนก'], ...deptOpts.map((d) => [d, d])]} />
        <Select label="พนักงาน" value={listWho} onChange={setListWho}
          options={[['', 'ทุกคน'], ...listStaff.map((e) => [String(e.id), `${e.nickname} · ${e.full_name.replace(/^(นาย|นางสาว|นาง|คุณ)\s*/, '')}`])]} />
      </section>
      <section className="card" style={{ padding: '12px 18px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
        <b style={{ flex: '1 1 auto' }}>ใบลา (PDF)</b>
        <button type="button" className="btn" style={{ minHeight: 42, minWidth: 64, gap: 8 }} disabled={!picked.length || pdfBusy} onClick={exportPdf} aria-label={`ดาวน์โหลดใบลา ${picked.length} ฉบับ`} title="ดาวน์โหลดใบลาที่เลือก">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M4 20h16" /></svg>{pdfBusy ? '…' : <span>{picked.length}</span>}
        </button>
      </section>
      <Table head={[<input key="all" type="checkbox" aria-label="เลือกทั้งหมด" checked={allOn} onChange={() => setPick(allOn ? new Set() : new Set(pdfRows.map((l) => l.id)))} />, 'วันที่', 'ชื่อ', 'ประเภท', 'หมายเหตุ', 'จำนวนวัน', 'จัดการ']} empty="ไม่มีการลาในช่วงวันที่นี้"
        foot={['', `รวม ${shown.length} รายการ`, `${new Set(shown.map((l) => l.employee_id)).size} คน`, '', '', `${shown.reduce((a, l) => a + Number(l.days), 0)} วัน`, '']}>
        {shown.map((l) => (
          <tr key={l.id}>
            <td>{canPdf(l) ? <input type="checkbox" aria-label="เลือกส่งออกใบลา" checked={pick.has(l.id)} onChange={() => toggle(l.id)} /> : <span title="ปิดแพล้น ไม่ต้องทำใบลา" style={{ color: '#B6BCD8' }}>—</span>}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{dateLabel(l.date)}</td>
            <td>{empById[l.employee_id]?.nickname || '—'}</td>
            <td><span className="pill" style={l.kind === 'full' ? { background: '#D1FAE5', color: '#047857' } : { background: '#FEF3C7', color: '#B45309' }}>
              {l.kind === 'full' ? 'เต็มวัน' : 'ครึ่งวัน'}</span></td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <span className="pill" style={REASON_STYLE[splitNote(l.note).reason]}>{splitNote(l.note).reason}</span>
              {splitNote(l.note).detail && <div style={{ fontSize: 12, color: '#7A82A8', marginTop: 4, whiteSpace: 'normal' }}>{splitNote(l.note).detail}</div>}
              {splitNote(l.note).phone && <div style={{ fontSize: 12, color: '#7A82A8', marginTop: 2 }}>📞 {splitNote(l.note).phone}</div>}
            </td>
            <td>{l.days}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="link" onClick={() => { setDept(empById[l.employee_id]?.department || dept); setForm({ id: l.id, employee_id: String(l.employee_id), date: l.date, kind: l.kind, ...splitNote(l.note) }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>แก้ไข</button>
              <button type="button" className="link red" onClick={() => remove(l)}>ลบ</button>
            </td>
          </tr>
        ))}
      </Table>
    </>
  );
}
