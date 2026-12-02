-- ประวัติการใช้งาน (มาสเตอร์ดูได้คนเดียว · เก็บย้อนหลัง 1 ปี)
create table if not exists activity_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid,
  login_id text not null default '—',
  action text not null,
  detail text
);
create index if not exists activity_log_at_idx on activity_log (at desc);

alter table activity_log enable row level security;
drop policy if exists activity_read on activity_log;
create policy activity_read on activity_log for select to authenticated using (is_master());
revoke all on activity_log from anon, authenticated;
grant select on activity_log to authenticated;
grant all on activity_log to service_role;
grant all on sequence activity_log_id_seq to service_role;

-- หน้าเว็บบันทึกกิจกรรมผ่านฟังก์ชันนี้ (ชื่อผู้ใช้ใส่ให้จากบัญชีที่ล็อกอิน ปลอมไม่ได้)
create or replace function log_activity(p_action text, p_detail text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into activity_log (user_id, login_id, action, detail)
  select auth.uid(), coalesce((select login_id from profiles where id = auth.uid()), '—'), left(p_action, 40), left(p_detail, 500);
  delete from activity_log where at < now() - interval '1 year';
end $$;
revoke execute on function log_activity(text, text) from public, anon;
grant execute on function log_activity(text, text) to authenticated, service_role;
