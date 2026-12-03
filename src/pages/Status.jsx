import { monthLabel, timeLabel } from '../lib/supabase.js';

export const STATE = {
  ok: { color: '#10B981', bg: '#D1FAE5', text: '#065F46', label: 'ปกติ' },
  slow: { color: '#F59E0B', bg: '#FEF3C7', text: '#92400E', label: 'ต้องตรวจสอบ' },
  down: { color: '#EF4444', bg: '#FEE2E2', text: '#991B1B', label: 'ใช้งานไม่ได้' }
};
export const OVERALL = {
  ok: ['ระบบออนไลน์ทั้งหมด', 'ทุกส่วนทำงานปกติ'],
  slow: ['มีบางส่วนต้องตรวจสอบ', 'ระบบยังใช้งานได้ แต่ข้อมูลอาจไม่อัปเดตหรือโหลดช้า'],
  down: ['ระบบมีปัญหา', 'บางส่วนใช้งานไม่ได้ ดูรายละเอียดด้านล่าง']
};
const KIND = { trips: 'ไฟล์น้ำมัน (เที่ยววิ่ง)', sales: 'ไฟล์ตารางงาน (ยอดขาย)' };

function Chip({ state }) {
  const s = STATE[state] || STATE.down;
  return (
    <span className="pill" style={{ background: s.bg, color: s.text, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <i className="dot" style={{ background: s.color, margin: 0 }} />{s.label}
    </span>
  );
}

function Item({ title, desc, state, rows, message }) {
  return (
    <section className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10, borderTop: `5px solid ${(STATE[state] || STATE.down).color}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <b style={{ fontSize: 16 }}>{title}</b><Chip state={state} />
      </div>
      <small style={{ color: '#71717A' }}>{desc}</small>
      {message && <div className="msg" style={{ background: STATE[state]?.bg, color: STATE[state]?.text, padding: '8px 12px', fontSize: 13 }}>{message}</div>}
      {rows.map(([k, v]) => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 14, borderTop: '1px dashed #E7E5E4', paddingTop: 8 }}>
          <span style={{ color: '#71717A' }}>{k}</span><b style={{ fontWeight: 600, textAlign: 'right' }}>{v}</b>
        </div>
      ))}
    </section>
  );
}

export default function Status({ status, history, recheck, checking }) {
  if (!status) return <section className="card" style={{ padding: 20 }}><b>สถานะระบบ</b> · กำลังเช็ก…</section>;
  const o = STATE[status.overall] || STATE.down;
  const [head, detail] = OVERALL[status.overall] || OVERALL.down;
  const max = Math.max(500, ...history.map((h) => h.ms));

  return (
    <>
      <h2 style={{ margin: '8px 4px 0', fontSize: 20, color: '#27272A' }}>📡 สถานะระบบ <small style={{ fontSize: 13, fontWeight: 400, color: '#71717A' }}>· เห็นเฉพาะมาสเตอร์ · ตรวจอัตโนมัติทุก 1 นาที · เช็กล่าสุด {timeLabel(status.checked_at)} · {status.roundtrip ?? '—'} ms</small></h2>

      <section style={{ background: o.bg, border: `2px solid ${o.color}`, borderRadius: 18, padding: '18px 22px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
        <i className={'dot' + (status.overall === 'ok' ? ' live' : '')} style={{ width: 14, height: 14, background: o.color, margin: 0 }} />
        <div style={{ flex: '1 1 240px' }}>
          <b style={{ fontSize: 18, color: o.text }}>{head}</b>
          <div style={{ fontSize: 14, color: o.text }}>{detail}</div>
        </div>
        <button type="button" className="btn" disabled={checking} onClick={recheck}>{checking ? 'กำลังเช็ก…' : 'เช็กตอนนี้'}</button>
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16 }}>
        <Item title="เว็บไซต์" desc="หน้าเว็บและเซิร์ฟเวอร์ (Vercel)" state={status.web?.state} message={status.web?.message}
          rows={[['ตอบกลับ', status.offline ? 'ติดต่อไม่ได้' : `${status.roundtrip} ms`]]} />
        <Item title="ฐานข้อมูล" desc="พนักงาน วันลา เที่ยววิ่ง ยอดขาย (Supabase)" state={status.database?.state} message={status.database?.message}
          rows={[['ตอบกลับ', status.database?.ms != null && status.database.state !== 'down' ? `${status.database.ms} ms` : 'ติดต่อไม่ได้']]} />
        {status.sources?.map((s) => (
          <Item key={s.id} title={KIND[s.kind] || 'ไฟล์ข้อมูล'} desc={`Google Sheet เดือน ${monthLabel(s.month)}`} state={s.state} message={s.message}
            rows={[['ดึงล่าสุด', timeLabel(s.last_synced)], ['รายการ', `${s.count} รายการ`]]} />
        ))}
        <Item title="เวอร์ชันเว็บ" desc="ชุดโค้ดที่ขึ้นใช้งานอยู่" state={status.offline ? 'down' : 'ok'}
          rows={[['รหัส', status.version?.commit || '—'], ['แก้ไขล่าสุด', status.version?.message || '—']]} />
      </div>

      <section className="card" style={{ padding: 20 }}>
        <b style={{ fontSize: 16 }}>ความเร็วตอบกลับ (ตั้งแต่เปิดหน้าเว็บ)</b>
        <div aria-hidden="true" style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 70, marginTop: 12 }}>
          {history.map((h, i) => (
            <div key={i} title={`${h.ms} ms`} style={{ flex: 1, maxWidth: 24, minHeight: 4, borderRadius: '3px 3px 0 0', height: `${Math.max(6, (h.ms / max) * 100)}%`, background: STATE[h.state]?.color || '#EF4444' }} />
          ))}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 12, fontSize: 13, color: '#52525B' }}>
          {Object.values(STATE).map((s) => <span key={s.label}><i className="dot" style={{ background: s.color }} />{s.label}</span>)}
        </div>
      </section>
    </>
  );
}
