-- SIRIN: เพิ่มระบบเซลล์ (รันครั้งเดียวใน Supabase > SQL Editor)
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
update employees set plant = 2 where nickname in ('ออด', 'พัน') and plant is null;
update employees set plant = 1 where nickname in ('บิว', 'ปาล์ม') and plant is null;
update employees set aliases = array_append(aliases, 'อ๊อด') where nickname = 'ออด' and not ('อ๊อด' = any(aliases));
