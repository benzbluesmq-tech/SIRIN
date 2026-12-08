import { useEffect, useState } from 'react';
import { sb, DEMO, fetchEmployees, saveEmployee } from '../lib/supabase.js';
import { logActivity } from '../lib/activity.js';
import { Banner, Select, Table } from '../ui.jsx';
import { divisionOfDept, DIV_LABEL } from '../lib/division.js';

const DEPTS = ['พนักงานขับรถ', 'พนักงานขาย', 'พนักงานโหลด', 'พนักงานโกย'];
const EMPTY = {
  id: null, full_name: '', nickname: '', aliases: '', department: DEPTS[0], truck_plate: '',
  trip_rate: 90, mix: false, mix_rate: 40, mix_max_queue: 2, daily_wage: 400, social_security: 600, active: true,
  monthly_wage: '', commission_threshold: 800, commission_rate: 10, plant: 1
};
const EMPTY_TRUCK = { plate: '', kind: '10 ล้อ', number: '' };

function Num({ label, value, onChange, suffix }) {
  return (
    <label className="field">{label}
      <div style={{ position: 'relative' }}>
        <input type="number" inputMode="decimal" className={'sel' + (suffix ? ' has-suffix' : '')} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
        {suffix && <span style={{ position: 'absolute', right: 14, top: 13, color: '#7A82A8', fontWeight: 400 }}>{suffix}</span>}
      </div>
    </label>
  );
}

