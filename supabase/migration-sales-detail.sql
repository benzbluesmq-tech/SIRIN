-- SIRIN: เก็บข้อมูลตารางงานครบทุกคอลัมน์ (รันครั้งเดียวใน Supabase > SQL Editor ก่อนซิงก์ไฟล์ใหม่)
alter table sales add column if not exists pay_method text;
alter table sales add column if not exists phone text;
alter table sales add column if not exists price_text text;
alter table sales add column if not exists note text;
