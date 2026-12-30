// GET /api/export?month=2026-11&period=1  -> ไฟล์ .xlsx ตามแบบฟอร์มค่าจ้าง
import { db } from './_lib/sync.js';
import { fillTemplate } from './_lib/export.js';
import { buildPayroll } from '../src/lib/payroll.js';
import { todayBkk, mergeOffDays } from '../src/lib/pay.js';
import { requireUser, logEvent } from './_lib/auth.js';

// ไฟล์แบบฟอร์ม (Sir in_Data.xlsx) — ต้องแชร์แบบ "ทุกคนที่มีลิงก์ดูได้"
const TEMPLATE_URL = process.env.TEMPLATE_URL ||
  'https://drive.google.com/uc?export=download&id=1GDqreKuGo4u_sBofjyHl6A_YuRefnHsy';

async function all(q) {
  const out = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await q().range(i, i + 999);
    if (error) throw new Error(error.message);
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

export default async function handler(req, res) {
  try {
    const me = await requireUser(req, res, 'pay');
    if (!me) return;
    const month = String(req.query.month || '');
    const periodId = Number(req.query.period || 1);
    if (!/^\d{4}-\d{2}$/.test(month) || ![1, 2, 3].includes(periodId)) {
      return res.status(400).json({ error: 'ระบุ month=YYYY-MM และ period=1|2|3' });
    }
    // ช่วงวันที่ที่เลือกเอง (ต้องอยู่ในเดือนเดียวกัน) · ไม่ส่งมา = วันที่ปกติของงวด
    let range;
    if (req.query.from || req.query.to) {
      const [a, b] = [String(req.query.from || ''), String(req.query.to || '')];
      const day = (d) => (d.slice(0, 7) === month && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Number(d.slice(8)) : NaN);
      range = { from: day(a), to: day(b) };
      if (!(range.from >= 1 && range.to >= range.from && range.to <= 31)) return res.status(400).json({ error: 'ช่วงวันที่ต้องอยู่ในเดือนที่เลือก' });
    }
    const [y, m] = month.split('-').map(Number);
    const from = `${month}-01`;
    const to = `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    const sb = db();
    const [emps, pay, trips, leaveRows, closures, sales, transfers] = await Promise.all([
      all(() => sb.from('employees').select('*').order('seq')),
      all(() => sb.from('employee_pay').select('*')),
      all(() => sb.from('trips').select('*').gte('date', from).lte('date', to)),
      all(() => sb.from('leaves').select('*').gte('date', from).lte('date', to)),
      all(() => sb.from('plant_closures').select('*').gte('date', from).lte('date', to)),
      all(() => sb.from('sales').select('*').gte('date', from).lte('date', to)),
      all(() => sb.from('load_transfers').select('*').gte('date', from).lte('date', to)).catch(() => [])
    ]);
    // ปิดแพล้นหักค่าจ้างเหมือนวันลา (พนักงานรายวัน) จึงรวมเข้าวันลาก่อนคิดค่าจ้าง
    const leaves = mergeOffDays(leaveRows, closures);
    const payBy = Object.fromEntries(pay.map((p) => [p.employee_id, p]));
    const employees = emps.map((e) => ({ ...e, ...(payBy[e.id] || {}), id: e.id }));

    const t = await fetch(TEMPLATE_URL, { redirect: 'follow' });
    if (!t.ok || (t.headers.get('content-type') || '').includes('text/html')) {
      throw new Error('เปิดไฟล์แบบฟอร์มไม่ได้ — ตั้งแชร์ไฟล์ Sir in_Data.xlsx เป็น "ทุกคนที่มีลิงก์ดูได้"');
    }
    // วันทำงานนับถึงวันที่ดึงข้อมูล (ค่าเริ่มต้น = วันนี้)
    const asOf = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.asOf || '')) ? String(req.query.asOf) : todayBkk();
    const payroll = buildPayroll({ month, periodId, employees, trips, leaves, sales, transfers, range, asOf });
    const out = await fillTemplate(Buffer.from(await t.arrayBuffer()), { month, periodId, ...payroll });

    const name = `ค่าจ้าง_${month}_งวด${periodId}.xlsx`;
    await logEvent(me.profile, 'export', `ค่าจ้าง ${month} · งวด ${periodId}${range ? ` · วันที่ ${range.from}–${range.to}` : ''}`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="payroll_${month}_p${periodId}.xlsx"; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.status(200).send(out);
  } catch (e) {
    res.status(500).json({ error: String(e.message || e) });
  }
}
