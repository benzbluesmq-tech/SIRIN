-- SIRIN: โยกค่าโหลด (รันครั้งเดียวใน Supabase > SQL Editor)
-- 1 แถว = ค่าโหลดของ from_employee_id ในวันที่ date (แพล้น plant) ย้ายไปให้ to_employee_id
create table if not exists load_transfers (
  id bigserial primary key,
  date date not null,
  plant int,
  from_employee_id int not null references employees(id) on delete cascade,
  to_employee_id int not null references employees(id) on delete cascade,
  created_at timestamptz default now(),
  unique (date, from_employee_id)
);
-- amount: จำนวนเงินที่โยก (ว่าง = โยกทั้งวัน)
alter table load_transfers add column if not exists amount numeric;
create index if not exists load_transfers_date_idx on load_transfers(date);

alter table load_transfers enable row level security;
drop policy if exists lt_read on load_transfers;
drop policy if exists lt_write on load_transfers;
create policy lt_read on load_transfers for select to authenticated using (can('pay'));
create policy lt_write on load_transfers for all to authenticated using (can('pay')) with check (can('pay'));
grant select, insert, update, delete on load_transfers to authenticated;
grant usage, select on sequence load_transfers_id_seq to authenticated;
grant all on load_transfers to service_role;
grant all on sequence load_transfers_id_seq to service_role;
