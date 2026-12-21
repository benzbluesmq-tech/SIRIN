-- SIRIN: โยกงานระหว่างแพล้น (รันครั้งเดียวใน Supabase > SQL Editor)
-- orig_plant = แพล้นตามไฟล์ตารางงาน · plant = แพล้นที่โยกไป (ซิงก์ใหม่แล้วยังคงการโยกไว้)
alter table sales add column if not exists orig_plant int;
update sales set orig_plant = plant where orig_plant is null;

create table if not exists job_moves (
  id bigserial primary key,
  date date not null,
  orig_plant int not null,
  seq int not null,
  plant int not null,
  created_at timestamptz default now(),
  unique (date, orig_plant, seq)
);
alter table job_moves enable row level security;
drop policy if exists jm_all on job_moves;
create policy jm_all on job_moves for all to authenticated using (can('sales')) with check (can('sales'));
grant select, insert, update, delete on job_moves to authenticated;
grant usage, select on sequence job_moves_id_seq to authenticated;
grant all on job_moves to service_role;
grant all on sequence job_moves_id_seq to service_role;