function Text({ label, value, onChange, placeholder }) {
  return (
    <label className="field">{label}
      <input className="sel" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export default function Employees({ reload, can, division }) {
  const money = can ? can('emp_wage') : true;
  const [emps, setEmps] = useState([]);
  const [trucks, setTrucks] = useState([]);
  // รายการแผนก = แผนกมาตรฐาน + แผนกที่เคยพิมพ์ไว้กับพนักงานคนใดก็ได้ (อัตโนมัติ ไม่ต้องตั้งค่าเพิ่ม)
  const deptNames = [...new Set([...DEPTS, ...emps.map((e) => e.department).filter(Boolean)])];
  const deptOpts = division ? deptNames.filter((d) => divisionOfDept(d) === division) : deptNames;
  const blank = { ...EMPTY, department: deptOpts[0] || EMPTY.department };
  const [form, setForm] = useState(blank);
  const [truck, setTruck] = useState(EMPTY_TRUCK);
  const [msg, setMsg] = useState(null);
  const [tmsg, setTmsg] = useState(null);
  const [showOff, setShowOff] = useState('on');
  const [tick, setTick] = useState(0);

  useEffect(() => {
    fetchEmployees().then(setEmps).catch(() => setEmps([]));
    sb.from('trucks').select('*').order('number').then(({ data }) => setTrucks(data || []));
  }, [tick]);

  const refresh = () => { setTick((t) => t + 1); reload(); };
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setMsg(null);
    if (!form.full_name.trim() || !form.nickname.trim()) {
      setMsg({ err: true, text: 'กรอกชื่อ-นามสกุล และชื่อเล่นให้ครบ' });
      return;
    }
    const n = (v) => (v === '' || v == null ? null : Number(v));
    const drv = form.department === 'พนักงานขับรถ';
    const row = {
      full_name: form.full_name.trim(),
      nickname: form.nickname.trim().replace(/\s/g, ''),
      aliases: form.aliases.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean),
      department: form.department.trim(),
      truck_plate: drv ? form.truck_plate || null : null,
      plant: form.department === 'พนักงานโหลด' || form.department === 'พนักงานโกย' ? Number(form.plant || 1) : null,
      trip_rate: drv || form.department === 'พนักงานโหลด' ? n(form.trip_rate) ?? 0 : 0,
      mix_rate: drv && form.mix ? n(form.mix_rate) : null,
      mix_max_queue: drv && form.mix ? n(form.mix_max_queue) : null,
      daily_wage: n(form.daily_wage),
      social_security: n(form.social_security) ?? 0,
      monthly_wage: drv ? null : n(form.monthly_wage),
      commission_threshold: n(form.commission_threshold) ?? 800,
      commission_rate: n(form.commission_rate) ?? 10,
      active: form.active
    };
    if (!form.id) row.seq = Math.max(0, ...emps.map((e) => e.seq || 0)) + 1;
    const res = await saveEmployee(form.id, row, money);
    if (res.error) {
      setMsg({ err: true, text: res.error.code === '23505' ? `ชื่อเล่น "${row.nickname}" มีอยู่แล้ว` : res.error.message });
      return;
    }
    logActivity(form.id ? 'emp_edit' : 'emp_add', `${row.nickname} · ${row.department}`);
    setMsg({ text: form.id ? `แก้ไขข้อมูล ${row.nickname} แล้ว` : `เพิ่ม ${row.nickname} แล้ว` });
    setForm(blank);
    refresh();
  };

  const edit = (e) => {
    setForm({
      ...EMPTY, ...e,
      aliases: (e.aliases || []).join(', '),
      truck_plate: e.truck_plate || '',
      mix: e.mix_rate != null,
      mix_rate: e.mix_rate ?? 40,
      mix_max_queue: e.mix_max_queue ?? 2,
      monthly_wage: e.monthly_wage ?? '',
      commission_threshold: e.commission_threshold ?? 800,
      commission_rate: e.commission_rate ?? 10,
      plant: e.plant ?? 1
    });
    setMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggle = async (e) => {
    await sb.from('employees').update({ active: !e.active }).eq('id', e.id);
    logActivity('emp_toggle', `${e.nickname} · ${e.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}`);
    refresh();
  };

  const saveTruck = async () => {
    setTmsg(null);
    const plate = truck.plate.trim();
    if (!/^\d{2}-\d{4}$/.test(plate)) {
      setTmsg({ err: true, text: 'ทะเบียนต้องเป็นรูปแบบ 83-1234' });
      return;
    }
    const { error } = await sb.from('trucks').insert({ plate, kind: truck.kind, number: truck.number === '' ? null : Number(truck.number) });
    if (error) {
      setTmsg({ err: true, text: error.code === '23505' ? 'ทะเบียนนี้มีอยู่แล้ว' : error.message });
      return;
    }
    setTmsg({ text: `เพิ่มรถ ${plate} แล้ว` });
    setTruck(EMPTY_TRUCK);
    refresh();
  };

  const removeTruck = async (t) => {
    if (!DEMO && !window.confirm(`ลบรถ ${t.plate}? (ข้อมูลเที่ยววิ่งเดิมไม่หาย)`)) return;
    await sb.from('trucks').delete().eq('plate', t.plate);
    refresh();
  };

  const isSales = form.department === 'พนักงานขาย';
  const isDriver = form.department === 'พนักงานขับรถ';
  const isLoader = form.department === 'พนักงานโหลด';
  const isPlantStaff = isLoader || form.department === 'พนักงานโกย';
  const pool = division ? emps.filter((e) => divisionOfDept(e.department) === division) : emps;
  const list = pool.filter((e) => (showOff === 'all' ? true : showOff === 'on' ? e.active : !e.active));

  return (
    <>
      <Banner kicker={division ? `พนักงาน · ${DIV_LABEL[division]}` : "เพิ่ม แก้ไข และปิดใช้งานพนักงาน / รถ"} title={division ? DIV_LABEL[division] : "พนักงาน"}
        stats={[['พนักงานทั้งหมด', pool.filter((e) => e.active).length], ['คนขับ', pool.filter((e) => e.active && e.department === 'พนักงานขับรถ').length], ['พนักงานขาย', pool.filter((e) => e.active && e.department === 'พนักงานขาย').length]]} />

      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16, borderTop: '5px solid #5B6BE8' }}>
        <h2 style={{ margin: 0, fontSize: 18, color: '#262C5E' }}>{form.id ? `แก้ไขข้อมูล ${form.nickname}` : 'เพิ่มพนักงานใหม่'}</h2>
        <div className="filters" style={{ padding: 0 }}>
          <label className="field">1. เลือกหรือพิมพ์แผนก
            <input className="sel" list="dept-options" value={form.department} placeholder="เลือกจากรายการ หรือพิมพ์แผนกใหม่" onChange={(e) => { const d = e.target.value; setForm((f) => ({
              ...f, department: d,
              // ค่าเริ่มต้นตามแผนก (เฉพาะตอนเพิ่มใหม่)
              trip_rate: f.id ? f.trip_rate : d === 'พนักงานโหลด' ? 10 : d === 'พนักงานขับรถ' ? 90 : f.trip_rate
            })); }} />
            <datalist id="dept-options">{deptOpts.map((d) => <option key={d} value={d} />)}</datalist>
          </label>
        </div>
        <div className="filters" style={{ padding: 0 }}>
          <Text label="ชื่อ-นามสกุล" value={form.full_name} onChange={set('full_name')} placeholder="นาย สมชาย ใจดี" />
          <Text label={isSales ? "ชื่อเล่น (ตรงกับช่องพนักงานขายใน Sheet)" : isDriver ? "ชื่อเล่น (ตรงกับช่องคนขับใน Sheet)" : "ชื่อเล่น"} value={form.nickname} onChange={set('nickname')} placeholder="ชาย" />
          {!(division === 'shop' && !isSales) && <Text label="ชื่อที่สะกดต่างใน Sheet (ไม่บังคับ)" value={form.aliases} onChange={set('aliases')} placeholder="สมชาย, ชาญ" />}
          {isDriver && <Select label="ทะเบียนรถประจำ" value={form.truck_plate} onChange={set('truck_plate')}
            options={[['', '— ไม่มี —'], ...trucks.map((t) => [t.plate, `${t.plate} · เบอร์ ${t.number ?? '-'} · ${t.kind ?? ''}`])]} />}
          {isPlantStaff && <Select label="แพล้น" value={String(form.plant || 1)} onChange={(v) => set('plant')(Number(v))}
            options={[['1', 'แพล้น 1'], ['2', 'แพล้น 2']]} />}
          <Select label="สถานะ" value={form.active ? '1' : '0'} onChange={(v) => set('active')(v === '1')}
            options={[['1', 'ทำงานอยู่'], ['0', 'ปิดใช้งาน (ลาออก)']]} />
        </div>
        {!money ? (
          <div className="msg" style={{ background: '#EEF0FB', color: '#5A6290' }}>🔒 ค่าแรง / ค่าเที่ยว / เงินเดือน ดูและแก้ได้เฉพาะผู้มีสิทธิ์ข้อมูลค่าจ้าง</div>
        ) : isSales ? (
          <div className="filters" style={{ padding: 0 }}>
            <Num label="เงินเดือน (เว้นว่าง = คิดรายวัน)" value={form.monthly_wage} onChange={set('monthly_wage')} suffix="฿/เดือน" />
            {(form.monthly_wage === '' || form.monthly_wage == null) && <Num label="ค่าแรงรายวัน" value={form.daily_wage} onChange={set('daily_wage')} suffix="฿/วัน" />}
            <Num label="ประกันสังคม" value={form.social_security} onChange={set('social_security')} suffix="฿/เดือน" />
            <Num label="ค่าคอม: เริ่มนับเมื่อเกิน" value={form.commission_threshold} onChange={set('commission_threshold')} suffix="คิว" />
            <Num label="ค่าคอม: จ่าย" value={form.commission_rate} onChange={set('commission_rate')} suffix="฿/คิว" />
          </div>
        ) : (
          <div className="filters" style={{ padding: 0 }}>
            {isDriver && <Num label="ค่าเที่ยว" value={form.trip_rate} onChange={set('trip_rate')} suffix="฿/เที่ยว" />}
            {isLoader && <Num label="ค่าโหลด" value={form.trip_rate} onChange={set('trip_rate')} suffix="฿/คัน" />}
            {!isDriver && <Num label="เงินเดือน (เว้นว่าง = คิดรายวัน)" value={form.monthly_wage} onChange={set('monthly_wage')} suffix="฿/เดือน" />}
            {(isDriver || form.monthly_wage === '' || form.monthly_wage == null) && <Num label="ค่าแรงรายวัน" value={form.daily_wage} onChange={set('daily_wage')} suffix="฿/วัน" />}
            <Num label="ประกันสังคม" value={form.social_security} onChange={set('social_security')} suffix="฿/เดือน" />
            {isDriver && <Select label="แบบการคิดค่าเที่ยว (ค่าเริ่มต้น)" value={form.mix ? '1' : '0'} onChange={(v) => set('mix')(v === '1')}
              options={[['0', 'ค่าเที่ยวปกติ'], ['1', 'ค่าเที่ยวขั้นต่ำ (ตามคิว)']]} />}
            {isDriver && form.mix && <Num label="ขั้นต่ำ: คิวไม่เกิน" value={form.mix_max_queue} onChange={set('mix_max_queue')} suffix="คิว" />}
            {isDriver && form.mix && <Num label="ขั้นต่ำ: จ่าย" value={form.mix_rate} onChange={set('mix_rate')} suffix="฿/เที่ยว" />}
          </div>
        )}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button type="button" className="btn" onClick={save}>{form.id ? 'บันทึกการแก้ไข' : '+ เพิ่มพนักงาน'}</button>
          {form.id && <button type="button" className="btn ghost" onClick={() => { setForm(blank); setMsg(null); }}>ยกเลิก</button>}
        </div>
        {msg && <div className={'msg ' + (msg.err ? 'err' : 'ok')}>{msg.text}</div>}
      </section>

      <section className="card filters" style={{ gridTemplateColumns: 'minmax(200px, 320px)' }}>
        <Select label="แสดง" value={showOff} onChange={setShowOff}
          options={[['on', 'ทำงานอยู่'], ['off', 'ปิดใช้งาน'], ['all', 'ทั้งหมด']]} />
      </section>

      <Table head={money ? ['ชื่อเล่น', 'ชื่อ-นามสกุล', 'แผนก', 'รถ / แพล้น', 'ค่าเที่ยว / ค่าโหลด / ค่าคอม', 'ค่าแรง', 'จัดการ'] : ['ชื่อเล่น', 'ชื่อ-นามสกุล', 'แผนก', 'รถ / แพล้น', 'จัดการ']} empty="ไม่มีพนักงาน"
        foot={[`รวม ${list.length} คน`, '', `${new Set(list.map((e) => e.department)).size} แผนก`, '', ...(money ? ['', ''] : []), '']}>
        {list.map((e) => (
          <tr key={e.id} style={e.active ? null : { opacity: 0.55 }}>
            <td style={{ fontWeight: 600 }}>{e.nickname}</td>
            <td style={{ minWidth: 180 }}>{e.full_name}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{e.department}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{e.department === 'พนักงานขับรถ' ? e.truck_plate || '—' : e.plant ? `แพล้น ${e.plant}` : '—'}</td>
            {money && <td style={{ whiteSpace: 'nowrap' }}>
              {e.department === 'พนักงานขาย'
                ? `คอม · เกิน ${e.commission_threshold ?? 800} คิว ${e.commission_rate ?? 10} ฿/คิว`
                : e.department === 'พนักงานโหลด' ? `ค่าโหลด ${e.trip_rate ?? 0} ฿/คัน`
                : e.department === 'พนักงานโกย' ? '—'
                : e.mix_rate != null ? `ขั้นต่ำ · ≤${e.mix_max_queue} คิว ${e.mix_rate} / ${e.trip_rate}` : `ปกติ · ${e.trip_rate}`}
            </td>}
            {money && <td style={{ whiteSpace: 'nowrap' }}>{e.monthly_wage != null ? `${e.monthly_wage}/เดือน` : e.daily_wage != null ? `${e.daily_wage}/วัน` : '—'}</td>}
            <td style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="link" onClick={() => edit(e)}>แก้ไข</button>
              <button type="button" className={'link' + (e.active ? ' red' : '')} onClick={() => toggle(e)}>
                {e.active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}</button>
            </td>
          </tr>
        ))}
      </Table>

      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <h2 style={{ margin: 0, fontSize: 18, color: '#262C5E' }}>รถ</h2>
        <div className="filters" style={{ padding: 0 }}>
          <Text label="ทะเบียน" value={truck.plate} onChange={(v) => setTruck({ ...truck, plate: v })} placeholder="83-1234" />
          <Select label="ประเภท" value={truck.kind} onChange={(v) => setTruck({ ...truck, kind: v })} options={[['10 ล้อ', '10 ล้อ'], ['6 ล้อ', '6 ล้อ']]} />
          <Num label="เบอร์รถ" value={truck.number} onChange={(v) => setTruck({ ...truck, number: v })} />
          <button type="button" className="btn" onClick={saveTruck}>+ เพิ่มรถ</button>
        </div>
        {tmsg && <div className={'msg ' + (tmsg.err ? 'err' : 'ok')}>{tmsg.text}</div>}
      </section>
      <Table head={['เบอร์', 'ทะเบียน', 'ประเภท', 'คนขับประจำ', 'จัดการ']} empty="ยังไม่มีรถ"
        foot={[`รวม ${trucks.length} คัน`, '', '', '', '']}>
        {trucks.map((t) => (
          <tr key={t.plate}>
            <td>{t.number ?? '—'}</td>
            <td style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>{t.plate}</td>
            <td>{t.kind}</td>
            <td>{pool.filter((e) => e.active && e.truck_plate === t.plate).map((e) => e.nickname).join(', ') || '—'}</td>
            <td><button type="button" className="link red" onClick={() => removeTruck(t)}>ลบ</button></td>
          </tr>
        ))}
      </Table>
    </>
  );
}
