import { useEffect, useState } from 'react';
import { authFetch, dateLabel } from '../lib/supabase.js';
import { Banner } from '../ui.jsx';

// หน้า "รายงานประจำวัน" — มาสเตอร์เท่านั้น · แต่ละอีเมลแยกเป็นการ์ดของตัวเอง · ติ๊กเลือกหัวข้อที่จะแสดงได้
export default function Reports({ me, version }) {
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [off, setOff] = useState({}); // { [messageId]: { [fileNo]: true } } = ไม่ได้ติ๊ก

  const load = async () => {
    const r = await authFetch('/api/gmail');
    const j = await r.json().catch(() => ({ error: 'โหลดไม่สำเร็จ' }));
    if (!r.ok) throw new Error(j.error || 'โหลดไม่สำเร็จ');
    setRows(j);
  };

  useEffect(() => {
    if (me.role !== 'master') return;
    setErr('');
    load().catch((e) => setErr(e.message));
  }, [version]);

  const sync = async () => {
    setBusy(true); setErr(''); setNote('');
    try {
      const r = await authFetch('/api/gmail', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      const j = await r.json().catch(() => ({ error: 'เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง ลองใหม่อีกครั้ง' }));
      if (!r.ok) throw new Error(j.error || 'ดึงไม่สำเร็จ');
      setNote(j.pending ? 'กำลังดึงอยู่เบื้องหลัง ไฟล์จะทยอยขึ้นภายในไม่กี่นาที (กดรีเฟรชรายการได้)'
        : `ดึงเสร็จ · พบ ${j.found} อีเมล · ใหม่ ${j.saved} ฉบับ`);
      await load();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  const toggle = (mid, no) => setOff((o) => ({ ...o, [mid]: { ...(o[mid] || {}), [no]: !o[mid]?.[no] } }));

  if (me.role !== 'master') return <div className="msg err">หน้านี้สำหรับมาสเตอร์เท่านั้น</div>;

  return (
    <>
      <Banner kicker="ข้อมูลจากอีเมล" title="รายงานประจำวัน"
        stats={[['อีเมล', rows ? rows.length : '…'], ['ไฟล์ PDF', rows ? rows.reduce((n, r) => n + r.files.length, 0) : '…']]} />
      <section style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '12px 0' }}>
        <strong>ข้อมูลจากอีเมล</strong>
        <span>ดึงอัตโนมัติทุกวัน 20:00 น.</span>
        <button type="button" className="btn" disabled={busy} onClick={sync}>{busy ? 'กำลังดึง…' : 'ดึงตอนนี้'}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => load().catch((e) => setErr(e.message))}>รีเฟรชรายการ</button>
      </section>
      {note && <div className="msg">{note}</div>}
      {err && <div className="msg err">{err}</div>}
      {rows && rows.length === 0 && <div className="msg">ยังไม่มีรายงาน</div>}

      {(rows || []).map((r) => {
        const hiddenMap = off[r.message_id] || {};
        const shown = r.files.filter((f) => !hiddenMap[f.no]);
        return (
          <article key={r.message_id} style={{ border: '1px solid #e3e7f5', borderRadius: 14, padding: 16, margin: '14px 0', background: '#fff' }}>
            <header style={{ marginBottom: 10 }}>
              <div><strong>{r.subject || 'รายงาน'}</strong> · {dateLabel(r.report_date)}</div>
              <div style={{ fontSize: 13, opacity: 0.7 }}>จาก: {r.sender}</div>
            </header>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginBottom: 12 }}>
              {r.files.map((f) => (
                <label key={f.no} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input type="checkbox" checked={!hiddenMap[f.no]} onChange={() => toggle(r.message_id, f.no)} />
                  {f.name.replace(/\.pdf$/i, '')}
                </label>
              ))}
            </div>

            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {shown.map((f) => (
                <li key={f.no} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '8px 0', borderTop: '1px solid #f0f2f9' }}>
                  <span>{f.name}</span>
                  {f.url
                    ? <span style={{ display: 'flex', gap: 8 }}>
                        <a href={f.url} target="_blank" rel="noreferrer">เปิด PDF</a>
                        <a href={f.url} target="_blank" rel="noreferrer">พิมพ์</a>
                      </span>
                    : <span style={{ opacity: 0.6 }}>ไฟล์ไม่พร้อม</span>}
                </li>
              ))}
            </ul>
            <div style={{ fontSize: 13, opacity: 0.7, marginTop: 8 }}>แสดง {shown.length} จาก {r.files.length} หัวข้อ</div>
          </article>
        );
      })}
    </>
  );
}
