import { useEffect, useState } from 'react';
import { Download, Printer, FileSpreadsheet, ReceiptText, MessageCircle } from 'lucide-react';

export default function Reports({ token, companyId, user }) {
  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);
  const [payrollData, setPayrollData] = useState(null);
  const [registerRows, setRegisterRows] = useState([]);
  const [selectedSlip, setSelectedSlip] = useState(null);

  const isStaffManager =
    user.role === 'SuperAdmin' ||
    user.role === 'Admin' ||
    Boolean(user.permissions?.view_all_reports);
  const isStatutory = payrollData?.statutory_enabled ?? true;
  const activeCompany = payrollData?.company;

  useEffect(() => {
    const cidParam = companyId ? `&company_id=${companyId}` : '';

    fetch(`http://127.0.0.1:8000/api/payroll/summary?month=${selectedMonth}${cidParam}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        setPayrollData(data);
        if (data?.employees?.length > 0) {
          setSelectedSlip(data.employees[0]);
        } else {
          setSelectedSlip(null);
        }
      });

    if (isStaffManager) {
      fetch(`http://127.0.0.1:8000/api/reports/attendance-register?month=${selectedMonth}${cidParam}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) setRegisterRows(data);
        });
    }
  }, [token, companyId, selectedMonth]);

  const exportCompletePayrollCsv = () => {
    if (!payrollData?.employees?.length) return;
    const compName = activeCompany?.company_name || 'ATTENDIFY';
    const gstNo = activeCompany?.gst_number || '';

    const headers = isStatutory
      ? [
          'Company', 'GSTIN', 'Month', 'Emp ID', 'Employee Name', 'Department', 'Designation',
          'Base Monthly Salary (INR)', 'Company ON Days', 'Company OFF Days',
          'Present ON Days', 'Paid Leaves', 'Regular ON Hours', 'Overtime Hours',
          'Basic Earned (INR)', 'HRA Earned (INR)', 'Special Allowance (INR)', 'Overtime Pay (INR)',
          'Gross Earned (INR)', 'EPF 12% (INR)', 'ESIC 0.75% (INR)', 'Prof. Tax (INR)',
          'Advance Deduction (INR)', 'Net In-Hand Salary (INR)'
        ]
      : [
          'Company', 'GSTIN', 'Month', 'Emp ID', 'Employee Name', 'Department', 'Designation',
          'Base Monthly Salary (INR)', 'Hourly Rate (INR)', 'Company ON Days', 'Company OFF Days',
          'Present ON Days', 'Paid Leaves', 'Regular ON Hours', 'Overtime Hours',
          'Regular Hours Pay (INR)', 'Overtime Pay (INR)', 'Gross Earned (INR)',
          'Advance Deduction (INR)', 'Net In-Hand Salary (INR)'
        ];

    const rows = payrollData.employees.map((e) =>
      isStatutory
        ? [
            `"${compName}"`, `"${gstNo}"`, selectedMonth, e.emp_code, `"${e.full_name}"`, `"${e.department}"`, `"${e.designation}"`,
            e.monthly_salary, e.company_on_days, e.company_off_days,
            e.days_present_on, e.paid_leave_days, e.total_on_hours, e.total_ot_hours,
            e.basic_earned, e.hra_earned, e.special_allowance, e.ot_pay,
            e.gross_earned, e.epf_employee, e.esic_employee, e.professional_tax,
            e.advance_deduction, e.net_payable_salary
          ]
        : [
            `"${compName}"`, `"${gstNo}"`, selectedMonth, e.emp_code, `"${e.full_name}"`, `"${e.department}"`, `"${e.designation}"`,
            e.monthly_salary, e.hourly_rate, e.company_on_days, e.company_off_days,
            e.days_present_on, e.paid_leave_days, e.total_on_hours, e.total_ot_hours,
            e.base_earned, e.ot_pay, e.gross_earned,
            e.advance_deduction, e.net_payable_salary
          ]
    );

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `${compName.replace(/\s+/g, '_')}_Payroll_${selectedMonth}.csv`;
    link.click();
  };

  const exportAttendanceRegisterCsv = () => {
    if (!registerRows.length) return;
    const compName = activeCompany?.company_name || 'ATTENDIFY';
    const headers = [
      'Company', 'Date', 'Branch / Location', 'Emp ID', 'Employee Name', 'Department', 'Designation',
      'Shift', 'Day Status', 'Check In', 'Check Out', 'Regular Hours',
      'Overtime Hours', 'Verification Method', 'Attendance Status'
    ];
    const rows = registerRows.map((r) => [
      `"${compName}"`, r.date, `"${r.branch_name || 'Head Office'}"`, r.emp_code, `"${r.full_name}"`, `"${r.department}"`, `"${r.designation || ''}"`,
      `"${r.shift || ''}"`, r.is_company_off ? 'Company OFF' : 'Company ON',
      `"${r.check_in}"`, `"${r.check_out || 'Active'}"`, r.worked_hours,
      r.overtime_hours, `"${r.method}"`, r.status
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `${compName.replace(/\s+/g, '_')}_Attendance_${selectedMonth}.csv`;
    link.click();
  };

  const sendSlipOnWhatsApp = (slip) => {
    const cleanPhone = (slip.phone || '').replace(/\D/g, '');
    const compTitle = activeCompany?.company_name || 'ATTENDIFY';
    const deductionLine = isStatutory
      ? `Deductions (EPF+ESIC+PT+Adv): -₹${(slip.total_statutory_deduction + slip.advance_deduction).toLocaleString('en-IN')}\n`
      : `Advance Debit: -₹${slip.advance_deduction.toLocaleString('en-IN')}\n`;

    const text =
      `*${compTitle} — Pay Slip (${selectedMonth})*\n` +
      (activeCompany?.gst_number ? `GSTIN: ${activeCompany.gst_number}\n` : '') +
      `Employee: ${slip.full_name} (${slip.emp_code})\n` +
      `Present: ${slip.days_present_on} Days (${slip.total_on_hours}h ON + ${slip.total_ot_hours}h OT)\n` +
      `Gross Earned: ₹${slip.gross_earned.toLocaleString('en-IN')}\n` +
      deductionLine +
      `*Net In-Hand Payable: ₹${slip.net_payable_salary.toLocaleString('en-IN')}*`;
    const url = cleanPhone
      ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  return (
    <div>
      {/* Export Control Bar */}
      <div className="toolbar-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: 600 }}>Report Month:</label>
          <input
            type="month"
            className="filter-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          />
        </div>

        {isStaffManager && (
          <>
            <button className="btn-primary" style={{ background: '#16a34a' }} onClick={exportCompletePayrollCsv}>
              <FileSpreadsheet size={16} /> Export {isStatutory ? 'Statutory' : 'Direct Hours'} Payroll (CSV)
            </button>

            <button className="btn-primary" onClick={exportAttendanceRegisterCsv}>
              <Download size={16} /> Export Full Attendance Register (CSV)
            </button>
          </>
        )}
      </div>

      {/* Company & GST Branded Pay Slip Generator */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ReceiptText size={20} color="#2563eb" />
            <h3>
              {isStatutory
                ? `Official Statutory Pay Slip (${selectedMonth})`
                : `Official Direct Hours & Days Pay Slip (${selectedMonth})`}
            </h3>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            {payrollData?.employees?.length > 1 && (
              <select
                className="filter-select"
                value={selectedSlip?.emp_code || ''}
                onChange={(e) => {
                  const found = payrollData.employees.find((x) => x.emp_code === e.target.value);
                  setSelectedSlip(found || null);
                }}
              >
                {payrollData.employees.map((e) => (
                  <option key={e.emp_code} value={e.emp_code}>
                    {e.emp_code} — {e.full_name}
                  </option>
                ))}
              </select>
            )}

            {selectedSlip && (
              <button className="btn-primary" style={{ background: '#16a34a' }} onClick={() => sendSlipOnWhatsApp(selectedSlip)}>
                <MessageCircle size={15} /> Send Slip on WhatsApp
              </button>
            )}

            <button className="demo-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '0.5rem 0.85rem' }} onClick={() => window.print()}>
              <Printer size={15} /> Print / Save PDF
            </button>
          </div>
        </div>

        {selectedSlip ? (
          <div style={{ border: '1.5px solid #cbd5e1', borderRadius: '12px', padding: '1.4rem', background: '#ffffff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #0f172a', paddingBottom: '0.85rem', marginBottom: '1rem', flexWrap: 'wrap', gap: '10px' }}>
              <div>
                <h2 style={{ fontSize: '1.28rem', fontWeight: 800, color: '#0f172a' }}>
                  {activeCompany?.company_name || 'ATTENDIFY ENTERPRISE HRMS'}
                </h2>
                <div style={{ fontSize: '0.8rem', color: '#1e3a8a', fontWeight: 700, marginTop: '2px' }}>
                  GSTIN: {activeCompany?.gst_number || 'N/A'}
                  {activeCompany?.pan_number ? `  |  PAN: ${activeCompany.pan_number}` : ''}
                </div>
                <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '2px' }}>
                  {activeCompany?.address
                    ? `${activeCompany.address}, ${activeCompany.city}, ${activeCompany.state}${activeCompany.pincode ? ` - ${activeCompany.pincode}` : ''}`
                    : 'Registered Corporate Office'}
                </div>
              </div>

              <div style={{ textAlign: 'right', fontSize: '0.82rem' }}>
                <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.9rem' }}>PAY SLIP — {selectedMonth}</div>
                <div><strong>Employee ID:</strong> {selectedSlip.emp_code}</div>
                <div><strong>Department:</strong> {selectedSlip.department}</div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '1rem', fontSize: '0.85rem', background: '#f8fafc', padding: '0.85rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div><strong>Employee Name:</strong> {selectedSlip.full_name}</div>
              <div><strong>Designation:</strong> {selectedSlip.designation}</div>
              <div><strong>Monthly Base Rate:</strong> ₹{selectedSlip.monthly_salary.toLocaleString('en-IN')}</div>
              <div><strong>Hourly Rate:</strong> ₹{selectedSlip.hourly_rate}/hr</div>
              <div><strong>Company ON / OFF:</strong> {selectedSlip.company_on_days} ON / {selectedSlip.company_off_days} OFF</div>
              <div><strong>Present Days / Hours:</strong> {selectedSlip.days_present_on} Days ({selectedSlip.total_on_hours}h + {selectedSlip.total_ot_hours}h OT)</div>
            </div>

            {isStatutory ? (
              <table>
                <thead>
                  <tr>
                    <th>Earnings Breakdown</th>
                    <th>Amount (₹)</th>
                    <th>Statutory &amp; Advance Deductions</th>
                    <th>Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Basic Salary (50% of Earned Base)</td>
                    <td>₹{selectedSlip.basic_earned.toLocaleString('en-IN')}</td>
                    <td>Employee EPF Contribution (12%)</td>
                    <td style={{ color: '#dc2626' }}>- ₹{selectedSlip.epf_employee.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td>House Rent Allowance (HRA - 30%)</td>
                    <td>₹{selectedSlip.hra_earned.toLocaleString('en-IN')}</td>
                    <td>ESIC Contribution (0.75% if ≤ ₹21k)</td>
                    <td style={{ color: '#dc2626' }}>- ₹{selectedSlip.esic_employee.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td>Special Allowance (20%)</td>
                    <td>₹{selectedSlip.special_allowance.toLocaleString('en-IN')}</td>
                    <td>Professional Tax (PT)</td>
                    <td style={{ color: '#dc2626' }}>- ₹{selectedSlip.professional_tax.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td>Overtime Pay (+{selectedSlip.total_ot_hours} hrs)</td>
                    <td style={{ color: '#16a34a' }}>+ ₹{selectedSlip.ot_pay.toLocaleString('en-IN')}</td>
                    <td>Advance / Loan Recovery</td>
                    <td style={{ color: '#dc2626' }}>- ₹{selectedSlip.advance_deduction.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr style={{ background: '#e2e8f0', fontWeight: 700 }}>
                    <td>Gross Earned Salary</td>
                    <td>₹{selectedSlip.gross_earned.toLocaleString('en-IN')}</td>
                    <td>NET IN-HAND PAYABLE</td>
                    <td style={{ fontSize: '1.08rem', color: '#16a34a' }}>
                      ₹{selectedSlip.net_payable_salary.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Direct Hours &amp; Days Calculation</th>
                    <th>Details</th>
                    <th>Amount (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Regular Worked Hours Pay</td>
                    <td>{selectedSlip.total_on_hours} hrs @ ₹{selectedSlip.hourly_rate}/hr</td>
                    <td>₹{(selectedSlip.total_on_hours * selectedSlip.hourly_rate).toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td>Approved Paid Leaves</td>
                    <td>{selectedSlip.paid_leave_days} Days ({selectedSlip.paid_leave_days * 8} hrs)</td>
                    <td>₹{(selectedSlip.paid_leave_days * 8 * selectedSlip.hourly_rate).toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td>Overtime (OT) Hours Pay</td>
                    <td>+{selectedSlip.total_ot_hours} hrs @ ₹{selectedSlip.hourly_rate}/hr</td>
                    <td style={{ color: '#16a34a' }}>+ ₹{selectedSlip.ot_pay.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr>
                    <td>Staff Advance / Loan Debit</td>
                    <td>Deducted for {selectedMonth}</td>
                    <td style={{ color: '#dc2626' }}>- ₹{selectedSlip.advance_deduction.toLocaleString('en-IN')}</td>
                  </tr>
                  <tr style={{ background: '#e2e8f0', fontWeight: 700 }}>
                    <td>NET IN-HAND PAYABLE (Direct Mode)</td>
                    <td>No Statutory Deductions Applied</td>
                    <td style={{ fontSize: '1.08rem', color: '#16a34a' }}>
                      ₹{selectedSlip.net_payable_salary.toLocaleString('en-IN')}
                    </td>
                  </tr>
                </tbody>
              </table>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '1.5rem', paddingTop: '0.75rem', borderTop: '1px dashed #cbd5e1', fontSize: '0.75rem', color: '#64748b' }}>
              <span>Computer-generated Pay Slip • {activeCompany?.company_name || 'ATTENDIFY'}</span>
              <span>Authorized Signatory / HR Department</span>
            </div>
          </div>
        ) : (
          <p style={{ color: '#64748b' }}>No payroll record available for this month.</p>
        )}
      </div>

      {/* Complete Attendance Register Preview */}
      {isStaffManager && (
        <div className="card table-card">
          <h3>Monthly Attendance &amp; Hours Register ({registerRows.length} entries)</h3>
          <table>
            <thead>
              <tr>
                <th>Date &amp; Location</th>
                <th>Employee</th>
                <th>Day Type</th>
                <th>In → Out</th>
                <th>Regular</th>
                <th>Overtime</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {registerRows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <div>{r.date}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{r.branch_name || 'Head Office'}</div>
                  </td>
                  <td><strong>{r.full_name}</strong> ({r.emp_code})</td>
                  <td>{r.is_company_off ? 'Company OFF' : 'Company ON'}</td>
                  <td>{r.check_in} → {r.check_out || 'Active'}</td>
                  <td>{r.worked_hours}h</td>
                  <td>+{r.overtime_hours}h</td>
                  <td><span className={`badge ${r.status === 'Half-Day' ? 'pending' : r.status.toLowerCase()}`}>{r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}