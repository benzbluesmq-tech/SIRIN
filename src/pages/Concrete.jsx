import { Banner } from '../ui.jsx';
import Leave from './Leave.jsx';
import { divisionOfDept } from '../lib/division.js';

// วันทำงาน / ลา >> คอนกรีต: สถิติอยู่บนสุด ต่อด้วยบันทึกการลา
export default function Concrete({ employees = [], version }) {
  const staff = employees.filter((e) => divisionOfDept(e.department) === 'concrete' && e.active);
  return (
    <>
      <Banner kicker="คอนกรีต" title="คอนกรีต" stats={[['พนักงานคอนกรีต', staff.length]]} />

      <Leave employees={employees} version={version} division="concrete" embedded />
    </>
  );
}
