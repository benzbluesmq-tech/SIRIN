import { Banner, Table } from '../ui.jsx';
import Leave from './Leave.jsx';

// วันทำงาน / ลา >> หน้าร้าน: สถิติอยู่บนสุด ต่อด้วยบันทึกการลาและรายชื่อพนักงานขาย
export default function Shop({ employees = [], version }) {
  const sales = employees.filter((e) => e.department === 'พนักงานขาย');
  return (
    <>
      <Banner kicker="หน้าร้าน" title="หน้าร้าน"
        stats={[['พนักงานขาย', sales.length], ['ทำงานอยู่', sales.filter((e) => e.active).length]]} />

      <Leave employees={employees} version={version} division="shop" embedded />

      <Table head={['ชื่อเล่น', 'ชื่อ-นามสกุล', 'ค่าแรง', 'สถานะ']} empty="ยังไม่มีพนักงานขาย"
        foot={[`รวม ${sales.length} คน`, '', '', '']}>
        {sales.map((e) => (
          <tr key={e.id} style={e.active ? null : { opacity: 0.55 }}>
            <td style={{ fontWeight: 600 }}>{e.nickname}</td>
            <td style={{ minWidth: 180 }}>{e.full_name}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{e.monthly_wage != null ? `${e.monthly_wage}/เดือน` : e.daily_wage != null ? `${e.daily_wage}/วัน` : '—'}</td>
            <td style={{ whiteSpace: 'nowrap' }}>{e.active ? 'ทำงานอยู่' : 'ปิดใช้งาน'}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}
