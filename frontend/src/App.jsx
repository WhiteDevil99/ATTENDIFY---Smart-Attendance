import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  QrCode,
  CalendarOff,
  IndianRupee,
  BarChart3,
  UserCheck,
  UserX,
  Clock,
  ShieldCheck,
  LogOut,
  Megaphone,
  Trash2,
  KeyRound,
  BellRing,
  Building2
} from 'lucide-react';
import Login from './components/Login';
import Employees from './components/Employees';
import Attendance from './components/Attendance';
import Leaves from './components/Leaves';
import PayrollAndOffs from './components/PayrollAndOffs';
import Reports from './components/Reports';
import AlertsCenter from './components/AlertsCenter';
import SuperAdminHub from './components/SuperAdminHub';
import './App.css';

const API_BASE = (import.meta.env.VITE_API_URL || 'https://attendify-smart-attendance.onrender.com').replace(/\/$/, '');

// Safety net: automatically redirect any leftover localhost/127.0.0.1 API calls in child components to live Render backend
if (typeof window !== 'undefined' && !window.__attendifyFetchPatched) {
  window.__attendifyFetchPatched = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init) => {
    if (typeof input === 'string') {
      input = input
        .replace(/^http:\/\/127\.0\.0\.1:8000/, API_BASE)
        .replace(/^http:\/\/localhost:8000/, API_BASE);
    }
    return originalFetch(input, init);
  };
}

