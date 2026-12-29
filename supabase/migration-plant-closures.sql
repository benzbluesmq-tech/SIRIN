-- ปิดแพล้น: แยกออกจากระบบการลา (หน้าแยกต่างหาก รายคน)
create table if not exists plant_closures (
  id serial primary key,
  employee_id int references employees(id) on delete cascade,
  date date not null,
  created_at timestamptz default now(),
  unique (employee_id, date)
);

alter table plant_closures enable row level security;
drop policy if exists app_all on plant_closures;
create policy app_all on plant_closures for all to authenticated using (true) with check (true);
revoke all on plant_closures from anon;
grant select, insert, update, delete on plant_closures to authenticated;
grant usage, select on sequence plant_closures_id_seq to authenticated;
grant select, insert, update, delete on plant_closures to service_role;
grant usage, select on sequence plant_closures_id_seq to service_role;

-- ย้ายข้อมูลปิดแพล้นเดิมจากตารางลามาไว้ตารางใหม่ แล้วลบออกจากตารางลา
insert into plant_closures (employee_id, date)
select employee_id, date from leaves where note like 'ปิดแพล้น%'
on conflict (employee_id, date) do nothing;

delete from leaves where note like 'ปิดแพล้น%';
