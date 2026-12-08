import Employees from './Employees.jsx';

// พนักงาน >> คอนกรีต: จัดการคนขับ โหลด และโกย
export default function EmpConcrete(props) {
  return <Employees {...props} division="concrete" />;
}
