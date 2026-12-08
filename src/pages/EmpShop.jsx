import Employees from './Employees.jsx';

// พนักงาน >> หน้าร้าน: จัดการพนักงานขายเท่านั้น
export default function EmpShop(props) {
  return <Employees {...props} division="shop" />;
}
