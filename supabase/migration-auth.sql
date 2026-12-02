-- ระบบล็อกอิน มาสเตอร์ / แอดมิน + เป้าประจำปี + ล็อกข้อมูลค่าจ้าง
-- รันครั้งเดียวใน Supabase > SQL Editor (รันซ้ำได้ ไม่ทำข้อมูลหาย)

-- 1) ผู้ใช้และสิทธิ์
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  login_id text not null unique,
  role text not null check (role in ('master', 'admin')),
  perms jsonb not null default '{}',
  email text,
  must_change boolean not null default false,
  last_seen timestamptz,
  force_logout_at timestamptz,
  created_at timestamptz default now()
);
create unique index if not exists profiles_login_lower on profiles (lower(login_id));

-- 2) เป้ายอดขายประจำปี
create table if not exists targets (
  year int primary key,
  queue numeric not null default 0,
  amount numeric not null default 0
);

-- 3) ข้อมูลค่าจ้างแยกตาราง (เห็นเฉพาะคนมีสิทธิ์)
create table if not exists employee_pay (
  employee_id int primary key references employees(id) on delete cascade,
  trip_rate numeric default 90,
  mix_rate numeric,
  mix_max_queue numeric,
  daily_wage numeric default 400,
  monthly_wage numeric,
  social_security numeric default 600,
  commission_threshold numeric default 800,
  commission_rate numeric default 10
);
insert into employee_pay (employee_id, trip_rate, mix_rate, mix_max_queue, daily_wage, monthly_wage, social_security, commission_threshold, commission_rate)
select id, trip_rate, mix_rate, mix_max_queue, daily_wage, monthly_wage, social_security, commission_threshold, commission_rate
from employees
on conflict (employee_id) do nothing;

-- พนักงานใหม่ได้ค่าจ้างค่าเริ่มต้นอัตโนมัติ (มาสเตอร์แก้ทีหลังได้)
create or replace function employee_pay_default() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into employee_pay (employee_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists employee_pay_default on employees;
create trigger employee_pay_default after insert on employees for each row execute function employee_pay_default();

-- 4) ฟังก์ชันเช็กสิทธิ์
create or replace function is_master() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'master');
$$;

create or replace function can(k text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'master' or coalesce((perms ->> k)::boolean, false) from profiles where id = auth.uid()), false);
$$;

create or replace function can_see_pay() returns boolean
language sql stable security definer set search_path = public as $$
  select can('pay') or can('emp_wage') or can('sales_pay');
$$;

-- บันทึกเวลาใช้งานล่าสุด (เรียกจากหน้าเว็บทุก 1 นาที)
create or replace function touch() returns void
language sql security definer set search_path = public as $$
  update profiles set last_seen = now() where id = auth.uid();
$$;

-- เลิกบังคับเปลี่ยนรหัส หลังตั้งรหัสใหม่แล้ว
create or replace function password_changed() returns void
language sql security definer set search_path = public as $$
  update profiles set must_change = false where id = auth.uid();
$$;

-- 5) ต้องล็อกอินก่อนถึงเข้าถึงข้อมูลได้
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

do $$ declare t text; begin
  foreach t in array array['employees','trucks','sources','trips','leaves','sales'] loop
    execute format('drop policy if exists app_all on %I', t);
    execute format('create policy app_all on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

-- คอลัมน์ค่าจ้างเดิมในตาราง employees: ไม่ลบ แต่หน้าเว็บอ่าน/แก้ไม่ได้อีก
revoke all on employees from authenticated;
grant select (id, seq, full_name, nickname, aliases, department, truck_plate, plant, active) on employees to authenticated;
grant insert (seq, full_name, nickname, aliases, department, truck_plate, plant, active) on employees to authenticated;
grant update (seq, full_name, nickname, aliases, department, truck_plate, plant, active) on employees to authenticated;
grant delete on employees to authenticated;

alter table employee_pay enable row level security;
drop policy if exists pay_read on employee_pay;
drop policy if exists pay_write on employee_pay;
create policy pay_read on employee_pay for select to authenticated using (can_see_pay());
create policy pay_write on employee_pay for all to authenticated using (can('emp_wage')) with check (can('emp_wage'));
grant select, insert, update, delete on employee_pay to authenticated;

alter table targets enable row level security;
drop policy if exists targets_read on targets;
drop policy if exists targets_write on targets;
create policy targets_read on targets for select to authenticated using (true);
create policy targets_write on targets for all to authenticated using (is_master()) with check (is_master());
grant select, insert, update, delete on targets to authenticated;

-- ผู้ใช้เห็นแถวตัวเอง มาสเตอร์เห็นทุกคน · การเพิ่ม/แก้สิทธิ์ทำผ่านเซิร์ฟเวอร์ (/api/users) เท่านั้น
alter table profiles enable row level security;
drop policy if exists profiles_read on profiles;
create policy profiles_read on profiles for select to authenticated using (id = auth.uid() or is_master());
revoke all on profiles from authenticated;
grant select on profiles to authenticated;

revoke execute on function is_master(), can(text), can_see_pay(), touch(), password_changed() from public, anon;
grant execute on function is_master(), can(text), can_see_pay(), touch(), password_changed() to authenticated;

-- เซิร์ฟเวอร์ (service_role) ใช้ตารางใหม่ได้
grant all on profiles, targets, employee_pay to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
