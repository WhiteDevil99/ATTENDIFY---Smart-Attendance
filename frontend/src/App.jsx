// ============================================================================
// ATTENDIFY ENTERPRISE HRMS — MAIN 3D HUD COMMAND SHELL (App.jsx)
// Includes: Cinematic Post-Login Hologram Welcome Theme, 1-Phone Device ID,
//           3D Top Module Ribbon, 3D Tilt Cards & First-Page Live Charts
// ============================================================================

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
  Building2,
  TrendingUp,
  Activity,
  ArrowUpRight,
  Layers,
  Cpu,
  Sparkles,
  CheckCircle2
} from 'lucide-react';

// --- Sub-Module Component Imports ---
import Login from './components/Login';
import Employees from './components/Employees';
import Attendance from './components/Attendance';
import Leaves from './components/Leaves';
import PayrollAndOffs from './components/PayrollAndOffs';
import Reports from './components/Reports';
import AlertsCenter from './components/AlertsCenter';
import SuperAdminHub from './components/SuperAdminHub';
import MonthlyAnalytics from './components/MonthlyAnalytics';
import OfficeLocationLock from './components/OfficeLocationLock';
import './App.css';

// --- Production Cloud Backend Base URL ---
const API_BASE = (import.meta.env.VITE_API_URL || 'https://attendify-smart-attendance.onrender.com').replace(/\/$/, '');

// --- Global Fetch Interceptor (Injects Persistent Device Fingerprint & Cloud URL) ---
if (typeof window !== 'undefined' && !window.__attendifyFetchPatched) {
  window.__attendifyFetchPatched = true;
  if (!localStorage.getItem('attendify_device_id')) {
    localStorage.setItem('attendify_device_id', `DEV-${Math.random().toString(36).slice(2, 10).toUpperCase()}`);
  }
  const originalFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    if (typeof input === 'string') {
      input = input
        .replace(/^http:\/\/127\.0\.0\.1:8000/, API_BASE)
        .replace(/^http:\/\/localhost:8000/, API_BASE);
      if (input.endsWith('/api/login') && init && typeof init.body === 'string') {
        try {
          const parsed = JSON.parse(init.body);
          if (!parsed.device_id) {
            parsed.device_id = localStorage.getItem('attendify_device_id') || '';
            init = { ...init, body: JSON.stringify(parsed) };
          }
        } catch {
          // Ignore non-JSON body
        }
      }
    }
    return originalFetch(input, init);
  };
}

