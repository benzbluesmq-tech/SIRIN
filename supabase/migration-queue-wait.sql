-- SIRIN: งานที่จำนวนคิวเขียนว่า "รอ" (รันครั้งเดียวใน Supabase > SQL Editor ก่อนซิงก์ไฟล์ใหม่)
alter table sales add column if not exists queue_note text;
