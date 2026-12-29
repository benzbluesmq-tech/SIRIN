// โหมดพรีวิว: ฐานข้อมูลจำลองในหน่วยความจำ (ข้อมูลตัวอย่าง ไม่ใช่ข้อมูลจริง)
const drivers = [
  ['นพ', 'นพดล อินทรนะนิสา', '82-9726'], ['ไนท์', 'พิสิทธิ์ กำมะนี', '82-9932'], ['บอม', 'นพรัตน์ สุมลตรา', '83-0144'],
  ['มล', 'ประมณ ช่วยดี', '83-0773'], ['เจมส์', 'อนุพงศ์ สังข์วุฒิ', '83-0772'], ['ไมค์', 'ธนัท ยิ้มบุญณะ', '83-0796'],
  ['นาจ', 'อำนาจ เพิ่มพูน', '83-7880'], ['เอ็ม', 'นรินทร์ พุฒครือ', '83-7881'], ['มิกซ์', 'สิทธิศักดิ์ การะเวก', '83-9977']
];
const employees = drivers.map(([n, f, p], i) => ({
  id: i + 1, seq: i + 1, full_name: 'นาย ' + f, nickname: n, aliases: [], department: 'พนักงานขับรถ', truck_plate: p,
  trip_rate: 90, mix_rate: n === 'มิกซ์' ? 40 : null, mix_max_queue: n === 'มิกซ์' ? 2 : null,
  daily_wage: 400, social_security: 600, active: true
}));
employees.push(
  { id: 22, seq: 22, full_name: 'นาย ชูเกียรติ คำแก้ว', nickname: 'ออด', aliases: [], department: 'พนักงานโหลด', plant: 2, trip_rate: 10, monthly_wage: 15000, daily_wage: null, social_security: 600, active: true },
  { id: 24, seq: 21, full_name: 'นาย ภูริ (ตัวอย่าง)', nickname: 'บิว', aliases: [], department: 'พนักงานโหลด', plant: 1, trip_rate: 10, daily_wage: 350, social_security: 600, active: true },
  { id: 23, seq: 23, full_name: 'นาย ฉัตริน แซ่ลิ้ม', nickname: 'ปาล์ม', aliases: [], department: 'พนักงานโกย', plant: 1, trip_rate: 0, daily_wage: 350, social_security: 600, active: true },
  { id: 20, seq: 20, full_name: 'คุณ นอร์ท (ตัวอย่าง)', nickname: 'นอร์ท', aliases: [], department: 'พนักงานขาย', monthly_wage: 15000, daily_wage: null, social_security: 600, commission_threshold: 800, commission_rate: 10, trip_rate: 0, active: true },
  { id: 21, seq: 21, full_name: 'คุณ วาสนา (ตัวอย่าง)', nickname: 'วาสนา', aliases: [], department: 'พนักงานขาย', monthly_wage: null, daily_wage: 400, social_security: 600, commission_threshold: 800, commission_rate: 10, trip_rate: 0, active: true }
);
const sites = ['หัวโพ / บจก.จงเจี้ยน', 'ท่ากระทุ่ม / บจก.พีที ควอลิตี้', 'บึงกระจับ เฟส19 / บจก.ปารวตี', 'หนองอ้อ / คุณทนงศักดิ์',
  'ดอนขมิ้น / คุณไพรัตน์', 'บ้านบ่อ / คุณกมลชนก', 'หนองกบ / คุณก้อง', 'ท่าชุมพล / บจก.แอลเคพี บิวดิ้ง 2017'];
