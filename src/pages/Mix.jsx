import { useEffect, useMemo, useState } from 'react';
import { Banner } from '../ui.jsx';
import { fetchMixes, saveMix, deleteMix } from '../lib/supabase.js';

// กลุ่มวัตถุดิบและจำนวนช่อง ตามหน้าจอโปรแกรมสูตรผสมเดิม
const GROUPS = [['หิน/ทราย', 6], ['ซีเมนต์', 4], ['น้ำ', 2], ['สารเติม', 4]];
// เริ่มที่ 1 ช่องต่อกลุ่ม · ผู้ใช้กด "+ เพิ่ม" เมื่อมีวัตถุดิบมากกว่า 1
const emptyMat = (g) => ({ group: g, name: '', sub: '', kg: '' });
const blankMaterials = () => GROUPS.map(([g]) => emptyMat(g));
const isEmptyMat = (m) => !m.name && !m.sub && (m.kg === '' || m.kg == null);
// ตัดช่องว่างทิ้ง แต่ให้เหลืออย่างน้อย 1 ช่องต่อกลุ่ม
const normalize = (list) => GROUPS.flatMap(([g]) => {
  const rows = (list || []).map((m) => (m.group === 'หิน' ? { ...m, group: 'หิน/ทราย' } : m)).filter((m) => m.group === g && !isEmptyMat(m)).map((m) => ({ ...m, kg: m.kg ?? '' }));
  return rows.length ? rows : [emptyMat(g)];
});
const blank = () => ({
  id: null, name: '', description: '', product_code: '', slump: '', age_days: 28, cube_ksc: '', cylinder_ksc: '',
  materials: blankMaterials(),
  mixer: { capacity_pct: 100, batch_capacity: '', mix_sec: '', open_narrow_sec: '', wait_narrow_sec: '', wait_full_sec: '' }
});
const sumOf = (list) => list.reduce((a, m) => a + Number(m.kg || 0), 0);
const fmt = (n) => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

function Text({ label, value, onChange, placeholder, suffix }) {
  return (
    <label className="field">{label}
      <div style={{ position: 'relative' }}>
        <input className={'sel' + (suffix ? ' has-suffix' : '')} value={value ?? ''} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        {suffix && <span style={{ position: 'absolute', right: 14, top: 13, color: '#7A82A8', fontWeight: 400 }}>{suffix}</span>}
      </div>
    </label>
  );
}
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

