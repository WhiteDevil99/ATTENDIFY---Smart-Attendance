import { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Users,
  Sparkles,
  FileSpreadsheet
} from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || 'https://attendify-smart-attendance.onrender.com').replace(/\/$/, '');

export default function MonthlyAnalytics({ token, companyId, user }) {
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [deptFilter, setDeptFilter] = useState('ALL');

  const fetchMonthlyReport = () => {
    setLoading(true);
    fetch(`${API_BASE}/api/analytics/monthly-report?month=${month}&company_id=${companyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        setReport(data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  useEffect(() => {
    fetchMonthlyReport();
  }, [month, companyId]);

  const exportCSV = () => {
    if (!report) return;
    if (report.is_company_wide) {
      const headers = ['Emp Code', 'Name', 'Department', 'Shift', 'Working Days', 'Present', 'Absent', 'Late', 'Half-Day', 'Regular Hrs', 'OT Hrs', 'Attendance %'];
      const rows = (report.employee_matrix || []).map((e) => [
        e.emp_code,
        `"${e.full_name}"`,
        `"${e.department}"`,
        `"${e.shift}"`,
        e.working_days,
        e.present_days,
        e.absent_days,
        e.late_days,
        e.half_days,
        e.regular_hours,
        e.overtime_hours,
        `${e.attendance_pct}%`
      ]);
      const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Company_Monthly_Report_${month}.csv`;
      a.click();
    } else {
      const headers = ['Date', 'Branch', 'Check In', 'Check Out', 'Method', 'Regular Hrs', 'OT Hrs', 'Status'];
      const rows = (report.personal_logs || []).map((l) => [
        l.date,
        `"${l.branch_name || 'Head Office'}"`,
        l.check_in,
        l.check_out || 'Active',
        l.method,
        l.worked_hours,
        l.overtime_hours,
        l.status
      ]);
      const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `My_Monthly_Attendance_${user.emp_code || 'Staff'}_${month}.csv`;
      a.click();
    }
  };

  if (loading && !report) {
    return (
      <div className="hud-card" style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
        Loading Monthly Telemetry &amp; Analytics...
      </div>
    );
  }

  const summary = report?.summary || {};
  const dailyChart = report?.daily_chart || [];
  const deptChart = report?.department_chart || [];
  const maxDailyPresent = Math.max(...dailyChart.map((d) => d.present), 1);

  const filteredMatrix = (report?.employee_matrix || []).filter(
    (emp) => deptFilter === 'ALL' || emp.department === deptFilter
  );

  const mySummary = !report?.is_company_wide && report?.employee_matrix?.[0] ? report.employee_matrix[0] : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Control Bar */}
      <div className="hud-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} color="#38bdf8" />
            <h3 style={{ margin: 0, color: '#f8fafc' }}>
              {report?.is_company_wide ? 'Company Monthly Executive Report & Charts' : `My Monthly Attendance Report (${user.name})`}
            </h3>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
            {report?.company?.company_name || 'ATTENDIFY'} • Month: <strong>{month}</strong> • Working Days: <strong>{summary.working_days || 0}</strong> (Offs: {summary.company_offs || 0})
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#0f172a', padding: '0.4rem 0.7rem', borderRadius: '8px', border: '1px solid #334155' }}>
            <Calendar size={15} color="#38bdf8" />
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              style={{ background: 'transparent', border: 'none', color: '#f8fafc', fontSize: '0.85rem', outline: 'none' }}
            />
          </div>

          <button className="btn-primary" onClick={exportCSV} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Download size={15} /> Export CSV Report
          </button>
        </div>
      </div>

      {/* KPI Telemetry Cards */}
      <div className="metrics-grid">
        <div className="hud-card hud-glow-cyan">
          <div className="metric-header">
            <span style={{ color: '#94a3b8' }}>{report?.is_company_wide ? 'Attendance Efficiency' : 'My Attendance Score'}</span>
            <TrendingUp size={18} color="#38bdf8" />
          </div>
          <div className="metric-value" style={{ color: '#38bdf8' }}>
            {report?.is_company_wide ? `${summary.overall_attendance_rate || 0}%` : `${mySummary?.attendance_pct || 0}%`}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
            {report?.is_company_wide
              ? `${summary.total_present_logs || 0} total check-ins across ${summary.total_staff || 0} staff`
              : `${mySummary?.present_days || 0} Present / ${mySummary?.working_days || 0} Working Days`}
          </div>
        </div>

        <div className="hud-card hud-glow-green">
          <div className="metric-header">
            <span style={{ color: '#94a3b8' }}>Regular Worked Hours</span>
            <CheckCircle2 size={18} color="#4ade80" />
          </div>
          <div className="metric-value" style={{ color: '#4ade80' }}>
            {report?.is_company_wide ? `${summary.total_regular_hours || 0}h` : `${mySummary?.regular_hours || 0}h`}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
            Shift-verified standard duty hours
          </div>
        </div>

        <div className="hud-card hud-glow-amber">
          <div className="metric-header">
            <span style={{ color: '#94a3b8' }}>Overtime (OT) Hours</span>
            <Clock size={18} color="#facc15" />
          </div>
          <div className="metric-value" style={{ color: '#facc15' }}>
            {report?.is_company_wide ? `${summary.total_overtime_hours || 0}h` : `${mySummary?.overtime_hours || 0}h`}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
            Extra hours beyond 8h daily shift
          </div>
        </div>

        <div className="hud-card hud-glow-red">
          <div className="metric-header">
            <span style={{ color: '#94a3b8' }}>Late Arrivals</span>
            <AlertTriangle size={18} color="#f87171" />
          </div>
          <div className="metric-value" style={{ color: '#f87171' }}>
            {report?.is_company_wide ? (summary.total_late_logs || 0) : (mySummary?.late_days || 0)}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '4px' }}>
            After +15 min shift grace window
          </div>
        </div>
      </div>

      {/* Visual Telemetry Charts Row */}
      <div style={{ display: 'grid', gridTemplateColumns: report?.is_company_wide ? '2fr 1fr' : '1fr', gap: '1.25rem' }}>
        {/* Daily Attendance Bar Telemetry Chart */}
        <div className="hud-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <BarChart3 size={18} color="#38bdf8" />
              <h4 style={{ margin: 0, color: '#f8fafc' }}>Daily Attendance &amp; Punctuality Telemetry ({month})</h4>
            </div>
            <div style={{ display: 'flex', gap: '12px', fontSize: '0.75rem', color: '#94a3b8' }}>
              <span><strong style={{ color: '#38bdf8' }}>■</strong> On-Time</span>
              <span><strong style={{ color: '#f59e0b' }}>■</strong> Late</span>
              <span><strong style={{ color: '#475569' }}>■</strong> Off</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '4px', height: '160px', padding: '0.5rem 0', borderBottom: '1px solid #1e293b', overflowX: 'auto' }}>
            {dailyChart.map((d) => {
              const onTimeCount = Math.max(d.present - d.late, 0);
              const onTimePct = d.is_off ? 15 : Math.round((onTimeCount / maxDailyPresent) * 100);
              const latePct = d.is_off ? 0 : Math.round((d.late / maxDailyPresent) * 100);

              return (
                <div
                  key={d.date}
                  title={`${d.date}: ${d.is_off ? 'Company Off' : `${d.present} Present (${d.late} Late)`}`}
                  style={{ flex: 1, minWidth: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', height: '100%', justifyContent: 'flex-end' }}
                >
                  <div style={{ width: '100%', maxWidth: '18px', display: 'flex', flexDirection: 'column-reverse', borderRadius: '4px 4px 0 0', overflow: 'hidden' }}>
                    {d.is_off ? (
                      <div style={{ height: '18px', background: '#334155', opacity: 0.6 }} />
                    ) : (
                      <>
                        {onTimePct > 0 && <div style={{ height: `${Math.max(onTimePct * 1.2, 6)}px`, background: 'linear-gradient(180deg, #38bdf8, #0284c7)' }} />}
                        {latePct > 0 && <div style={{ height: `${Math.max(latePct * 1.2, 6)}px`, background: '#f59e0b' }} />}
                      </>
                    )}
                  </div>
                  <span style={{ fontSize: '0.65rem', color: d.is_off ? '#64748b' : '#94a3b8', marginTop: '4px' }}>{d.day}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Department Performance Bars (Company-Wide View) */}
        {report?.is_company_wide && (
          <div className="hud-card">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem' }}>
              <Users size={18} color="#4ade80" />
              <h4 style={{ margin: 0, color: '#f8fafc' }}>Department Attendance &amp; OT</h4>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {deptChart.length > 0 ? deptChart.map((dept) => {
                const maxPossible = Math.max(dept.headcount * (summary.working_days || 1), 1);
                const pct = Math.min(Math.round((dept.present_days / maxPossible) * 100), 100);
                return (
                  <div key={dept.department}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '4px' }}>
                      <span style={{ color: '#e2e8f0', fontWeight: 600 }}>{dept.department} ({dept.headcount})</span>
                      <span style={{ color: '#38bdf8' }}>{pct}% • OT: {dept.ot_hours}h</span>
                    </div>
                    <div style={{ width: '100%', height: '8px', background: '#0f172a', borderRadius: '99px', overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #38bdf8, #4ade80)', borderRadius: '99px' }} />
                    </div>
                  </div>
                );
              }) : (
                <p style={{ color: '#64748b', fontSize: '0.82rem' }}>No department data for this month.</p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Detailed Monthly Table: Company Matrix OR Employee Daily Logs */}
      {report?.is_company_wide ? (
        <div className="hud-card table-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileSpreadsheet size={18} color="#38bdf8" />
              <h3 style={{ margin: 0, color: '#f8fafc' }}>Complete Company Employee Monthly Summary ({month})</h3>
            </div>

            <select
              className="filter-select"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {deptChart.map((d) => (
                <option key={d.department} value={d.department}>{d.department}</option>
              ))}
            </select>
          </div>

          <table>
            <thead>
              <tr>
                <th>Emp ID</th>
                <th>Employee</th>
                <th>Department</th>
                <th>Present / Working</th>
                <th>Absent</th>
                <th>Late</th>
                <th>Regular Hrs</th>
                <th>OT Hrs</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatrix.length > 0 ? filteredMatrix.map((emp) => (
                <tr key={emp.emp_id}>
                  <td><strong style={{ color: '#38bdf8' }}>{emp.emp_code}</strong></td>
                  <td>
                    <strong>{emp.full_name}</strong>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>{emp.designation}</div>
                  </td>
                  <td>{emp.department}</td>
                  <td><strong>{emp.present_days}</strong> / {emp.working_days}</td>
                  <td style={{ color: emp.absent_days > 0 ? '#f87171' : '#94a3b8' }}>{emp.absent_days}</td>
                  <td style={{ color: emp.late_days > 0 ? '#facc15' : '#94a3b8' }}>{emp.late_days}</td>
                  <td>{emp.regular_hours}h</td>
                  <td style={{ color: '#4ade80', fontWeight: 600 }}>{emp.overtime_hours}h</td>
                  <td>
                    <span className={`badge ${emp.attendance_pct >= 85 ? 'present' : emp.attendance_pct >= 60 ? 'late' : 'absent'}`}>
                      {emp.attendance_pct}%
                    </span>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', color: '#94a3b8' }}>No employee records found for {month}.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="hud-card table-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem' }}>
            <FileSpreadsheet size={18} color="#38bdf8" />
            <h3 style={{ margin: 0, color: '#f8fafc' }}>My Daily Check-In &amp; Overtime Register ({month})</h3>
          </div>
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Branch</th>
                <th>Check In</th>
                <th>Check Out</th>
                <th>Method</th>
                <th>Regular Hrs</th>
                <th>OT Hrs</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(report?.personal_logs || []).length > 0 ? report.personal_logs.map((log) => (
                <tr key={log.id}>
                  <td><strong>{log.date}</strong></td>
                  <td>{log.branch_name || 'Head Office'}</td>
                  <td>{log.check_in}</td>
                  <td>{log.check_out || 'Active'}</td>
                  <td><span className="method-tag">{log.method}</span></td>
                  <td>{log.worked_hours}h</td>
                  <td style={{ color: '#4ade80', fontWeight: 600 }}>{log.overtime_hours}h</td>
                  <td>
                    <span className={`badge ${log.status === 'Half-Day' ? 'pending' : log.status.toLowerCase()}`}>
                      {log.status}
                    </span>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', color: '#94a3b8' }}>
                    No attendance logs recorded for {month}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}