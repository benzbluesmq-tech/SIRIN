-- ให้มาสเตอร์ดูรหัสผ่านได้: เก็บสำเนาแบบเข้ารหัสลับ (AES-256-GCM)
-- รันครั้งเดียวใน Supabase > SQL Editor (รันซ้ำได้)
create table if not exists user_secrets (
  id uuid primary key references profiles(id) on delete cascade,
  secret text not null,
  updated_at timestamptz default now()
);
-- เปิด RLS โดยไม่มี policy = เข้าถึงได้เฉพาะเซิร์ฟเวอร์ (service_role)
alter table user_secrets enable row level security;
revoke all on user_secrets from anon, authenticated;
grant all on user_secrets to service_role;