const trips = [];
let id = 1;
for (const m of ['2026-10', '2026-11']) {
  const last = m === '2026-11' ? 30 : 31;
  for (let d = 1; d <= last; d++) {
    if (d === 1) continue; // ปิดแพล้น
    drivers.forEach(([n, , plate], i) => {
      const k = (d * 7 + i * 3) % 4; // 0–3 เที่ยว/วัน
      for (let t = 0; t < k; t++) {
        trips.push({
          id: id++, source_id: m === '2026-11' ? 2 : 1, date: `${m}-${String(d).padStart(2, '0')}`, truck_plate: plate,
          trip_no: t + 1, site: sites[(d + t + i) % sites.length],
          queue: n === 'มิกซ์' ? [1.5, 2, 2.5, 3, 3.5][(d + t) % 5] : [3.5, 4, 2, 5, 1.5, 6][(d + t + i) % 6],
          driver_name: n
        });
      }
    });
  }
}
const customers = ['บริษัท จงเจี้ยน เอ็นจิเนียริ่ง จำกัด', 'บริษัท พี.ที. ควอลิตี้เอ็นจิเนียริ่ง จำกัด', 'คุณยุพา จงศิริ', 'คุณสมพงษ์ รุ่งปลาทอง', 'บริษัท บุญพีรณัฐก่อสร้าง จำกัด', 'คุณกมลชนก จันทิมา'];
const sellers = ['นอร์ท', 'วาสนา', 'ยี่', 'หนอย'];
const sales = [];
for (const [m, src] of [['2026-10', 11], ['2026-11', 12]]) {
  const last = m === '2026-11' ? 30 : 31;
  for (let d = 1; d <= last; d++) {
    for (let k = 0; k < 5; k++) {
      const kk = k === 2 ? 1 : k;
      const who = sellers[(d * 3 + kk) % 7 < 3 ? 0 : (d * 3 + kk) % 7 < 5 ? 1 : (d + kk) % 2 ? 2 : 3];
      const queue = Math.round([3, 5, 6.5, 10, 15, 20.5, 2.5, 4][(d + k * 3) % 8] * (who === 'นอร์ท' ? 1.6 : 1) * 2) / 2;
      const price = [1800, 1850, 1900, 1950][(d + k) % 4];
      sales.push({
        id: id++, source_id: src, date: `${m}-${String(d).padStart(2, '0')}`, plant: k % 3 === 2 ? 2 : 1, seq: k + 1,
        site: sites[(d + k) % sites.length].split(' / ')[0], job_type: ['เทพื้น', 'เทคาน', 'เทฟุตติ้ง'][k % 3],
        customer: customers[k === 2 ? (d + 1) % customers.length : (d + k) % customers.length], queue, price, transport: 0, overtime: 0, total: queue * price,
        drivers: Array.from({ length: Math.max(1, Math.round(queue / 5)) }, (_, j) => [1, 2, 7, 9, 10, 12, 13][(d + j + k) % 7]).join('.') + (k === 0 ? '(นพ)' : ''),
        pay_type: k % 4 === 1 ? 'เครดิต' : 'เงินสด', pay_status: k % 4 === 1 ? null : (d + k) % 3 ? 'โอนแล้ว' : 'รอโอน', salesperson: who
      });
    }
  }
}
const now = new Date().toISOString();
const db = {
  employees, trips, sales, load_transfers: [],
  targets: [{ id: 1, year: 2026, queue: 12000, amount: 24000000 }],
  trucks: drivers.map(([, , p], i) => ({ plate: p, kind: i === 8 ? '6 ล้อ' : '10 ล้อ', number: [1, 2, 6, 7, 8, 9, 10, 11, 12][i] })),
  leaves: [
    { id: 1, employee_id: 9, date: '2026-11-07', kind: 'full', days: 1, note: 'ลากิจ' },
    { id: 2, employee_id: 4, date: '2026-11-14', kind: 'full', days: 1, note: 'ลาป่วย' },
    { id: 4, employee_id: 24, date: '2026-11-29', kind: 'full', days: 1, note: 'ลากิจ' },
    { id: 5, employee_id: 24, date: '2026-11-24', kind: 'half', days: 0.5, note: 'ลาป่วย' },
    { id: 3, employee_id: 2, date: '2026-11-22', kind: 'half', days: 0.5, note: 'อื่นๆ: ไปธุระที่อำเภอ' }
  ],
  plant_closures: [
    { id: 1, employee_id: 9, date: '2026-11-18' },
    { id: 2, employee_id: 24, date: '2026-11-25' }
  ],
  sources: [
    { id: 12, kind: 'sales', link: 'https://docs.google.com/spreadsheets/d/17IveDD32e4BigyGuNw8UMnEXctrv2goeSyRLYc1M93k/edit', month: '2026-11', status: 'ok', trip_count: 0, last_synced: now, created_at: now },
    { id: 2, kind: 'trips', link: 'https://docs.google.com/spreadsheets/d/1dRo5xsxGUJO3L5qvj4F8qX3N7iBUNkKm2Of8qqGRB3U/edit', month: '2026-11', status: 'ok', trip_count: 0, last_synced: now, created_at: now },
    { id: 11, kind: 'sales', link: 'https://docs.google.com/spreadsheets/d/ตัวอย่าง-ตารางงาน-ต.ค./edit', month: '2026-10', status: 'ok', trip_count: 0, last_synced: '2026-10-31T10:00:00Z', created_at: now },
    { id: 1, kind: 'trips', link: 'https://docs.google.com/spreadsheets/d/ตัวอย่าง-ต.ค./edit', month: '2026-10', status: 'ok', trip_count: 0, last_synced: '2026-10-31T10:00:00Z', created_at: now }
  ]
};
db.sources.forEach((s) => { s.trip_count = [...trips, ...sales].filter((t) => t.source_id === s.id).length; });
let nextId = 1000;

