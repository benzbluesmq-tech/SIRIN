-- Si-Rin: โครงสร้างฐานข้อมูล + ข้อมูลเริ่มต้น
-- วิธีใช้: Supabase > SQL Editor > วางทั้งไฟล์ > Run

create table if not exists employees (
  id serial primary key,
  seq int,
  full_name text not null,
  nickname text not null unique,
  aliases text[] default '{}',
  department text,
  truck_plate text,
  trip_rate numeric default 90,
  mix_rate numeric,          -- ค่าเที่ยวพิเศษ (มิกซ์)
  mix_max_queue numeric,     -- คิวไม่เกินค่านี้ได้ mix_rate
  daily_wage numeric default 400,
  monthly_wage numeric,
  social_security numeric default 600,
  active boolean default true
);

create table if not exists trucks (
  plate text primary key,
  kind text,
  number int
);

create table if not exists sources (
  id serial primary key,
  link text not null,
  month text,                -- 'YYYY-MM'
  status text default 'pending',
  message text,
  trip_count int default 0,
  last_synced timestamptz,
  created_at timestamptz default now()
);

create table if not exists trips (
  id bigserial primary key,
  source_id int references sources(id) on delete cascade,
  truck_plate text,
  date date not null,
  trip_no int,
  mile_start numeric,
  site text,
  queue numeric,
  driver_name text,
  note text
);
create index if not exists trips_date_idx on trips(date);

create table if not exists leaves (
  id serial primary key,
  employee_id int references employees(id) on delete cascade,
  date date not null,
  kind text not null check (kind in ('full','half')),
  days numeric not null,
  note text,
  created_at timestamptz default now(),
  unique (employee_id, date)
);

-- ใช้ภายในองค์กร: เปิดให้แอปอ่าน/เขียนผ่าน anon key
alter table employees enable row level security;
alter table trucks enable row level security;
alter table sources enable row level security;
alter table trips enable row level security;
alter table leaves enable row level security;
do $$ declare t text; begin
  foreach t in array array['employees','trucks','sources','trips','leaves'] loop
    execute format('drop policy if exists app_all on %I', t);
    execute format('create policy app_all on %I for all using (true) with check (true)', t);
  end loop;
end $$;

-- ข้อมูลเริ่มต้นจาก Sir in_Data
insert into employees (seq, full_name, nickname, aliases, department, truck_plate, trip_rate, mix_rate, mix_max_queue, daily_wage, monthly_wage) values
 (1,'นาย นพดล อินทรนะนิสา','นพ','{}','พนักงานขับรถ','82-9726',90,null,null,400,null),
 (2,'นาย พิสิทธิ์ กำมะนี','ไนท์','{ไนท}','พนักงานขับรถ','82-9932',90,null,null,400,null),
 (3,'นาย นพรัตน์ สุมลตรา','บอม','{}','พนักงานขับรถ','83-0144',90,null,null,400,null),
 (4,'นาย ประมณ ช่วยดี','มล','{ประมล}','พนักงานขับรถ','83-0773',90,null,null,400,null),
 (5,'นาย อนุพงศ์ สังข์วุฒิ','เจมส์','{เจมส}','พนักงานขับรถ','83-0772',90,null,null,400,null),
 (6,'นาย ธนัท ยิ้มบุญณะ','ไมค์','{ไมค}','พนักงานขับรถ','83-0796',90,null,null,400,null),
 (7,'นาย อำนาจ เพิ่มพูน','นาจ','{อำนาจ}','พนักงานขับรถ','83-7880',90,null,null,400,null),
 (8,'นาย นรินทร์ พุฒครือ','เอ็ม','{}','พนักงานขับรถ','83-7881',90,null,null,400,null),
 (9,'นาย สิทธิศักดิ์ การะเวก','มิกซ์','{มืกซ์,มิกซ}','พนักงานขับรถ','83-9977',90,40,2,400,null),
 (10,'นาย ชูเกียรติ คำแก้ว','ออด','{}','พนักงานโหลด',null,10,null,null,null,15000),
 (11,'นาย ธีรภัทร ทุมเมฆ','บิว','{}','พนักงานโหลด',null,10,null,null,null,12000),
 (12,'นาย ฉัตริน แซ่ลิ้ม','ปาล์ม','{}','พนักงานโกย',null,0,null,null,350,null),
 (13,'นาย อาทิตย์ เขียวพวง','พัน','{}','พนักงานโกย',null,0,null,null,400,null)
on conflict (nickname) do nothing;

insert into trucks (plate, kind, number) values
 ('82-9726','10 ล้อ',1),('82-9932','10 ล้อ',2),('83-0032','10 ล้อ',3),('83-0144','10 ล้อ',6),
 ('83-0773','10 ล้อ',7),('83-0772','10 ล้อ',8),('83-0796','10 ล้อ',9),('83-7880','10 ล้อ',10),
 ('83-7881','10 ล้อ',11),('83-9977','6 ล้อ',12),('83-9976','6 ล้อ',13),('84-0354','6 ล้อ',14)
on conflict (plate) do nothing;

-- ไฟล์ น้ำมัน เดือน พ.ย. 69 (กด "ดึงตอนนี้" ในหน้าฐานข้อมูลเพื่อโหลดเที่ยววิ่ง)
insert into sources (link, month, status)
select 'https://docs.google.com/spreadsheets/d/1dRo5xsxGUJO3L5qvj4F8qX3N7iBUNkKm2Of8qqGRB3U/edit', '2026-11', 'pending'
where not exists (select 1 from sources);

-- สิทธิ์ให้แอปเข้าถึงตาราง (จำเป็นสำหรับโปรเจ็ค Supabase รุ่นใหม่)
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;

-- ===== ระบบเซลล์ =====
alter table sources add column if not exists kind text default 'trips';
update sources set kind = 'trips' where kind is null;

alter table employees add column if not exists commission_threshold numeric default 800;
alter table employees add column if not exists commission_rate numeric default 10;

create table if not exists sales (
  id bigserial primary key,
  source_id int references sources(id) on delete cascade,
  date date not null,
  plant int,
  seq int,
  time text,
  site text,
  job_type text,
  pay_type text,
  pay_status text,
  customer text,
  strength text,
  queue numeric,
  price numeric,
  transport numeric,
  overtime numeric,
  total numeric,
  truck_type text,
  salesperson text,
  drivers text
);
create index if not exists sales_date_idx on sales(date);

alter table sales enable row level security;
drop policy if exists app_all on sales;
create policy app_all on sales for all using (true) with check (true);

-- ไฟล์ ตารางงาน พ.ย. 69
insert into sources (link, month, kind, status)
select 'https://docs.google.com/spreadsheets/d/17IveDD32e4BigyGuNw8UMnEXctrv2goeSyRLYc1M93k/edit', '2026-11', 'sales', 'pending'
where not exists (select 1 from sources where kind = 'sales');

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;

-- แพล้นของพนักงานโหลด / พนักงานโกย
alter table employees add column if not exists plant int;