// ============================================================================
// 3D PERSPECTIVE TILT MODULE CARD COMPONENT
// ============================================================================
function Card3D({ children, className = '', style = {} }) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-y * 6).toFixed(2)),
      ry: Number((x * 6).toFixed(2))
    });
  };

  return (
    <div
      className={`card-3d ${className}`}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
      style={{
        ...style,
        transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`
      }}
    >
      {children}
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION SHELL
// ============================================================================
function App() {
  // --- Authentication & Session State ---
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('attendify_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('attendify_token'));
  const [showWelcomeTheme, setShowWelcomeTheme] = useState(false);

  // --- Navigation & Live Telemetry State ---
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboardData, setDashboardData] = useState(null);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [liveTime, setLiveTime] = useState(() =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  // --- SuperAdmin Multi-Company Selector State ---
  const [companiesList, setCompaniesList] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState(() => {
    const saved = localStorage.getItem('attendify_user');
    const parsed = saved ? JSON.parse(saved) : null;
    return parsed?.company_id || 1;
  });

  // --- Notice Board Form State ---
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeMsg, setNoticeMsg] = useState('');

  // --- Live IST Clock Ticker ---
  useEffect(() => {
    const timer = setInterval(() => {
      setLiveTime(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // --- Sign Out Handler ---
  const handleLogout = () => {
    localStorage.removeItem('attendify_token');
    localStorage.removeItem('attendify_user');
    setUser(null);
    setToken(null);
    setDashboardData(null);
    setAnalyticsData(null);
    setShowWelcomeTheme(false);
    setActiveTab('dashboard');
  };

  // --- Self Password Change Handler ---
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

  // --- Load All Onboarded Companies (For SuperAdmin Dropdown) ---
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

  // --- Load Today's Summary + Monthly Chart Telemetry ---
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

    const currentMonth = new Date().toISOString().slice(0, 7);
    fetch(`${API_BASE}/api/analytics/monthly-report?month=${currentMonth}&company_id=${effectiveCompanyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setAnalyticsData(data);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadCompaniesForSuperAdmin();
  }, [token, user?.role]);

  useEffect(() => {
    fetchDashboardSummary();
  }, [token, effectiveCompanyId]);

  // --- Notice Board Publish & Delete ---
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

  // --- Unauthenticated State: Render Login / One-Time SuperAdmin Setup ---
  if (!user || !token) {
    return (
      <Login
        onLoginSuccess={(loggedInUser, accessToken) => {
          setUser(loggedInUser);
          setToken(accessToken);
          setSelectedCompanyId(loggedInUser.company_id || 1);
          setShowWelcomeTheme(true);
          if (loggedInUser.role === 'SuperAdmin') {
            setActiveTab('superadmin');
          } else {
            setActiveTab('dashboard');
          }
          setTimeout(() => {
            setShowWelcomeTheme(false);
          }, 2200);
        }}
      />
    );
  }

  // ==========================================================================
  // POST-LOGIN CINEMATIC 3D HOLOGRAM WELCOME SCREEN
  // ==========================================================================
  if (showWelcomeTheme) {
    return (
      <div className="welcome-theme-overlay">
        <div className="welcome-grid-bg" />
        <div className="welcome-holo-card">
          <div className="welcome-ring-spinner">
            <ShieldCheck size={48} color="#38bdf8" />
          </div>
          <div className="welcome-badge">
            <Sparkles size={14} /> BIOMETRIC &amp; 50M GEOFENCE SECURITY VERIFIED
          </div>
          <h1>Welcome, {user.name}</h1>
          <p className="welcome-org">
            {user.company_name || 'ATTENDIFY Enterprise'} • <strong>{user.role}</strong>
          </p>
          <div className="welcome-progress-track">
            <div className="welcome-progress-fill" />
          </div>
          <div className="welcome-status-row">
            <span><CheckCircle2 size={13} color="#4ade80" /> Cloud Sync Active</span>
            <span><CheckCircle2 size={13} color="#38bdf8" /> 3D Command OS Ready</span>
          </div>
          <button className="btn-3d-secondary" style={{ marginTop: '1rem' }} onClick={() => setShowWelcomeTheme(false)}>
            Enter Workspace Now →
          </button>
        </div>
      </div>
    );
  }

  // --- Role-Based Module Permissions ---
  const perms = user.permissions || {};
  const isSuperAdmin = user.role === 'SuperAdmin';
  const isAdmin = isSuperAdmin || user.role === 'Admin';

  const canViewEmployees = isAdmin || Boolean(perms.view_employees || perms.manage_departments);
  const canManagePayroll = isAdmin || Boolean(perms.manage_payroll);
  const canManageAlerts = isAdmin || Boolean(perms.manage_alerts);
  const canViewAllReports = isAdmin || Boolean(perms.view_all_reports);

  // --- First-Page Chart & Telemetry Calculations ---
  const activeCompanyObj = dashboardData?.company;
  const totalEmp = dashboardData?.metrics?.total_employees || 0;
  const presentToday = dashboardData?.metrics?.present_today || 0;
  const absentToday = dashboardData?.metrics?.absent_today || 0;
  const onLeaveToday = dashboardData?.metrics?.on_leave || 0;
  const livePresencePct = totalEmp > 0 ? Math.round((presentToday / totalEmp) * 100) : 0;

  const dailySeries = analyticsData?.daily_chart || [];
  const deptSeries = analyticsData?.department_chart || [];
  const monthlySummary = analyticsData?.summary || {};
  const maxTrendVal = Math.max(...dailySeries.map((d) => d.present), 1);

  const svgPoints = dailySeries.map((d, idx) => {
    const x = dailySeries.length > 1 ? (idx / (dailySeries.length - 1)) * 560 + 20 : 300;
    const y = 135 - Math.round((d.present / maxTrendVal) * 105);
    return `${x},${y}`;
  });
  const areaPolygonPoints = svgPoints.length > 0 ? `20,145 ${svgPoints.join(' ')} 580,145` : '';

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const presentArc = (livePresencePct / 100) * circumference;

  const pageTitles = {
    superadmin: {
      title: 'Super Admin SaaS Command Center',
      sub: 'Onboard companies, impersonate Company Admin, trigger Emergency GPS Remap Unlock & override attendance'
    },
    dashboard: {
      title: activeCompanyObj ? activeCompanyObj.company_name : `Welcome back, ${user.name.split(' ')[0]}`,
      sub: activeCompanyObj
        ? `GSTIN: ${activeCompanyObj.gst_number} • ${activeCompanyObj.city}, ${activeCompanyObj.state}`
        : 'Enterprise 3D Workforce Telemetry Command Center'
    },
    monthly: {
      title: canViewAllReports ? 'Company Monthly Report & Telemetry Charts' : 'My Complete Monthly Attendance Report',
      sub: 'Daily attendance graphs, department performance, overtime breakdown & CSV export'
    },
    employees: {
      title: 'Employee, Bulk CSV Import, Device Lock & Permission Matrix',
      sub: 'Bulk onboard staff via CSV, reset 1-phone device lock & manage custom access permissions'
    },
    attendance: {
      title: 'Live Camera QR (50m Geo-Fence), Selfie Audit & Regularization',
      sub: 'Strict 50m anti-proxy QR scanner, selfie verification gallery & missed punch corrections'
    },
    leaves: {
      title: 'Leave & Gate-Pass Management',
      sub: (isAdmin || perms.approve_leaves) ? 'Review and approve employee leave/gate-pass requests' : 'Apply for leave or short gate pass'
    },
    payroll: {
      title: 'Payroll, OT Multiplier, Month Freeze & Company Offs',
      sub: 'Manual staff advances, Statutory ON/OFF, OT rate multiplier, Month Freeze & Auto-Sundays'
    },
    reports: {
      title: 'GST Pay Slips, 1–31 Muster Roll & Bank NEFT Export',
      sub: 'Company-branded pay slips, 1–31 attendance muster grid, WhatsApp share & NEFT CSV'
    },
    alerts: {
      title: 'Automated WhatsApp & Email Alert Center',
      sub: 'Late arrival triggers, leave approval alerts & daily executive attendance summary'
    }
  };

  const companyQuerySuffix = `company_id=${effectiveCompanyId}`;

  return (
    <div className="enterprise-shell">
      {/* ====================================================================
          TOP 3D FLOATING ENTERPRISE NAVIGATION BAR
         ==================================================================== */}
      <header className="top-nav-shell">
        <div className="top-nav-primary">
          <div className="brand-3d">
            <div className="brand-icon-cube">
              <ShieldCheck size={24} color="#38bdf8" />
            </div>
            <div>
              <h2>ATTENDIFY <span className="version-chip">3D OS</span></h2>
              <span>{isSuperAdmin ? 'Global SaaS Command' : 'Enterprise Workforce Telemetry'}</span>
            </div>
          </div>

          <div className="top-nav-controls">
            {isSuperAdmin && companiesList.length > 0 && (
              <div className="company-switcher-3d">
                <Building2 size={15} color="#facc15" />
                <select
                  className="filter-select"
                  style={{ padding: '0.28rem 0.5rem', fontSize: '0.8rem', fontWeight: 700, border: 'none', background: 'transparent' }}
                  value={effectiveCompanyId}
                  onChange={(e) => setSelectedCompanyId(Number(e.target.value))}
                >
                  {companiesList.map((c) => (
                    <option key={c.id} value={c.id} style={{ background: '#0f172a' }}>
                      {c.company_name} ({c.company_code})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="hud-clock-pill">
              <Cpu size={14} color="#38bdf8" /> IST {liveTime}
            </div>

            <div className="status-pill">
              <span className={`dot ${dashboardData?.is_company_off ? 'offline' : 'online'}`}></span>
              {dashboardData ? dashboardData.company_status : 'System Online'}
            </div>

            <div className="user-chip-3d">
              <div>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#f8fafc' }}>{user.name}</div>
                <div style={{ fontSize: '0.68rem', color: '#38bdf8', fontWeight: 700 }}>{user.role}</div>
              </div>
              <button className="btn-3d-mini" title="Change Password" onClick={handleChangeMyPassword}>
                <KeyRound size={14} />
              </button>
              <button className="btn-3d-danger-mini" title="Sign Out" onClick={handleLogout}>
                <LogOut size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* ==================================================================
            HORIZONTAL 3D TACTILE MODULE RIBBON
           ================================================================== */}
        <nav className="top-module-ribbon">
          {isSuperAdmin && (
            <button
              className={`module-tab-3d ${activeTab === 'superadmin' ? 'active gold' : ''}`}
              onClick={() => setActiveTab('superadmin')}
            >
              <Building2 size={16} /> Super Admin Hub
            </button>
          )}

          <button
            className={`module-tab-3d ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => setActiveTab('dashboard')}
          >
            <LayoutDashboard size={16} /> Command Dashboard
          </button>

          <button
            className={`module-tab-3d ${activeTab === 'monthly' ? 'active' : ''}`}
            onClick={() => setActiveTab('monthly')}
          >
            <TrendingUp size={16} /> {canViewAllReports ? 'Monthly Charts & Report' : 'My Monthly Report'}
          </button>

          {canViewEmployees && (
            <button
              className={`module-tab-3d ${activeTab === 'employees' ? 'active' : ''}`}
              onClick={() => setActiveTab('employees')}
            >
              <Users size={16} /> Employees &amp; Access
            </button>
          )}

          <button
            className={`module-tab-3d ${activeTab === 'attendance' ? 'active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            <QrCode size={16} /> Camera QR &amp; Time
          </button>

          <button
            className={`module-tab-3d ${activeTab === 'leaves' ? 'active' : ''}`}
            onClick={() => setActiveTab('leaves')}
          >
            <CalendarOff size={16} /> Leaves
          </button>

          {canManagePayroll && (
            <button
              className={`module-tab-3d ${activeTab === 'payroll' ? 'active' : ''}`}
              onClick={() => setActiveTab('payroll')}
            >
              <IndianRupee size={16} /> Payroll &amp; Advances
            </button>
          )}

          <button
            className={`module-tab-3d ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => setActiveTab('reports')}
          >
            <BarChart3 size={16} /> {canViewAllReports ? 'Pay Slips & Muster' : 'My Pay Slip'}
          </button>

          {canManageAlerts && (
            <button
              className={`module-tab-3d ${activeTab === 'alerts' ? 'active' : ''}`}
              onClick={() => setActiveTab('alerts')}
            >
              <BellRing size={16} /> Alerts &amp; Summary
            </button>
          )}
        </nav>
      </header>

      {/* ====================================================================
          MAIN FULL-WIDTH 3D WORKSPACE
         ==================================================================== */}
      <main className="main-workspace">
        <div className="workspace-banner-3d">
          <div>
            <h1>{pageTitles[activeTab]?.title}</h1>
            <p>{pageTitles[activeTab]?.sub}</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button className="btn-3d-primary" onClick={() => setActiveTab('attendance')}>
              <QrCode size={15} /> Quick QR Scan
            </button>
            <button className="btn-3d-secondary" onClick={() => setActiveTab('monthly')}>
              <BarChart3 size={15} /> Full Analytics
            </button>
          </div>
        </div>

        {/* MODULE 1: SUPER ADMIN HUB */}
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

        {/* MODULE 2: FIRST PAGE — ENTERPRISE 3D COMMAND DASHBOARD & CHARTS */}
        {activeTab === 'dashboard' && (
          <>
            {isAdmin && activeCompanyObj && (
              <OfficeLocationLock
                key={`geo-${companyQuerySuffix}`}
                token={token}
                companyId={effectiveCompanyId}
                userRole={user.role}
              />
            )}

            <section className="metrics-grid-3d">
              <Card3D className="hud-glow-cyan">
                <div className="metric-header">
                  <span>TOTAL WORKFORCE</span>
                  <div className="icon-badge-3d cyan"><Users size={18} color="#38bdf8" /></div>
                </div>
                <div className="metric-value" style={{ color: '#38bdf8' }}>{dashboardData ? totalEmp : '--'}</div>
                <div className="metric-foot">Active registered company staff</div>
              </Card3D>

              <Card3D className="hud-glow-green">
                <div className="metric-header">
                  <span>PRESENT TODAY</span>
                  <div className="icon-badge-3d green"><UserCheck size={18} color="#4ade80" /></div>
                </div>
                <div className="metric-value" style={{ color: '#4ade80' }}>{dashboardData ? presentToday : '--'}</div>
                <div className="metric-foot">{livePresencePct}% live attendance efficiency</div>
              </Card3D>

              <Card3D className="hud-glow-red">
                <div className="metric-header">
                  <span>ABSENT TODAY</span>
                  <div className="icon-badge-3d red"><UserX size={18} color="#f87171" /></div>
                </div>
                <div className="metric-value" style={{ color: '#f87171' }}>{dashboardData ? absentToday : '--'}</div>
                <div className="metric-foot">Unchecked-in on active shift</div>
              </Card3D>

              <Card3D className="hud-glow-amber">
                <div className="metric-header">
                  <span>{user.role === 'Employee' ? 'MY LEAVE QUOTA' : 'ON LEAVE / OT SURGE'}</span>
                  <div className="icon-badge-3d amber"><Clock size={18} color="#facc15" /></div>
                </div>
                {user.role === 'Employee' && dashboardData ? (
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '10px', color: '#facc15' }}>
                    CL: {dashboardData.leave_balances.cl} | SL: {dashboardData.leave_balances.sl} | EL: {dashboardData.leave_balances.el}
                  </div>
                ) : (
                  <div className="metric-value" style={{ color: '#facc15' }}>{dashboardData ? onLeaveToday : '--'}</div>
                )}
                <div className="metric-foot">Monthly OT Logged: {monthlySummary.total_overtime_hours || 0}h</div>
              </Card3D>
            </section>

            {/* First-Page 3-Column Live Charts Grid */}
            <section className="charts-command-grid">
              <Card3D className="chart-panel-3d">
                <div className="panel-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Activity size={18} color="#38bdf8" />
                    <h3>Monthly Attendance Velocity Wave ({analyticsData?.month || 'Current'})</h3>
                  </div>
                  <span className="method-tag">LIVE TELEMETRY</span>
                </div>

                {dailySeries.length > 0 ? (
                  <div style={{ width: '100%', overflowX: 'auto' }}>
                    <svg viewBox="0 0 600 165" style={{ width: '100%', height: '175px', display: 'block' }}>
                      <defs>
                        <linearGradient id="hudWaveGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
                          <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      <line x1="20" y1="30" x2="580" y2="30" stroke="#1e293b" strokeDasharray="4" />
                      <line x1="20" y1="85" x2="580" y2="85" stroke="#1e293b" strokeDasharray="4" />
                      <line x1="20" y1="145" x2="580" y2="145" stroke="#334155" />
                      <polygon points={areaPolygonPoints} fill="url(#hudWaveGrad)" />
                      <polyline
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        points={svgPoints.join(' ')}
                      />
                      {dailySeries.map((d, idx) => {
                        const x = dailySeries.length > 1 ? (idx / (dailySeries.length - 1)) * 560 + 20 : 300;
                        const y = 135 - Math.round((d.present / maxTrendVal) * 105);
                        return (
                          <g key={d.date}>
                            <circle cx={x} cy={y} r={d.present > 0 ? 4 : 2} fill={d.late > 0 ? '#facc15' : '#4ade80'} />
                            {idx % 3 === 0 && (
                              <text x={x} y="160" fontSize="9" fill="#64748b" textAnchor="middle">
                                {d.day}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                ) : (
                  <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                    Loading attendance trend waveform...
                  </div>
                )}
              </Card3D>

              <Card3D className="chart-panel-3d">
                <div className="panel-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Layers size={18} color="#4ade80" />
                    <h3>Live Presence Ratio</h3>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0.5rem 0' }}>
                  <div style={{ position: 'relative', width: '132px', height: '132px' }}>
                    <svg width="132" height="132" viewBox="0 0 132 132">
                      <circle cx="66" cy="66" r={radius} fill="none" stroke="#1e293b" strokeWidth="12" />
                      <circle
                        cx="66"
                        cy="66"
                        r={radius}
                        fill="none"
                        stroke="#4ade80"
                        strokeWidth="12"
                        strokeDasharray={`${presentArc} ${circumference}`}
                        strokeLinecap="round"
                        transform="rotate(-90 66 66)"
                      />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                      <strong style={{ fontSize: '1.45rem', color: '#f8fafc' }}>{livePresencePct}%</strong>
                      <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>ACTIVE</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '12px', fontSize: '0.75rem', color: '#cbd5e1', marginTop: '0.75rem' }}>
                    <span><strong style={{ color: '#4ade80' }}>●</strong> Present ({presentToday})</span>
                    <span><strong style={{ color: '#facc15' }}>●</strong> Leave ({onLeaveToday})</span>
                    <span><strong style={{ color: '#f87171' }}>●</strong> Absent ({absentToday})</span>
                  </div>
                </div>
              </Card3D>

              <Card3D className="chart-panel-3d">
                <div className="panel-head">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <BarChart3 size={18} color="#facc15" />
                    <h3>Department Efficiency</h3>
                  </div>
                  <button className="btn-3d-mini" onClick={() => setActiveTab('monthly')} title="Open Detailed Charts">
                    <ArrowUpRight size={14} />
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', marginTop: '0.35rem' }}>
                  {deptSeries.length > 0 ? deptSeries.slice(0, 4).map((dept) => {
                    const maxPossible = Math.max(dept.headcount * (monthlySummary.working_days || 1), 1);
                    const pct = Math.min(Math.round((dept.present_days / maxPossible) * 100), 100);
                    return (
                      <div key={dept.department}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '4px' }}>
                          <span style={{ color: '#f1f5f9', fontWeight: 600 }}>{dept.department}</span>
                          <span style={{ color: '#38bdf8', fontWeight: 700 }}>{pct}% • {dept.ot_hours}h OT</span>
                        </div>
                        <div className="bar-track-3d">
                          <div className="bar-fill-3d" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  }) : (
                    <div style={{ color: '#64748b', fontSize: '0.82rem' }}>
                      Department telemetry will appear once staff check in.
                    </div>
                  )}
                </div>
              </Card3D>
            </section>

            {/* Company Notice Board */}
            <Card3D style={{ marginBottom: '1.35rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
                <Megaphone size={19} color="#38bdf8" />
                <h3 style={{ margin: 0, color: '#f8fafc' }}>Company Notice Board</h3>
              </div>

              {canManageAlerts && (
                <form onSubmit={handlePostNotice} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                  <input type="text" className="filter-select" placeholder="Notice Title" value={noticeTitle} onChange={(e) => setNoticeTitle(e.target.value)} required />
                  <input type="text" className="filter-select" style={{ flex: 1, minWidth: '220px' }} placeholder="Announcement message for all staff..." value={noticeMsg} onChange={(e) => setNoticeMsg(e.target.value)} required />
                  <button type="submit" className="btn-3d-primary">Post Notice</button>
                </form>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {dashboardData?.notices?.length > 0 ? dashboardData.notices.map((n) => (
                  <div key={n.id} className="notice-item-3d">
                    <div>
                      <strong style={{ color: '#f8fafc' }}>{n.title}</strong> — <span style={{ color: '#cbd5e1' }}>{n.message}</span>
                      <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>Posted by {n.posted_by} • {n.posted_at}</div>
                    </div>
                    {canManageAlerts && (
                      <button className="icon-delete-btn" onClick={() => handleDeleteNotice(n.id)}><Trash2 size={13} /></button>
                    )}
                  </div>
                )) : (
                  <div style={{ color: '#64748b', fontSize: '0.84rem' }}>No active announcements on the board.</div>
                )}
              </div>
            </Card3D>

            {/* Live Attendance Feed */}
            <Card3D className="table-card">
              <h3 style={{ color: '#f8fafc', marginBottom: '0.85rem' }}>Today&apos;s Live Attendance &amp; Overtime Feed</h3>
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
                      <td colSpan="5" style={{ textAlign: 'center', color: '#94a3b8' }}>
                        No attendance marked yet today.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </Card3D>
          </>
        )}

        {/* MODULE 3: FULL MONTHLY ANALYTICS & EMPLOYEE PERSONAL REPORT */}
        {activeTab === 'monthly' && (
          <MonthlyAnalytics
            key={`mon-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
          />
        )}

        {/* MODULE 4: EMPLOYEES & CUSTOM PERMISSIONS */}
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

        {/* MODULE 5: CAMERA QR (50M GEOFENCE) & ATTENDANCE */}
        {activeTab === 'attendance' && (
          <Attendance
            key={`att-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
            onAttendanceUpdate={fetchDashboardSummary}
          />
        )}

        {/* MODULE 6: LEAVES MANAGEMENT */}
        {activeTab === 'leaves' && (
          <Leaves
            key={`lv-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
            onLeaveUpdate={fetchDashboardSummary}
          />
        )}

        {/* MODULE 7: PAYROLL, ADVANCES & COMPANY OFFS */}
        {activeTab === 'payroll' && canManagePayroll && (
          <PayrollAndOffs
            key={`pay-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            onUpdate={fetchDashboardSummary}
          />
        )}

        {/* MODULE 8: GST PAY SLIPS & COMPLIANCE REGISTER */}
        {activeTab === 'reports' && (
          <Reports
            key={`rep-${companyQuerySuffix}`}
            token={token}
            companyId={effectiveCompanyId}
            user={user}
          />
        )}

        {/* MODULE 9: WHATSAPP & EMAIL ALERTS CENTER */}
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