class Q {
  constructor(t) { this.t = t; this.f = []; this.op = 'select'; this.ord = []; this.rng = null; }
  select() { return this; }
  eq(k, v) { this.f.push((r) => r[k] === v); return this; }
  neq(k, v) { this.f.push((r) => r[k] !== v); return this; }
  gte(k, v) { this.f.push((r) => r[k] >= v); return this; }
  lte(k, v) { this.f.push((r) => r[k] <= v); return this; }
  in(k, vs) { this.f.push((r) => vs.includes(r[k])); return this; }
  order(k, o = {}) { this.ord.push([k, o.ascending !== false]); return this; }
  range(a, b) { this.rng = [a, b]; return this; }
  limit(n) { this.rng = [0, n - 1]; return this; }
  single() { this.one = true; return this; }
  insert(row) { this.op = 'insert'; this.row = row; return this; }
  update(row) { this.op = 'update'; this.row = row; return this; }
  delete() { this.op = 'delete'; return this; }
  run() {
    const rows = db[this.t];
    const hit = (r) => this.f.every((fn) => fn(r));
    if (this.op === 'insert') {
      const list = (Array.isArray(this.row) ? this.row : [this.row]).map((r) => ({ id: nextId++, ...r }));
      if ((this.t === 'leaves' || this.t === 'plant_closures') && list.some((n) => rows.some((r) => r.employee_id === n.employee_id && r.date === n.date))) {
        return { data: null, error: { code: '23505', message: 'duplicate' } };
      }
      rows.push(...list);
      return { data: this.one ? list[0] : list, error: null };
    }
    if (this.op === 'update') { rows.filter(hit).forEach((r) => Object.assign(r, this.row)); return { data: null, error: null }; }
    if (this.op === 'delete') { db[this.t] = rows.filter((r) => !hit(r)); return { data: null, error: null }; }
    let out = rows.filter(hit);
    for (const [k, asc] of [...this.ord].reverse()) {
      out = [...out].sort((a, b) => (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (asc ? 1 : -1));
    }
    if (this.rng) out = out.slice(this.rng[0], this.rng[1] + 1);
    return { data: this.one ? out[0] : out.map((r) => ({ ...r })), error: null };
  }
  then(res, rej) { return Promise.resolve(this.run()).then(res, rej); }
}

export const demoDb = { from: (t) => new Q(t) };

export async function demoSync(body) {
  await new Promise((r) => setTimeout(r, 700));
  if (body?.link) {
    throw new Error('โหมดพรีวิว: ดึงไฟล์จริงได้หลังขึ้นเว็บบน Vercel แล้ว');
  }
  const s = db.sources.find((x) => x.id === body?.sourceId) || db.sources[0];
  s.last_synced = new Date().toISOString();
  return { ...s };
}

// สถานะจำลองสำหรับพรีวิว
export async function demoStatus() {
  await new Promise((r) => setTimeout(r, 300));
  const ms = 60 + Math.round(Math.random() * 80);
  const latest = ['trips', 'sales'].map((k) => db.sources.find((s) => s.kind === k));
  return {
    overall: 'ok', checked_at: new Date().toISOString(), roundtrip: ms + 40,
    web: { state: 'ok', ms: 40 }, database: { state: 'ok', ms },
    sources: latest.map((s) => ({ id: s.id, kind: s.kind, month: s.month, state: 'ok', count: s.trip_count, last_synced: s.last_synced })),
    version: { commit: 'a431251', message: 'แก้: อ่านเดือนจากชื่อไฟล์', env: 'preview' }
  };
}
