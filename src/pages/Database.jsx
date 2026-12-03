import { useState } from 'react';
import { sb, runSync, monthLabel, timeLabel, DEMO } from '../lib/supabase.js';
import { logActivity } from '../lib/activity.js';
import { Banner, Table } from '../ui.jsx';
import Status from './Status.jsx';

export default function Database({ sources, reload, me, status, history, recheck, checking }) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(null);
  const [msg, setMsg] = useState(null);
  const latest = sources[0];
  const kinds = [['trips', 'ไฟล์น้ำมัน (เที่ยววิ่ง)'], ['sales', 'ไฟล์ตารางงาน (ยอดขาย)']];
  const current = kinds.map(([k, label]) => [label, sources.find((s) => (s.kind || 'trips') === k)]).filter(([, s]) => s);

  const go = async (key, body, okText) => {
    setBusy(key); setMsg(null);
    try {
      const r = await runSync(body);
      const what = `${r.kind === 'sales' ? 'ยอดขาย' : 'เที่ยววิ่ง'} ${monthLabel(r.month)}`;
      setMsg(r.trip_count
        ? { text: `${okText} · ${what} · ${r.trip_count} รายการ` }
        : { warn: true, text: `⚠️ เปิดไฟล์ได้ แต่ไม่พบรายการ (${what} · 0 รายการ) — เช็กว่าวางลิงก์ถูกไฟล์ (ไฟล์ต้นฉบับที่มีการกรอกข้อมูลล่าสุด ไม่ใช่ไฟล์ที่ก๊อปไว้) และไฟล์มีข้อมูลของเดือนนี้แล้ว` });
      if (body.link) setLink('');
    } catch (e) {
      setMsg({ err: true, text: e.message });
    } finally {
      setBusy(null);
      reload();
    }
  };

  const remove = async (s) => {
    if (!DEMO && !window.confirm(`ลบไฟล์เดือน ${monthLabel(s.month)} และข้อมูลของไฟล์นี้?`)) return;
    await sb.from('sources').delete().eq('id', s.id);
    logActivity('source_delete', `${s.kind === 'sales' ? 'ตารางงาน' : 'ไฟล์น้ำมัน'} ${monthLabel(s.month)}`);
    reload();
  };


  return (
    <>
      <Banner kicker="เชื่อมต่อ Google Sheet รายเดือน" title="ฐานข้อมูล"
        stats={[['ไฟล์ที่เก็บ', `${sources.length} / 30`], ['เดือนปัจจุบัน', monthLabel(latest?.month)], ['ดึงล่าสุด', timeLabel(latest?.last_synced)]]} />
      <section className="card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 12, borderTop: '5px solid #A1A1AA' }}>
        <label htmlFor="sheet-link" style={{ fontSize: 18, fontWeight: 600, color: '#3F3F46' }}>เพิ่มไฟล์เดือนใหม่</label>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <input id="sheet-link" type="url" className="sel" style={{ flex: '1 1 260px', width: 'auto' }}
            placeholder="วางลิงก์ Google Sheet ที่นี่" value={link} onChange={(e) => setLink(e.target.value)} />
          <button type="button" className="btn" disabled={!link.trim() || busy} onClick={() => go('add', { link }, 'ดึงข้อมูลสำเร็จ')}>
            {busy === 'add' ? 'กำลังดึง…' : 'ดึงข้อมูล'}
          </button>
        </div>
        <small style={{ color: '#71717A' }}>ใช้ได้ทั้งไฟล์น้ำมัน และไฟล์ตารางงาน ระบบแยกให้อัตโนมัติ · ไฟล์ต้องแชร์แบบ "ทุกคนที่มีลิงก์ดูได้" · ไฟล์ชนิดเดียวกันเดือนเดียวกันจะแทนที่ไฟล์เดิม · เก็บได้สูงสุด 30 ไฟล์ เกินแล้วลบไฟล์เก่าที่สุดอัตโนมัติ</small>
        {msg && <div className={'msg ' + (msg.err ? 'err' : msg.warn ? 'warn' : 'ok')} role="status">{msg.text}</div>}
      </section>

      {current.map(([label, cur]) => (
        <section key={cur.id} style={{ background: '#ECFDF5', border: '2px solid #A7F3D0', borderRadius: 18, padding: '18px 22px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <i className="dot" style={{ width: 12, height: 12, background: cur.status === 'error' ? '#EF4444' : '#10B981' }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 240px' }}>
            <b style={{ color: '#065F46' }}>{label} · {monthLabel(cur.month)} · ดึงอัตโนมัติทุก 2 ชั่วโมง</b>
            <span style={{ fontSize: 13, color: '#047857' }}>ล่าสุด: {timeLabel(cur.last_synced)} · ครั้งถัดไป: {timeLabel(cur.last_synced ? new Date(new Date(cur.last_synced).getTime() + 2 * 3600e3).toISOString() : null)}</span>
          </div>
          <button type="button" className="btn" style={{ background: '#10B981' }} disabled={!!busy}
            onClick={() => go('now' + cur.id, { sourceId: cur.id }, 'อัปเดตแล้ว')}>{busy === 'now' + cur.id ? 'กำลังดึง…' : 'ดึงตอนนี้'}</button>
        </section>
      ))}

      <Table head={['เดือน', 'ชนิด', 'ลิงก์ไฟล์', 'สถานะ', 'รายการ', 'ดึงล่าสุด', 'จัดการ']} empty="ยังไม่มีไฟล์"
        foot={[`รวม ${sources.length} ไฟล์`, '', '', '', (sources.reduce((a, s) => a + Number(s.trip_count || 0), 0)).toLocaleString('th-TH'), '', '']}>
        {sources.map((s) => (
          <tr key={s.id}>
            <td style={{ fontWeight: 500, whiteSpace: 'nowrap' }}>{monthLabel(s.month)}</td>
            <td style={{ whiteSpace: 'nowrap' }}><span className="pill" style={s.kind === 'sales' ? { background: '#FFEDD5', color: '#C2410C' } : { background: '#F4F4F5', color: '#27272A' }}>{s.kind === 'sales' ? 'ยอดขาย' : 'เที่ยววิ่ง'}</span></td>
            <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <a href={s.link} target="_blank" rel="noreferrer">{s.link}</a></td>
            <td>
              <span className="pill" title={s.message || ''} style={
                s.status === 'error' ? { background: '#FEE2E2', color: '#B91C1C' }
                  : current.some(([, c]) => c.id === s.id) ? { background: '#D1FAE5', color: '#047857' } : { background: '#F4F4F5', color: '#3F3F46' }}>
                {s.status === 'error' ? 'ผิดพลาด' : s.status === 'pending' ? 'รอดึงข้อมูล' : current.some(([, c]) => c.id === s.id) ? '● ดึงอัตโนมัติ' : 'เก็บถาวร'}
              </span>
              {s.status === 'error' && <div style={{ fontSize: 12, color: '#B91C1C', marginTop: 4 }}>{s.message}</div>}
            </td>
            <td style={s.status === 'ok' && !s.trip_count ? { color: '#92400E', fontWeight: 600 } : null}>{s.trip_count ?? 0}{s.status === 'ok' && !s.trip_count ? ' ⚠️' : ''}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{timeLabel(s.last_synced)}</td>
            <td style={{ whiteSpace: 'nowrap' }}>
              <button type="button" className="link" disabled={!!busy} onClick={() => go('r' + s.id, { sourceId: s.id }, 'อัปเดตแล้ว')}>
                {busy === 'r' + s.id ? 'กำลังดึง…' : 'ดึงใหม่'}</button>
              <button type="button" className="link red" onClick={() => remove(s)}>ลบ</button>
            </td>
          </tr>
        ))}
      </Table>

      {me?.role === 'master' && <Status status={status} history={history} recheck={recheck} checking={checking} />}
    </>
  );
}
