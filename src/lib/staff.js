// แผนกและรายชื่อพนักงาน: หน้าพนักงานเป็นต้นทาง ทุกหน้าค้นหา/เลือกจากชุดนี้
export const DEPTS = ['พนักงานขับรถ', 'พนักงานขาย', 'พนักงานโหลด', 'พนักงานโกย'];

// แผนกมาตรฐาน + แผนกที่พิมพ์ไว้กับพนักงานคนใดก็ได้ (เหมือนที่หน้าพนักงานแสดง)
export const departmentsOf = (employees = []) =>
  [...new Set([...DEPTS, ...employees.map((e) => e.department).filter(Boolean)])];

// ชื่อที่แสดงในตัวเลือก: ชื่อเล่น · ชื่อ-นามสกุล (ตัดคำนำหน้า)
export const staffLabel = (e) =>
  `${e.nickname} · ${e.full_name.replace(/^(นาย|นางสาว|นาง|คุณ)\s*/, '')}`;

// พนักงานในแผนก (หรือทุกแผนกถ้า dept ว่าง) เรียงตามลำดับในหน้าพนักงาน
export const staffIn = (employees = [], dept = '') =>
  employees.filter((e) => !dept || e.department === dept);
