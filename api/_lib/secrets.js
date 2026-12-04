// สำเนารหัสผ่านแบบเข้ารหัสลับ ให้มาสเตอร์เปิดดูได้ — กุญแจสร้างจาก service role key (อยู่บนเซิร์ฟเวอร์เท่านั้น)
// หมายเหตุ: ถ้าเปลี่ยน service role key สำเนาเดิมจะอ่านไม่ออก จนกว่าผู้ใช้จะล็อกอินใหม่
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const key = () => createHash('sha256').update('sirin-pw:' + process.env.SUPABASE_SERVICE_ROLE_KEY).digest();

export function seal(text, userId) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  c.setAAD(Buffer.from(String(userId)));
  const enc = Buffer.concat([c.update(String(text), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}

export function unseal(secret, userId) {
  try {
    const b = Buffer.from(secret, 'base64');
    const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12), { authTagLength: 16 });
    d.setAAD(Buffer.from(String(userId)));
    d.setAuthTag(b.subarray(12, 28));
    return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
  } catch { return null; }
}

// ไม่ให้งานหลักล้มถ้าบันทึกไม่สำเร็จ
export async function savePassword(sb, userId, password) {
  try {
    await sb.from('user_secrets').upsert({ id: userId, secret: seal(password, userId), updated_at: new Date().toISOString() });
  } catch { /* ข้าม */ }
}
