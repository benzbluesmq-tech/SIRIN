-- SIRIN: หน้าสูตรผสม (รันครั้งเดียวใน Supabase > SQL Editor)
create table if not exists mix_formulas (
  id bigserial primary key,
  name text not null,
  description text,
  product_code text,
  slump text,
  age_days int,
  cube_ksc numeric,
  cylinder_ksc text,
  materials jsonb not null default '[]'::jsonb,   -- [{group, name, sub, kg}]
  mixer jsonb not null default '{}'::jsonb,       -- {capacity_pct, batch_capacity, mix_sec, open_narrow_sec, wait_narrow_sec, wait_full_sec}
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table mix_formulas enable row level security;
drop policy if exists mix_all on mix_formulas;
-- ทุกคนที่ล็อกอินอ่านได้ (ใช้คำนวณซีเมนต์ในหน้าแรก) · แก้ไขได้เฉพาะมาสเตอร์
drop policy if exists mix_read on mix_formulas;
drop policy if exists mix_write on mix_formulas;
create policy mix_read on mix_formulas for select to authenticated using (true);
create policy mix_write on mix_formulas for all to authenticated using (is_master()) with check (is_master());
grant select, insert, update, delete on mix_formulas to authenticated;
grant usage, select on sequence mix_formulas_id_seq to authenticated;
grant all on mix_formulas to service_role;
grant all on sequence mix_formulas_id_seq to service_role;
