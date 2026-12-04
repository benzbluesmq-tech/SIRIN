// สร้างใบลา PDF: เติมข้อมูลลงบนแบบฟอร์มของบริษัท (หนึ่งรายการลา = หนึ่งหน้า)
import tplUrl from '../assets/leave-template.pdf?inline';
import fontUrl from '../assets/Loma.otf?inline';

const H = 841.92;
const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const parts = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { d, m: m - 1, y: y + 543 }; };
const shortDate = (iso) => { const p = parts(iso); return `${p.d} ${SHORT[p.m]} ${p.y}`; };
const bytes = async (u) => new Uint8Array(await (await fetch(u)).arrayBuffer());

// items: [{ leave, emp, reason, detail }]
export async function buildLeavePdf(items, issued = new Date().toLocaleDateString('sv-SE')) {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const fontkit = (await import('@pdf-lib/fontkit')).default;
  const [tplBytes, fontBytes] = await Promise.all([bytes(tplUrl), bytes(fontUrl)]);
  const out = await PDFDocument.create();
  out.registerFontkit(fontkit);
  const font = await out.embedFont(fontBytes, { subset: true });
  const tpl = await PDFDocument.load(tplBytes);
  const ink = rgb(0.08, 0.1, 0.35);

  for (const it of items) {
    const [page] = await out.copyPages(tpl, [0]);
    out.addPage(page);
    // base = ตำแหน่ง y (บนลงล่างจากหัวกระดาษ) ของเส้นบรรทัด
    const put = (text, x, top, w, size = 12) => {
      let s = String(text ?? ''); if (!s) return;
      let sz = size;
      while (font.widthOfTextAtSize(s, sz) > w && sz > 7) sz -= 0.5;
      page.drawText(s, { x, y: H - top, size: sz, font, color: ink });
    };
    const { emp, leave } = it;
    const name = String(emp?.full_name || '').replace(/\s*\(ตัวอย่าง\)/, '').trim().split(/\s+/);
    const first = name.length > 1 ? name.slice(0, -1).join(' ') : name[0] || '';
    const last = name.length > 1 ? name[name.length - 1] : '';
    const prefixless = first.replace(/^(นาย|นางสาว|นาง|คุณ)\s*/, '');

    // ท้ายกระดาษ: แก้ชื่อบริษัท (ปิดของเดิมแล้วเขียนใหม่ ตัวหนา)
    page.drawRectangle({ x: 58, y: H - 782.9, width: 110, height: 14.2, color: rgb(1, 1, 1) });
    for (const dx of [0, 0.35]) page.drawText('บริษัท สิระชัย กรุ๊ป จำกัด', { x: 62.4 + dx, y: H - 779.2, size: 10, font, color: rgb(0.1, 0.1, 0.1) });
    const t = parts(issued);
    put(t.d, 282, 156.5, 36); put(MONTHS[t.m], 356, 156.5, 90); put(t.y, 488, 156.5, 42);
    put(prefixless, 230, 224.5, 122); put(last, 408, 224.5, 122);
    put(String(emp?.department || '').replace(/^พนักงาน/, ''), 108, 250.8, 190);
    put(emp?.plant ? `แพล้น ${emp.plant}` : '', 340, 250.8, 190);

    const boxY = { 'ลากิจ': 301.7, 'ลาป่วย': 322.7 }[it.reason];
    if (boxY) { // ติ๊กถูก
      const x = 113.5, y = H - boxY;
      page.drawLine({ start: { x: x + 2.5, y }, end: { x: x + 5.5, y: y - 4 }, thickness: 1.6, color: ink });
      page.drawLine({ start: { x: x + 5.5, y: y - 4 }, end: { x: x + 11, y: y + 5.5 }, thickness: 1.6, color: ink });
    }
    put(shortDate(leave.date), 146, 391.8, 110); put(shortDate(leave.to || leave.date), 300, 391.8, 110);
    put(Number(leave.days) === 0.5 ? 'ครึ่ง' : leave.kind === 'half' ? `${Number(leave.days)} (ครึ่งวัน)` : String(Number(leave.days)), 480, 391.8, 36);
    put(it.phone, 290, 496.5, 240);
    const why = it.detail || (boxY ? '' : it.reason);
    // เหตุผล: ล้นบรรทัดแรกให้ขึ้นบรรทัดที่สอง
    let l1 = '', l2 = '';
    for (const ch of Array.from(why)) {
      if (!l2 && font.widthOfTextAtSize(l1 + ch, 12) <= 404) l1 += ch; else l2 += ch;
    }
    put(l1, 128, 418, 404); put(l2, 66, 444, 466);
  }
  return out.save();
}

export function downloadPdf(bytesArr, filename) {
  const url = URL.createObjectURL(new Blob([bytesArr], { type: 'application/pdf' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
