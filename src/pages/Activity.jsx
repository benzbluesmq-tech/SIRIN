import { useEffect, useMemo, useState } from 'react';
import { ACTIONS, GROUPS, fetchActivity } from '../lib/activity.js';
import { Banner, Select, Table } from '../ui.jsx';

const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const TH_DAY = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
const TH_MON = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const dayHead = (s) => { const d = new Date(s); return `${TH_DAY[d.getDay()]} ${d.getDate()} ${TH_MON[d.getMonth()]} ${String(d.getFullYear() + 543).slice(2)}`; };
const time = (s) => new Date(s).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

// หน้า "ประวัติการใช้งาน" — มาสเตอร์เท่านั้น
export default function Activity({ me, version }) {
  const today = new Date();
  const [range, setRange] = useState({ from: iso(new Date(today.getTime() - 6 * 864e5)), to: iso(today) });
  const [who, setWho] = useState('');
  const [group, setGroup] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!range.from || !range.to || range.from > range.to) return;
    setLoading(true);
    fetchActivity(range.from, range.to).then(setRows).catch(() => setRows([])).finally(() => setLoading(false));
  }, [range.from, range.to, version]);

  const people = useMemo(() => [...new Set(rows.map((r) => r.login_id))].sort(), [rows]);
  const list = rows.filter((r) => (!who || r.login_id === who) && (!group || ACTIONS[r.action]?.group === group));
  const fails = rows.filter((r) => r.action === 'login_fail').length;

  if (me.role !== 'master') return <div className="msg err">หน้านี้สำหรับมาสเตอร์เท่านั้น</div>;

  // จัดกลุ่มตามวัน
  const days = [];
  for (const r of list) {
    const k = iso(new Date(r.at));
    if (days[days.length - 1]?.k !== k) days.push({ k, items: [] });
    days[days.length - 1].items.push(r);
  }

  return (
    <>
      <Banner kicker="ใครทำอะไร เมื่อไร · เก็บย้อนหลัง 1 ปี" title="ประวัติการใช้งาน"
        stats={[['รายการ', list.length], ['ผู้ใช้', people.filter((p) => p !== '—').length], ['เข้าระบบไม่สำเร็จ', fails]]} />

      <section className="card filters">
        <label className="field">ตั้งแต่วันที่<input className="sel" type="date" value={range.from} max={range.to} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label className="field">ถึงวันที่<input className="sel" type="date" value={range.to} min={range.from} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <Select label="ผู้ใช้" value={who} onChange={setWho} options={[['', 'ทุกคน'], ...people.map((p) => [p, p === '—' ? 'ไม่ทราบ (เข้าไม่สำเร็จ)' : p])]} />
        <Select label="ประเภท" value={group} onChange={setGroup} options={GROUPS} />
      </section>

      {fails >= 2 && !group && (
        <div className="msg warn" role="status">⚠️ มีการเข้าสู่ระบบไม่สำเร็จ {fails} ครั้งในช่วงนี้ ลองกรองประเภท "เข้า/ออกระบบ" เพื่อดูรายละเอียด</div>
      )}

      {!loading && list.length === 0 && <div className="card" style={{ padding: 32, textAlign: 'center', color: '#71717A' }}>ไม่มีรายการในช่วงนี้</div>}

      {days.map((d) => (
        <Table key={d.k} head={[dayHead(d.k), 'ผู้ใช้', 'กิจกรรม', 'รายละเอียด']}
          foot={[`รวม ${d.items.length} รายการ`, `${new Set(d.items.map((r) => r.login_id)).size} ผู้ใช้`, '', '']}>
          {d.items.map((r) => {
            const a = ACTIONS[r.action] || { icon: '•', label: r.action };
            return (
              <tr key={r.id}>
                <td style={{ whiteSpace: 'nowrap', width: 110, color: '#52525B' }}>{time(r.at)} น.</td>
                <td style={{ whiteSpace: 'nowrap', fontWeight: 600, width: 140 }}>{r.login_id === '—' ? <span style={{ color: '#71717A' }}>ไม่ทราบ</span> : r.login_id}</td>
                <td style={{ whiteSpace: 'nowrap', width: 220 }}>
                  <span className="pill" style={a.warn ? { background: '#FEE2E2', color: '#991B1B' } : { background: '#FFEDD5', color: '#9A3412' }}>
                    <span aria-hidden="true">{a.icon}</span> {a.label}
                  </span>
                </td>
                <td style={{ minWidth: 200 }}>{r.detail || '—'}</td>
              </tr>
            );
          })}
        </Table>
      ))}
    </>
  );
}
