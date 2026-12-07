-- รายงานประจำวันจากอีเมล (เก็บไฟล์ PDF ใน Storage · ไม่นำเข้าตารางข้อมูลอื่น)
create table if not exists daily_reports (
  message_id text primary key,
  report_date date not null,
  sender text,
  subject text,
  files jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists daily_reports_date_idx on daily_reports (report_date desc);

-- เข้าถึงได้เฉพาะเซิร์ฟเวอร์ (service role) หน้าเว็บดูผ่าน /api/gmail เท่านั้น
alter table daily_reports enable row level security;
revoke all on daily_reports from anon, authenticated;
grant all on daily_reports to service_role;

-- ที่เก็บไฟล์ PDF แบบส่วนตัว
insert into storage.buckets (id, name, public) values ('daily-reports', 'daily-reports', false)
on conflict (id) do nothing;
alter table daily_reports add column if not exists complete boolean not null default false;

-- หัวข้อ (เลขไฟล์) ที่ซ่อน แยกตามอีเมลผู้ส่ง · ตั้งค่าโดยมาสเตอร์
create table if not exists report_settings (
  sender text primary key,
  hidden int[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table report_settings enable row level security;
revoke all on report_settings from anon, authenticated;
grant all on report_settings to service_role;