export default function Mix() {
  const canEdit = true; // หน้านี้เปิดให้มาสเตอร์เท่านั้น
  const [list, setList] = useState([]);
  const [f, setF] = useState(blank());
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const reload = () => fetchMixes().then(setList).catch((x) => setMsg({ err: true, text: x.message }));
  useEffect(() => { reload(); }, []);

  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const addMat = (g) => setF((p) => {
    const last = p.materials.map((m) => m.group).lastIndexOf(g);
    const next = [...p.materials]; next.splice(last + 1, 0, emptyMat(g));
    return { ...p, materials: next };
  });
  const delMat = (i) => setF((p) => ({ ...p, materials: p.materials.filter((_, j) => j !== i) }));
  const setMat = (i, k) => (v) => setF((p) => ({ ...p, materials: p.materials.map((m, j) => (j === i ? { ...m, [k]: v } : m)) }));

  // คำนวณ: รวม = ผลรวมทุกวัตถุดิบ · W/C = น้ำ ÷ ซีเมนต์
  const total = useMemo(() => sumOf(f.materials), [f.materials]);
  const water = sumOf(f.materials.filter((m) => m.group === 'น้ำ'));
  const cement = sumOf(f.materials.filter((m) => m.group === 'ซีเมนต์'));
  const wc = water && cement ? (water / cement).toFixed(2) : '—';

  const pick = (m) => { setF({ ...m, mixer: { ...blank().mixer, ...m.mixer }, materials: normalize(m.materials) }); setMsg(null); };
  const save = async () => {
    if (!f.name.trim()) { setMsg({ err: true, text: 'กรุณาใส่ชื่อสูตรผสม' }); return; }
    setBusy(true); setMsg(null);
    try {
      const saved = await saveMix({ ...f, materials: f.materials.filter((m) => !isEmptyMat(m)).map((m) => ({ ...m, kg: m.kg === '' ? null : Number(m.kg) })) });
      setF((p) => ({ ...p, id: saved.id ?? p.id }));
      setMsg({ text: 'บันทึกแล้ว' });
      reload();
    } catch (x) { setMsg({ err: true, text: x.message }); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!f.id || !window.confirm(`ลบสูตร "${f.name}" ?`)) return;
    setBusy(true);
    try { await deleteMix(f.id); setF(blank()); setMsg({ text: 'ลบแล้ว' }); reload(); }
    catch (x) { setMsg({ err: true, text: x.message }); }
    finally { setBusy(false); }
  };

  return (
    <>
      <Banner kicker="สูตรผสม" title="สูตรผสมคอนกรีต" stats={[['สูตรที่บันทึก', list.length], ['รวม (กก./ม³)', fmt(total)], ['W/C', wc]]} />
      <div className="mix-grid">
        <aside className="card mix-list">
          <button type="button" className="btn" onClick={() => { setF(blank()); setMsg(null); }} disabled={!canEdit}>+ สูตรใหม่</button>
          {list.map((m) => (
            <button type="button" key={m.id} className={'mix-item' + (f.id === m.id ? ' on' : '')} onClick={() => pick(m)}>
              <b>{m.name}</b><small>{m.product_code || '—'} · {m.cube_ksc ? `${m.cube_ksc} Ksc` : '—'}</small>
            </button>
          ))}
          {!list.length && <small className="mix-empty">ยังไม่มีสูตรที่บันทึก</small>}
        </aside>

        <div className="card mix-form">
          <fieldset disabled={!canEdit || busy} style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
            <div className="mix-sec">
              <Text label="สูตรผสม" value={f.name} onChange={set('name')} placeholder="เช่น 280 ทั่วไป" />
              <Text label="รายละเอียด" value={f.description} onChange={set('description')} placeholder="เช่น คอนกรีตผสมเสร็จ St.280 ทั่วไป" />
              <Text label="รหัสสินค้า" value={f.product_code} onChange={set('product_code')} />
              <Text label="สลัมป์" value={f.slump} onChange={set('slump')} placeholder="เช่น 7.5 +/- 2.5" suffix="ซม." />
            </div>
            <div className="mix-sec">
              <label className="field">รวม (กก./ม³)
                <input className="sel" value={fmt(total)} readOnly />
              </label>
              <Num label="อายุที่" value={f.age_days} onChange={set('age_days')} suffix="วัน" />
              <Num label="ลูกบาศก์" value={f.cube_ksc} onChange={set('cube_ksc')} suffix="Ksc" />
              <Text label="ทรงกระบอก" value={f.cylinder_ksc} onChange={set('cylinder_ksc')} suffix="Ksc" />
            </div>

            <h3 className="mix-h">วัตถุดิบ (กก.)</h3>
            <div className="mix-mat">
              {GROUPS.map(([g]) => (
                <div className="mix-group" key={g}>
                  <div className="mix-ghead"><b>{g}</b><span>{fmt(sumOf(f.materials.filter((m) => m.group === g)))} กก.</span></div>
                  {f.materials.map((m, i) => m.group !== g ? null : (
                    <div className="mix-row" key={i}>
                      <input className="sel" placeholder={`${g} ${i - f.materials.findIndex((x) => x.group === g) + 1}`} value={m.name} onChange={(e) => setMat(i, 'name')(e.target.value)} />
                      <input className="sel" placeholder="รายละเอียด" value={m.sub} onChange={(e) => setMat(i, 'sub')(e.target.value)} />
                      <input className="sel" type="number" inputMode="decimal" placeholder="กก." value={m.kg} onChange={(e) => setMat(i, 'kg')(e.target.value)} />
                      {f.materials.filter((x) => x.group === g).length > 1
                        ? <button type="button" className="mix-del" onClick={() => delMat(i)} aria-label={`ลบช่อง${g}`}>✕</button>
                        : <span />}
                    </div>
                  ))}
                  <button type="button" className="mix-add" onClick={() => addMat(g)}>+ เพิ่ม{g}</button>
                </div>
              ))}
            </div>

          </fieldset>

          {msg && <div className={'msg' + (msg.err ? ' err' : '')} role="status">{msg.text}</div>}
          {canEdit && (
            <div className="mix-actions">
              <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกสูตร'}</button>
              {f.id && <button type="button" className="btn ghost" onClick={remove} disabled={busy}>ลบสูตร</button>}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
