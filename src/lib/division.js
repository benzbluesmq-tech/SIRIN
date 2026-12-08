// ส่วนงาน: พนักงานขาย = หน้าร้าน, แผนกอื่นทั้งหมด = คอนกรีต (ปรับกติกาตรงนี้ที่เดียว)
export const divisionOfDept = (dept) => (dept === 'พนักงานขาย' ? 'shop' : 'concrete');
export const DIV_LABEL = { shop: 'หน้าร้าน', concrete: 'คอนกรีต' };