function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('attendify_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('attendify_token'));
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboardData, setDashboardData] = useState(null);

  // Multi-Company Switcher (For Super Admin)
  const [companiesList, setCompaniesList] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState(() => {
    const saved = localStorage.getItem('attendify_user');
    const parsed = saved ? JSON.parse(saved) : null;
    return parsed?.company_id || 1;
  });

  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  const handleLogout = () => {
    localStorage.removeItem('attendify_token');
    localStorage.removeItem('attendify_user');
    setUser(null);
    setToken(null);
    setDashboardData(null);
    setActiveTab('dashboard');
  };

  const handleChangeMyPassword = async () => {
    const oldPassword = window.prompt('Enter your CURRENT Password:');
    if (!oldPassword) return;
    const newPassword = window.prompt('Enter your NEW Password (min 4 characters):');
    if (!newPassword) return;

    const res = await fetch(`${API_BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ old_password: oldPassword, new_password: newPassword })
    });
    const data = await res.json();
    alert(res.ok ? data.message : (data.detail || 'Could not change password'));
  };

  const loadCompaniesForSuperAdmin = () => {
    if (!token || !user || user.role !== 'SuperAdmin') return;
    fetch(`${API_BASE}/api/superadmin/companies`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setCompaniesList(data);
          if (!selectedCompanyId || selectedCompanyId === 0) {
            setSelectedCompanyId(data[0].id);
          }
        }
      })
      .catch((err) => console.error(err));
  };

  const effectiveCompanyId = user?.role === 'SuperAdmin' ? (selectedCompanyId || 1) : (user?.company_id || 1);

  const fetchDashboardSummary = () => {
    if (!token) return;
    fetch(`${API_BASE}/api/dashboard/summary?company_id=${effectiveCompanyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => {
        if (res.status === 401) {
          handleLogout();
          throw new Error('Unauthorized');
        }
        return res.json();
      })
      .then((data) => {
        setDashboardData(data);
        if (user && data.latest_permissions && user.role !== 'SuperAdmin') {
          const updated = {
            ...user,
            name: data.latest_name || user.name,
            department: data.latest_department || user.department,
            role: data.viewer_role || user.role,
            permissions: data.latest_permissions
          };
          if (JSON.stringify(updated) !== JSON.stringify(user)) {
            localStorage.setItem('attendify_user', JSON.stringify(updated));
            setUser(updated);
          }
        }
      })
      .catch((err) => console.error(err));
  };

  useEffect(() => {
    loadCompaniesForSuperAdmin();
  }, [token, user?.role]);

  useEffect(() => {
    fetchDashboardSummary();
  }, [token, effectiveCompanyId]);

  const handlePostNotice = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE}/api/notices?company_id=${effectiveCompanyId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title: noticeTitle, message: noticeMsg })
    });
    if (res.ok) {
      setNoticeTitle('');
      setNoticeMsg('');
      fetchDashboardSummary();
    }
  };

  const handleDeleteNotice = async (id) => {
    await fetch(`${API_BASE}/api/notices/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    fetchDashboardSummary();
  };

  if (!user || !token) {
    return (
      <Login
        onLoginSuccess={(loggedInUser, accessToken) => {
          setUser(loggedInUser);
          setToken(accessToken);
          setSelectedCompanyId(loggedInUser.company_id || 1);
          if (loggedInUser.role === 'SuperAdmin') {
            setActiveTab('superadmin');
          }
        }}
      />
    );
  }

  const perms = user.permissions || {};
  const isSuperAdmin = user.role === 'SuperAdmin';
  const isAdmin = isSuperAdmin || user.role === 'Admin';

  const canViewEmployees = isAdmin || Boolean(perms.view_employees || perms.manage_departments);
  const canManagePayroll = isAdmin || Boolean(perms.manage_payroll);
  const canManageAlerts = isAdmin || Boolean(perms.manage_alerts);
  const canViewAllReports = isAdmin || Boolean(perms.view_all_reports);

  const activeCompanyObj = dashboardData?.company;

  const pageTitles = {
    superadmin: {
      title: 'Super Admin SaaS Command Center',
      sub: 'Onboard companies with GST details, provision Company Admins, manage branches & override attendance'
    },
    dashboard: {
      title: activeCompanyObj ? activeCompanyObj.company_name : `Welcome back, ${user.name.split(' ')[0]}`,
      sub: activeCompanyObj
        ? `GSTIN: ${activeCompanyObj.gst_number} • ${activeCompanyObj.city}, ${activeCompanyObj.state}`
        : 'Workforce Overview'
    },
    employees: {
      title: 'Employee, Credential & Custom Permission Matrix',
      sub: 'Admin decides exact system access permissions & initial passwords for every employee'
    },
    attendance: {
      title: 'Live Camera QR, Selfie & Attendance Engine',
      sub: 'Branch QR scanner, live selfie proof & attendance logs'
    },
    leaves: {
      title: 'Leave Management',
      sub: (isAdmin || perms.approve_leaves) ? 'Review and approve employee leave requests' : 'Apply for leave and track approval status'
    },
    payroll: {
      title: 'Payroll, Advances & Company Offs',
      sub: 'Manual staff advances, Statutory ON/OFF mode, Auto-Sunday offs & GPS settings'
    },
    reports: {
      title: 'GST Company Pay Slips & Compliance Reports',
      sub: 'Official company-branded pay slips, WhatsApp share & Excel export'
    },
    alerts: {
      title: 'Automated WhatsApp & Email Alert Center',
      sub: 'Late arrival triggers, leave approval alerts & daily executive attendance summary'
    }
  };

  const companyQuerySuffix = `company_id=${effectiveCompanyId}`;

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">
          <ShieldCheck size={30} color="#38bdf8" />
          <div>
            <h2>ATTENDIFY</h2>
            <span>{isSuperAdmin ? 'SaaS Super Admin' : 'Enterprise HRMS'}</span>
          </div>
        </div>

        <ul className="nav-list">
          {isSuperAdmin && (
            <li className={`nav-item ${activeTab === 'superadmin' ? 'active' : ''}`} onClick={() => setActiveTab('superadmin')}>
              <Building2 size={18} color="#facc15" /> Super Admin Hub
            </li>
          )}

          <li className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
            <LayoutDashboard size={18} /> Dashboard
          </li>

          {canViewEmployees && (
            <li className={`nav-item ${activeTab === 'employees' ? 'active' : ''}`} onClick={() => setActiveTab('employees')}>
              <Users size={18} /> Employees &amp; Access
            </li>
          )}

          <li className={`nav-item ${activeTab === 'attendance' ? 'active' : ''}`} onClick={() => setActiveTab('attendance')}>
            <QrCode size={18} /> Camera QR &amp; Time
          </li>

          <li className={`nav-item ${activeTab === 'leaves' ? 'active' : ''}`} onClick={() => setActiveTab('leaves')}>
            <CalendarOff size={18} /> Leaves
          </li>

          {canManagePayroll && (
            <li className={`nav-item ${activeTab === 'payroll' ? 'active' : ''}`} onClick={() => setActiveTab('payroll')}>
              <IndianRupee size={18} /> Payroll &amp; Advances
            </li>
          )}

          <li className={`nav-item ${activeTab === 'reports' ? 'active' : ''}`} onClick={() => setActiveTab('reports')}>
            <BarChart3 size={18} /> {canViewAllReports ? 'Pay Slips & Reports' : 'My Pay Slip'}
          </li>

          {canManageAlerts && (
            <li className={`nav-item ${activeTab === 'alerts' ? 'active' : ''}`} onClick={() => setActiveTab('alerts')}>
              <BellRing size={18} /> Alerts &amp; Summary
            </li>
          )}
        </ul>

        <div className="user-footer">
          <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{user.name}</div>
          <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
            {activeCompanyObj ? activeCompanyObj.company_name : user.department}
          </div>
          <span className="role-pill">{user.role}</span>

          <button
            className="logout-btn"
            style={{ background: '#1e293b', border: '1px solid #334155', marginBottom: '6px' }}
            onClick={handleChangeMyPassword}
          >
            <KeyRound size={14} /> Change Password
          </button>

          <button className="logout-btn" onClick={handleLogout}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div>
            <h1>{pageTitles[activeTab]?.title}</h1>
            <p style={{ color: '#64748b', fontSize: '0.9rem' }}>{pageTitles[activeTab]?.sub}</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {isSuperAdmin && companiesList.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#fffbeb', padding: '0.4rem 0.75rem', borderRadius: '10px', border: '1px solid #fcd34d' }}>
                <Building2 size={16} color="#b45309" />
                <select
                  className="filter-select"
                  style={{ padding: '0.3rem 0.5rem', fontSize: '0.82rem', fontWeight: 700 }}
                  value={effectiveCompanyId}
                  onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
                >
                  {companiesList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.company_name} ({c.company_code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="status-pill">
              <span className={`dot ${dashboardData?.is_company_off ? 'offline' : 'online'}`}></span>
              {dashboardData ? dashboardData.company_status : 'Session Active'}
            </div>
          </div>
        </header>

        {activeTab === 'superadmin' && isSuperAdmin && (
          <SuperAdminHub
            token={token}
            activeCompanyId={effectiveCompanyId}
            onCompanyCreatedOrSwitched={(cid) => {
              setSelectedCompanyId(cid);
              loadCompaniesForSuperAdmin();
              fetchDashboardSummary();
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <>
            <section className="metrics-grid">
              <div className="card">
                <div className="metric-header">
                  <span>Total Employees</span>
                  <Users size={20} color="#2563eb" />
                </div>
                <div className="metric-value">{dashboardData ? dashboardData.metrics.total_employees : '--'}</div>
              </div>

              <div className="card">
                <div className="metric-header">
                  <span>Present Today</span>
                  <UserCheck size={20} color="#16a34a" />
                </div>
                <div className="metric-value">{dashboardData ? dashboardData.metrics.present_today : '--'}</div>
              </div>

              <div className="card">
                <div className="metric-header">
                  <span>Absent Today</span>
                  <UserX size={20} color="#dc2626" />
                </div>
                <div className="metric-value">{dashboardData ? dashboardData.metrics.absent_today : '--'}</div>
              </div>

              <div className="card">
                <div className="metric-header">
                  <span>{user.role === 'Employee' ? 'My Leave Balance' : 'On Leave Today'}</span>
                  <Clock size={20} color="#d97706" />
                </div>
                {user.role === 'Employee' && dashboardData ? (
                  <div style={{ fontSize: '1rem', fontWeight: 700, marginTop: '6px' }}>
                    CL: {dashboardData.leave_balances.cl} | SL: {dashboardData.leave_balances.sl} | EL: {dashboardData.leave_balances.el}
                  </div>
                ) : (
                  <div className="metric-value">{dashboardData ? dashboardData.metrics.on_leave : '--'}</div>
                )}
              </div>
            </section>

            {/* Company Notice Board */}
            <section className="card" style={{ marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
                <Megaphone size={19} color="#2563eb" />
                <h3>Company Notice Board</h3>
              </div>

              {canManageAlerts && (
                <form onSubmit={handlePostNotice} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                  <input type="text" className="filter-select" placeholder="Notice Title" value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} required />
                  <input type="text" className="filter-select" style={{ flex: 1, minWidth: '220px' }} placeholder="Announcement message for all staff..." value={noticeMsg} onChange={(e) => setNoticeMsg(e.target.value)} required />
                  <button type="submit" className="btn-primary">Post Notice</button>
                </form>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {dashboardData?.notices?.map((n) => (
                  <div key={n.id} style={{ background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '10px', border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{n.title}</strong> — <span style={{ color: '#475569' }}>{n.message}</span>
                      <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: '2px' }}>Posted by {n.posted_by} • {n.posted_at}</div>
                    </div>
                    {canManageAlerts && (
                      <button className="icon-delete-btn" onClick={() => handleDeleteNotice(n.id)}><Trash2 size={13} /></button>
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="card table-card">
              <h3>Today&apos;s Live Attendance &amp; Overtime Feed</h3>
              <table>
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Department</th>
                    <th>Method</th>
                    <th>Time, Regular &amp; OT Hours</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboardData && dashboardData.recent_activity.length > 0 ? (
                    dashboardData.recent_activity.map((item) => (
                      <tr key={item.id}>
                        <td><strong>{item.name}</strong></td>
                        <td>{item.department}</td>
                        <td><span className="method-tag">{item.method}</span></td>
                        <td>{item.time}</td>
                        <td><span className={`badge ${item.status === 'Half-Day' ? 'pending' : item.status.toLowerCase()}`}>{item.status}</span></td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', color: '#64748b' }}>
                        No attendance marked yet today.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>
          </>
        )}

        {activeTab === 'employees' && canViewEmployees && (
          <Employees
            key={`emp-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            userRole={isSuperAdmin ? 'Admin' : user.role}
            userPermissions={perms}
            onEmployeeChange={fetchDashboardSummary}
          />
        )}

        {activeTab === 'attendance' && (
          <Attendance
            key={`att-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
            onAttendanceUpdate={fetchDashboardSummary}
          />
        )}

        {activeTab === 'leaves' && (
          <Leaves
            key={`lv-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
            onLeaveUpdate={fetchDashboardSummary}
          />
        )}

        {activeTab === 'payroll' && canManagePayroll && (
          <PayrollAndOffs
            key={`pay-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            onUpdate={fetchDashboardSummary}
          />
        )}

        {activeTab === 'reports' && (
          <Reports
            key={`rep-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
          />
        )}

        {activeTab === 'alerts' && canManageAlerts && (
          <AlertsCenter
            key={`alr-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
          />
        )}
      </main>
    </div>
  );
}

export default App;