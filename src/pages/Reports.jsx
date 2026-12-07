import { useEffect, useMemo, useState } from 'react';
import { authFetch, dateLabel } from '../lib/supabase.js';
import { Banner, Select } from '../ui.jsx';

const shortName = (s) => String(s || '').replace(/<.*>/, '').replace(/"/g, '').trim() || s;

async function getJson(url, opts) {
  const r = await authFetch(url, opts);
  const j = await r.json().catch(() => ({ error: 'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง ลองใหม่อีกครั้ง' }));
  if (!r.ok) throw new Error(j.error || 'ทำรายการไม่สำเร็จ');
  return j;
}

// หน้า "รายงานประจำวัน" — ต้องมีสิทธิ์ reports · แต่ละอีเมลแยกการ์ด · หัวข้อที่แสดงตั้งในเมนู ตั้งค่า > หัวข้อรายงาน
export default function Reports({ me, can, version }) {
  const [date, setDate] = useState(''); // ว่าง = แสดงวันล่าสุดที่ระบบดึงไว้
  const [shownDate, setShownDate] = useState(null);
  const [sender, setSender] = useState('');
  const [text, setText] = useState('');
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => getJson(`/api/gmail${date ? `?date=${date}` : ''}`).then((j) => { setRows(j.rows); setShownDate(j.date); });
  useEffect(() => { setErr(''); setRows(null); load().catch((e) => setErr(e.message)); }, [date, version]);

  const sync = async () => {
    setBusy(true); setErr(''); setNote('');
    try {
      const j = await getJson('/api/gmail', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      setNote(j.pending ? 'กำลังดึงอยู่เบื้องหลัง ไฟล์จะทยอยขึ้นภายในไม่กี่นาที (กดรีเฟรชรายการได้)'
        : `ดึงเสร็จ · พบ ${j.found} อีเมล · ใหม่ ${j.saved} ฉบับ`);
      await load();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const senders = useMemo(() => {
    const m = new Map();
    (rows || []).forEach((r) => { if (!m.has(r.sender_key)) m.set(r.sender_key, shortName(r.sender)); });
    return [...m];
  }, [rows]);

  const word = text.trim().toLowerCase();
  const list = (rows || [])
    .filter((r) => !sender || r.sender_key === sender)
    .map((r) => ({ ...r, files: word ? r.files.filter((f) => f.name.toLowerCase().includes(word)) : r.files }))
    .filter((r) => !word || r.files.length || String(r.subject).toLowerCase().includes(word));
  const fileCount = list.reduce((n, r) => n + r.files.length, 0);

  if (!can('reports')) return <div className="msg err">ไม่มีสิทธิ์เข้าหน้านี้</div>;

  return (
    <>
      <Banner kicker="ข้อมูลจากอีเมล" title="รายงานประจำวัน"
        stats={[['วันที่', rows ? (shownDate ? dateLabel(shownDate) : '—') : '…'], ['อีเมล', rows ? list.length : '…'], ['ไฟล์ PDF', rows ? fileCount : '…']]} />

      <section className="card filters">
        <label className="field">วันที่
          <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="date" className="sel" value={date} onChange={(e) => setDate(e.target.value)} />
            {date && <button type="button" className="btn ghost" onClick={() => setDate('')}>ล่าสุด</button>}
          </span>
        </label>
        <Select label="ผู้ส่ง" value={sender} onChange={setSender} options={[['', 'ทั้งหมด'], ...senders]} />
        <label className="field">ค้นหาหัวข้อ
          <input className="sel" type="search" placeholder="เช่น โกดัง, วัตถุดิบ" value={text} onChange={(e) => setText(e.target.value)} />
        </label>
      </section>

      <section style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', margin: '12px 0' }}>
        <span style={{ color: '#5A6188' }}>ดึงอัตโนมัติทุกวัน 20:00 น.</span>
        <button type="button" className="btn" disabled={busy} onClick={sync}>{busy ? 'กำลังดึง…' : 'ดึงตอนนี้'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => load().catch((e) => setErr(e.message))}>รีเฟรชรายการ</button>
      </section>
      {note && <div className="msg">{note}</div>}
      {err && <div className="msg err">{err}</div>}
      {rows && !date && shownDate && <div className="msg">ยังไม่ได้เลือกวัน · แสดงรายงานล่าสุดที่ระบบดึงไว้ ({dateLabel(shownDate)})</div>}
      {rows && list.length === 0 && <div className="card" style={{ padding: 32, textAlign: 'center', color: '#7A82A8' }}>{date ? 'ไม่มีรายงานของวันที่เลือก' : 'ยังไม่มีรายงาน'}</div>}

      {list.map((r) => (
        <article key={r.message_id} className="card" style={{ padding: '16px 20px', margin: '14px 0' }}>
          <header style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
            <div>
              <div><strong>{r.subject || 'รายงาน'}</strong> · {dateLabel(r.report_date)}</div>
              <div style={{ fontSize: 13, color: '#7A82A8' }}>จาก: {r.sender}</div>
            </div>
            <span style={{ fontSize: 13, color: '#7A82A8' }}>แสดง {r.files.length} จาก {r.total_files} หัวข้อ</span>
          </header>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {r.files.map((f) => (
              <li key={f.no} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderTop: '1px solid #EEF0F8' }}>
                <span>{f.name.replace(/\.pdf$/i, '')}</span>
                {f.url
                  ? <a href={f.url} target="_blank" rel="noreferrer">เปิด / พิมพ์ PDF</a>
                  : <span style={{ color: '#7A82A8' }}>ไฟล์ไม่พร้อม</span>}
              </li>
            ))}
          </ul>
        </article>
      ))}
    </>
  );
}

// ตั้งค่า > หัวข้อรายงาน — มาสเตอร์เลือกหัวข้อที่จะแสดงของแต่ละอีเมลผู้ส่ง (มีผลกับทุกคน)
export function ReportTopics({ me }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => { if (me.role === 'master') getJson('/api/gmail?settings=1').then(setList).catch((e) => setErr(e.message)); }, []);

  const toggle = async (s, no) => {
    const hidden = s.hidden.includes(no) ? s.hidden.filter((n) => n !== no) : [...s.hidden, no];
    setList((l) => l.map((x) => (x.sender === s.sender ? { ...x, hidden } : x)));
    setErr(''); setSaved('');
    try {
      await getJson('/api/gmail', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'settings', sender: s.sender, hidden }) });
      setSaved('บันทึกแล้ว');
    } catch (e) { setErr(e.message); setList((l) => l.map((x) => (x.sender === s.sender ? s : x))); }
  };

  if (me.role !== 'master') return <div className="msg err">หน้านี้สำหรับมาสเตอร์เท่านั้น</div>;

  return (
    <>
      <Banner kicker="ติ๊กหัวข้อที่ต้องการให้แสดงในหน้ารายงานประจำวัน" title="หัวข้อรายงาน"
        stats={[['อีเมลผู้ส่ง', list ? list.length : '…']]} />
      {err && <div className="msg err">{err}</div>}
      {saved && <div className="msg">{saved}</div>}
      {list && list.length === 0 && <div className="card" style={{ padding: 32, textAlign: 'center', color: '#7A82A8' }}>ยังไม่มีรายงานจากอีเมล</div>}
      {(list || []).map((s) => (
        <section key={s.sender} className="card" style={{ padding: '16px 20px', margin: '14px 0' }}>
          <div style={{ marginBottom: 10 }}><strong>{s.name || s.sender}</strong> <span style={{ fontSize: 13, color: '#7A82A8' }}>{s.sender}</span></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 20px' }}>
            {s.topics.map((t) => (
              <label key={t.no} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input type="checkbox" checked={!s.hidden.includes(t.no)} onChange={() => toggle(s, t.no)} />
                {t.no}. {t.label}
              </label>
            ))}
          </div>
          <div style={{ fontSize: 13, color: '#7A82A8', marginTop: 10 }}>แสดง {s.topics.length - s.hidden.filter((n) => s.topics.some((t) => t.no === n)).length} จาก {s.topics.length} หัวข้อ</div>
        </section>
      ))}
    </>
  );
}
