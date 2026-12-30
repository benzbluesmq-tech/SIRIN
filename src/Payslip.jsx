// สลิปเงินเดือน A4: ปุ่มเปิดตัวอย่าง แล้วพิมพ์ / บันทึกเป็น PDF จากเบราว์เซอร์
import { useState } from 'react';
import { createPortal } from 'react-dom';
import logo from './assets/logo-slip.png';
import { slipData, bahtText } from './lib/slip.js';
import './payslip.css';

const money = (n) => (n == null ? '' : n.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const Line = ({ w, children }) => <span className="ps-line" style={w ? { width: w } : { flex: 1 }}>{children}</span>;
const Field = ({ label, value }) => <div className="ps-field"><span>{label}</span><Line>{value}</Line></div>;
const Sign = ({ label, name }) => (
  <div className="ps-sign">
    <div>ลงชื่อ <Line w={180} /></div>
    <div>( <Line w={180}>{name}</Line> )</div>
    <b>{label}</b>
    <div>วันที่ <Line w={160} /></div>
  </div>
);
const Money = ({ title, rows, totalLabel, total }) => (
  <table>
    <thead><tr><th>{title}</th><th>บาท</th></tr></thead>
    <tbody>
      {rows.map(([label, v], i) => <tr key={i}><td>{label || ' '}</td><td>{money(v)}</td></tr>)}
      <tr className="ps-total"><td>{totalLabel}</td><td>{money(total)}</td></tr>
    </tbody>
  </table>
);

function Sheet({ s }) {
  const now = new Date();
  return (
    <div className="ps-sheet">
      <div className="ps-head">
        <img src={logo} alt="SIRACHAI-GROUP สิระชัยกรุ๊ป" />
        <div><h1>สลิปเงินเดือน</h1><b>PAY SLIP</b></div>
      </div>
      <div className="ps-date">
        วันที่ <Line w={50}>{now.getDate()}</Line> เดือน <Line w={110}>{now.toLocaleDateString('th-TH', { month: 'long' })}</Line> พ.ศ. <Line w={60}>{now.getFullYear() + 543}</Line>
      </div>
      <div className="ps-two">
        <Field label="ชื่อ–สกุล" value={s.name} /><Field label="รหัสพนักงาน" />
        <Field label="ตำแหน่ง" value={s.position} /><Field label="สาขา" value={s.branch} />
        <Field label="วันที่จ่าย" /><Field label="เลขที่สลิป" />
      </div>
      <div className="ps-two ps-tables">
        <Money title="รายได้" rows={s.earn} totalLabel="รวมรายได้" total={s.totalEarn} />
        <Money title="รายการหัก" rows={s.deduct} totalLabel="รวมรายการหัก" total={s.totalDeduct} />
      </div>
      <div className="ps-net"><b>เงินได้สุทธิ</b><span><Line w={220}>{money(s.net)}</Line> บาท</span></div>
      <Field label="จำนวนเงิน (ตัวอักษร)" value={bahtText(s.net)} />
      <div className="ps-pay">
        <b>จ่ายโดย</b><span><i />เงินสด</span><span><i />โอนเข้าบัญชี</span>
        <div className="ps-field" style={{ flex: 1 }}><span>ธนาคาร</span><Line /></div>
      </div>
      <Field label="หมายเหตุ" value={s.note} />
      <div className="ps-two ps-signs"><Sign label="ผู้จ่ายเงิน" /><Sign label="ผู้รับเงิน" name={s.name} /></div>
      <footer>
        <b>บริษัท ศิระชัยกรุ๊ป จำกัด</b><br />
        ที่อยู่ เลขที่ 36/4 ม.11 ต.หนองอ้อ อ.บ้านโป่ง จ.ราชบุรี 70110<br />
        โทร. 032-742095, 032-742108 แฟกซ์. 032-353319
      </footer>
    </div>
  );
}

// เปิดให้เฉพาะมาสเตอร์ก่อน
export default function Payslip({ me, people, who, onWho, emp, r, month, periodId, range }) {
  const [open, setOpen] = useState(false);
  const zoom = Math.min(1, (window.innerWidth - 24) / 794);
  if (me?.role !== 'master') return null;
  return (
    <>
      <button type="button" className="btn" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>🧾 สลิปเงินเดือน</button>
      {open && createPortal(
        <div className="ps-overlay" role="dialog" aria-label="สลิปเงินเดือน">
          <div className="ps-bar">
            <select className="ps-who" aria-label="เลือกพนักงาน" value={who} onChange={(e) => onWho(e.target.value)}>
              {people.map((p) => <option key={p.id} value={p.nickname}>{p.nickname} · {p.full_name}</option>)}
            </select>
            <button type="button" className="btn" onClick={() => window.print()}>พิมพ์ / บันทึก PDF</button>
            <button type="button" className="btn ghost" onClick={() => setOpen(false)}>ปิด</button>
          </div>
          <div className="ps-zoom" style={{ zoom }}><Sheet s={slipData({ emp, r, month, periodId, range })} /></div>
        </div>,
        document.body
      )}
    </>
  );
}
