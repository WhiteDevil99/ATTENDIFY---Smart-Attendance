import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  MapPin,
  PlusCircle,
  Edit3,
  CheckCircle2,
  AlertCircle,
  ShieldAlert,
  QrCode,
  Save,
  KeyRound,
  Megaphone,
  DatabaseBackup,
  Upload,
  History,
  Users,
  UserCheck,
  ShieldCheck,
  Power,
  Crown,
  Search,
  Clock,
  Trash2
} from 'lucide-react';
import { API_BASE_URL } from '../config';

export default function SuperAdminHub({ token, activeCompanyId, onCompanyCreatedOrSwitched }) {
  const [overview, setOverview] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [branches, setBranches] = useState([]);
  const [allEmployees, setAllEmployees] = useState([]);
  const [allAttendance, setAllAttendance] = useState([]);

  const [attDateFilter, setAttDateFilter] = useState(new Date().toISOString().slice(0, 10));
  const [empSearch, setEmpSearch] = useState('');

  // Modals & Edit States
  const [editingAtt, setEditingAtt] = useState(null);
  const [editingEmp, setEditingEmp] = useState(null);
  const [editingBranch, setEditingBranch] = useState(null);
  const [editingCompanyFull, setEditingCompanyFull] = useState(null);
  const [newShiftInput, setNewShiftInput] = useState('');

  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMsg, setBroadcastMsg] = useState('');
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const restoreInputRef = useRef(null);

  // New Company + Admin + Plan Form State
  const [compForm, setCompForm] = useState({
    company_name: '',
    company_code: '',
    gst_number: '',
    pan_number: '',
    address: '',
    city: '',
    state: 'Delhi',
    pincode: '',
    company_email: '',
    company_phone: '',
    statutory_enabled: true,
    plan_tier: 'Pro',
    max_employees: 100,
    plan_expiry: '2027-12-31',
    admin_name: '',
    admin_email: '',
    admin_phone: '',
    admin_password: '',
    branch_name: 'Head Office',
    office_lat: 28.6139,
    office_lng: 77.2090,
    radius_meters: 200
  });

  // New / Edit Location Branch Form
  const [branchForm, setBranchForm] = useState({
    company_id: activeCompanyId || 1,
    branch_name: '',
    branch_code: 'BR-02',
    address: '',
    qr_code: '',
    geo_enabled: false,
    office_lat: 28.6139,
    office_lng: 77.2090,
    radius_meters: 150
  });

  const loadSuperAdminData = () => {
    fetch(`${API_BASE_URL}/api/superadmin/overview`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (data && data.metrics) setOverview(data);
      });

    fetch(`${API_BASE_URL}/api/superadmin/companies`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCompanies(data);
      });

    fetch(`${API_BASE_URL}/api/superadmin/branches`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setBranches(data);
      });

    fetch(`${API_BASE_URL}/api/superadmin/all-employees`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAllEmployees(data);
      });

    fetch(`${API_BASE_URL}/api/superadmin/all-attendance?date_filter=${attDateFilter}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAllAttendance(data);
      });
  };

  useEffect(() => {
    loadSuperAdminData();
    setBranchForm((prev) => ({ ...prev, company_id: activeCompanyId || 1 }));
  }, [token, activeCompanyId, attDateFilter]);

  const openFullCompanyEditor = (c) => {
    setEditingCompanyFull({
      ...c,
      shifts: Array.isArray(c.shifts) && c.shifts.length > 0
        ? [...c.shifts]
        : ['Morning (09:00 - 18:00)', 'General (10:00 - 19:00)', 'Evening (14:00 - 23:00)', 'Night (22:00 - 07:00)'],
      statutory_enabled: Boolean(c.statutory_enabled),
      max_employees: c.max_employees || 100,
      plan_tier: c.plan_tier || 'Pro',
      plan_expiry: c.plan_expiry || '2027-12-31',
      status: c.status || 'Active'
    });
    setNewShiftInput('');
  };

  const handleAddShiftToModal = () => {
    const val = newShiftInput.trim();
    if (!val || !editingCompanyFull) return;
    setEditingCompanyFull({
      ...editingCompanyFull,
      shifts: [...editingCompanyFull.shifts, val]
    });
    setNewShiftInput('');
  };

  const handleRemoveShiftFromModal = (idx) => {
    if (!editingCompanyFull || editingCompanyFull.shifts.length <= 1) return;
    setEditingCompanyFull({
      ...editingCompanyFull,
      shifts: editingCompanyFull.shifts.filter((_, i) => i !== idx)
    });
  };

  const handleSaveCompanyFull = async (e) => {
    e.preventDefault();
    if (!editingCompanyFull) return;

    const res = await fetch(`${API_BASE_URL}/api/superadmin/companies/${editingCompanyFull.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        company_name: editingCompanyFull.company_name,
        company_code: editingCompanyFull.company_code,
        gst_number: editingCompanyFull.gst_number,
        pan_number: editingCompanyFull.pan_number || '',
        address: editingCompanyFull.address,
        city: editingCompanyFull.city,
        state: editingCompanyFull.state,
        pincode: editingCompanyFull.pincode || '',
        company_email: editingCompanyFull.company_email,
        company_phone: editingCompanyFull.company_phone,
        shifts: editingCompanyFull.shifts,
        statutory_enabled: Boolean(editingCompanyFull.statutory_enabled),
        plan_tier: editingCompanyFull.plan_tier,
        max_employees: Number(editingCompanyFull.max_employees),
        plan_expiry: editingCompanyFull.plan_expiry,
        status: editingCompanyFull.status
      })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      setEditingCompanyFull(null);
      loadSuperAdminData();
      if (onCompanyCreatedOrSwitched) onCompanyCreatedOrSwitched(editingCompanyFull.id);
    } else {
      setFeedback({ type: 'error', text: data.detail || 'Could not update company' });
    }
  };

  const handleCreateCompany = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    const res = await fetch(`${API_BASE_URL}/api/superadmin/companies`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        ...compForm,
        max_employees: Number(compForm.max_employees) || 100
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not onboard company' });
      return;
    }

    setFeedback({ type: 'success', text: data.message });
    setCompForm({
      ...compForm,
      company_name: '',
      company_code: '',
      gst_number: '',
      pan_number: '',
      address: '',
      city: '',
      pincode: '',
      company_email: '',
      company_phone: '',
      admin_name: '',
      admin_email: '',
      admin_phone: '',
      admin_password: ''
    });
    loadSuperAdminData();
    if (onCompanyCreatedOrSwitched) onCompanyCreatedOrSwitched(data.company_id);
  };

  const handleQuickToggleSuspend = async (c) => {
    const nextStatus = c.status === 'Active' ? 'Suspended' : 'Active';
    if (!window.confirm(`${nextStatus === 'Suspended' ? 'SUSPEND' : 'ACTIVATE'} company "${c.company_name}"?`)) return;

    const res = await fetch(`${API_BASE_URL}/api/superadmin/companies/${c.id}/subscription`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        plan_tier: c.plan_tier || 'Pro',
        max_employees: c.max_employees || 100,
        plan_expiry: c.plan_expiry || '2027-12-31',
        status: nextStatus
      })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      loadSuperAdminData();
    }
  };

  const handleResetCompanyAdminPass = async (c) => {
    const newPass = window.prompt(`Enter new password for ${c.company_name} Admin (${c.admin_email}):`, '');
    if (!newPass || !newPass.trim()) return;

    const res = await fetch(`${API_BASE_URL}/api/superadmin/companies/${c.id}/reset-admin-password`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ new_password: newPass.trim() })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: `${data.message} | New Password: ${data.new_password}` });
      loadSuperAdminData();
    } else {
      setFeedback({ type: 'error', text: data.detail || 'Reset failed' });
    }
  };

  const handleSaveGlobalEmployeeEdit = async (e) => {
    e.preventDefault();
    if (!editingEmp) return;

    const res = await fetch(`${API_BASE_URL}/api/employees/${editingEmp.id}?company_id=${editingEmp.company_id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        emp_code: editingEmp.emp_code,
        full_name: editingEmp.full_name,
        email: editingEmp.email,
        phone: editingEmp.phone || '',
        department: editingEmp.department,
        designation: editingEmp.designation,
        shift: editingEmp.shift,
        role: editingEmp.role,
        monthly_salary: Number(editingEmp.monthly_salary)
      })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: `Super Admin Updated: ${editingEmp.full_name} (${editingEmp.company_name})` });
      setEditingEmp(null);
      loadSuperAdminData();
    } else {
      setFeedback({ type: 'error', text: data.detail || 'Could not update employee' });
    }
  };

  const handleSaveAttendanceOverride = async (e) => {
    e.preventDefault();
    if (!editingAtt) return;
    const res = await fetch(`${API_BASE_URL}/api/superadmin/attendance/${editingAtt.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        check_in: editingAtt.check_in,
        check_out: editingAtt.check_out || '',
        status: editingAtt.status,
        worked_hours: Number(editingAtt.worked_hours),
        overtime_hours: Number(editingAtt.overtime_hours)
      })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      setEditingAtt(null);
      loadSuperAdminData();
    } else {
      setFeedback({ type: 'error', text: data.detail || 'Override failed' });
    }
  };

  const handleGlobalBroadcast = async (e) => {
    e.preventDefault();
    const res = await fetch(`${API_BASE_URL}/api/superadmin/broadcast`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ title: broadcastTitle, message: broadcastMsg })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      setBroadcastTitle('');
      setBroadcastMsg('');
      loadSuperAdminData();
    }
  };

  const handleDownloadMasterBackup = async () => {
    const res = await fetch(`${API_BASE_URL}/api/superadmin/backup`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ATTENDIFY_Master_Backup_${new Date().toISOString().slice(0, 10)}.db`;
    a.click();
    window.URL.revokeObjectURL(url);
    setFeedback({ type: 'success', text: 'Master database backup downloaded.' });
    loadSuperAdminData();
  };

  const handleRestoreDatabase = async (e) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;
    if (!window.confirm(`Restore entire database from "${selectedFile.name}"? Current data will be replaced.`)) {
      e.target.value = '';
      return;
    }

    const formData = new FormData();
    formData.append('file', selectedFile);

    const res = await fetch(`${API_BASE_URL}/api/superadmin/restore`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: formData
    });
    const data = await res.json();
    e.target.value = '';
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      loadSuperAdminData();
    } else {
      setFeedback({ type: 'error', text: data.detail || 'Restore failed' });
    }
  };

  const handleSaveBranch = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    const url = editingBranch
      ? `${API_BASE_URL}/api/superadmin/branches/${editingBranch.id}`
      : `${API_BASE_URL}/api/superadmin/branches`;
    const method = editingBranch ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        ...branchForm,
        company_id: Number(branchForm.company_id),
        office_lat: Number(branchForm.office_lat),
        office_lng: Number(branchForm.office_lng),
        radius_meters: Number(branchForm.radius_meters)
      })
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not save location' });
      return;
    }

    setFeedback({ type: 'success', text: data.message });
    setEditingBranch(null);
    setBranchForm({
      company_id: activeCompanyId || 1,
      branch_name: '',
      branch_code: 'BR-02',
      address: '',
      qr_code: '',
      geo_enabled: false,
      office_lat: 28.6139,
      office_lng: 77.2090,
      radius_meters: 150
    });
    loadSuperAdminData();
  };

  const filteredGlobalEmployees = allEmployees.filter(
    (e) =>
      e.full_name.toLowerCase().includes(empSearch.toLowerCase()) ||
      e.emp_code.toLowerCase().includes(empSearch.toLowerCase()) ||
      (e.company_name || '').toLowerCase().includes(empSearch.toLowerCase())
  );

  const selectedCompanyShifts =
    companies.find((c) => c.id === editingEmp?.company_id)?.shifts || [
      'Morning (09:00 - 18:00)',
      'General (10:00 - 19:00)',
      'Evening (14:00 - 23:00)',
      'Night (22:00 - 07:00)'
    ];

  return (
    <div>
      {/* Unique Executive Dark Banner for Super Admin */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 65%, #1e3a8a 100%)',
          color: '#f8fafc',
          padding: '1.35rem 1.5rem',
          borderRadius: '14px',
          marginBottom: '1.25rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          border: '1px solid #334155'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ background: 'rgba(250, 204, 21, 0.16)', padding: '10px', borderRadius: '12px', border: '1px solid rgba(250, 204, 21, 0.4)' }}>
            <Crown size={28} color="#facc15" />
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', textTransform: 'uppercase', letterSpacing: '1px', color: '#facc15', fontWeight: 700 }}>
              Master SaaS Control Tower • Root Authority
            </div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, margin: '2px 0' }}>
              Global Multi-Company Command Dashboard
            </h2>
            <p style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>
              Edit any company details &amp; shifts, enforce shift-wise grace rules, and backup/restore your database.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-primary"
            style={{ background: '#facc15', color: '#0f172a', fontWeight: 800 }}
            onClick={handleDownloadMasterBackup}
          >
            <DatabaseBackup size={16} /> Master .DB Backup
          </button>

          <button
            type="button"
            className="demo-chip"
            style={{ background: '#1e293b', color: '#f8fafc', borderColor: '#475569', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '0.55rem 0.9rem' }}
            onClick={() => restoreInputRef.current?.click()}
          >
            <Upload size={15} /> Restore .DB
          </button>
          <input
            ref={restoreInputRef}
            type="file"
            accept=".db"
            style={{ display: 'none' }}
            onChange={handleRestoreDatabase}
          />
        </div>
      </div>

      {feedback.text && (
        <div className={feedback.type === 'error' ? 'error-banner' : 'success-banner'}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 4 Unique Master KPI Cards */}
      <section className="metrics-grid">
        <div className="card" style={{ borderTop: '4px solid #2563eb' }}>
          <div className="metric-header">
            <span>Total Companies</span>
            <Building2 size={21} color="#2563eb" />
          </div>
          <div className="metric-value">{overview ? overview.metrics.total_companies : companies.length}</div>
          <div style={{ fontSize: '0.76rem', color: '#16a34a', marginTop: '4px', fontWeight: 600 }}>
            {overview ? `${overview.metrics.active_companies} Active • ${overview.metrics.suspended_companies} Suspended` : 'Client Organizations'}
          </div>
        </div>

        <div className="card" style={{ borderTop: '4px solid #0d9488' }}>
          <div className="metric-header">
            <span>Company Branches</span>
            <MapPin size={21} color="#0d9488" />
          </div>
          <div className="metric-value">{overview ? overview.metrics.total_branches : branches.length}</div>
          <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '4px' }}>
            Active Plants, Offices &amp; Gate QRs
          </div>
        </div>

        <div className="card" style={{ borderTop: '4px solid #7c3aed' }}>
          <div className="metric-header">
            <span>Total Employees (All)</span>
            <Users size={21} color="#7c3aed" />
          </div>
          <div className="metric-value">{overview ? overview.metrics.total_workforce : allEmployees.length}</div>
          <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '4px' }}>
            Combined Staff Across All Companies
          </div>
        </div>

        <div className="card" style={{ borderTop: '4px solid #16a34a' }}>
          <div className="metric-header">
            <span>Present Today (Global)</span>
            <UserCheck size={21} color="#16a34a" />
          </div>
          <div className="metric-value">{overview ? overview.metrics.present_global : allAttendance.length}</div>
          <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '4px' }}>
            Live Check-Ins Across Network
          </div>
        </div>
      </section>

      {/* FULL COMPANY DETAILS & SHIFT EDITOR MODAL */}
      {editingCompanyFull && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.75)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem', overflowY: 'auto' }}>
          <form onSubmit={handleSaveCompanyFull} className="card" style={{ width: '100%', maxWidth: '720px', maxHeight: '90vh', overflowY: 'auto' }}>
            <h3 style={{ marginBottom: '0.85rem' }}>
              Edit Complete Company Profile &amp; Shifts: {editingCompanyFull.company_name}
            </h3>

            <div className="emp-form-grid">
              <div className="input-group">
                <label>Company Legal Name *</label>
                <input type="text" value={editingCompanyFull.company_name} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, company_name: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Company Code *</label>
                <input type="text" value={editingCompanyFull.company_code} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, company_code: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>GSTIN *</label>
                <input type="text" value={editingCompanyFull.gst_number} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, gst_number: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>PAN / CIN</label>
                <input type="text" value={editingCompanyFull.pan_number || ''} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, pan_number: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Address *</label>
                <input type="text" value={editingCompanyFull.address} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, address: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>City *</label>
                <input type="text" value={editingCompanyFull.city} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, city: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>State *</label>
                <input type="text" value={editingCompanyFull.state} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, state: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Pincode</label>
                <input type="text" value={editingCompanyFull.pincode || ''} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, pincode: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Company Email *</label>
                <input type="email" value={editingCompanyFull.company_email} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, company_email: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Company Phone *</label>
                <input type="text" value={editingCompanyFull.company_phone} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, company_phone: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Plan Tier</label>
                <select value={editingCompanyFull.plan_tier} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, plan_tier: e.target.value })}>
                  <option value="Starter">Starter</option>
                  <option value="Pro">Pro</option>
                  <option value="Enterprise">Enterprise</option>
                </select>
              </div>
              <div className="input-group">
                <label>Max Staff Limit</label>
                <input type="number" min="1" value={editingCompanyFull.max_employees} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, max_employees: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Plan Expiry</label>
                <input type="date" value={editingCompanyFull.plan_expiry} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, plan_expiry: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Account Status</label>
                <select value={editingCompanyFull.status} onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, status: e.target.value })}>
                  <option value="Active">Active</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: '1rem', background: '#f8fafc', padding: '0.9rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, fontSize: '0.86rem', marginBottom: '0.6rem' }}>
                <Clock size={16} color="#2563eb" /> Company Shifts &amp; Timings ({editingCompanyFull.shifts.length}) — Start time auto-calculates +15m grace
              </div>

              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.7rem', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="filter-select"
                  style={{ flex: 1, minWidth: '220px' }}
                  placeholder="e.g. Shift A (08:30 - 17:00)"
                  value={newShiftInput}
                  onChange={(e) => setNewShiftInput(e.target.value)}
                />
                <button type="button" className="demo-chip" onClick={handleAddShiftToModal}>
                  + Add Shift
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {editingCompanyFull.shifts.map((sh, idx) => (
                  <div key={idx} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    <input
                      type="text"
                      className="filter-select"
                      style={{ flex: 1 }}
                      value={sh}
                      onChange={(e) => {
                        const updated = [...editingCompanyFull.shifts];
                        updated[idx] = e.target.value;
                        setEditingCompanyFull({ ...editingCompanyFull, shifts: updated });
                      }}
                      required
                    />
                    {editingCompanyFull.shifts.length > 1 && (
                      <button type="button" className="icon-delete-btn" onClick={() => handleRemoveShiftFromModal(idx)}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', flexWrap: 'wrap', gap: '8px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={Boolean(editingCompanyFull.statutory_enabled)}
                  onChange={(e) => setEditingCompanyFull({ ...editingCompanyFull, statutory_enabled: e.target.checked })}
                />
                Statutory Compliance ON (EPF / ESIC / PT)
              </label>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="demo-chip" onClick={() => setEditingCompanyFull(null)}>Cancel</button>
                <button type="submit" className="btn-primary">Save All Company &amp; Shift Changes</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Global Employee Profile & Shift Edit Modal */}
      {editingEmp && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}>
          <form onSubmit={handleSaveGlobalEmployeeEdit} className="card" style={{ width: '100%', maxWidth: '520px' }}>
            <h3 style={{ marginBottom: '0.85rem' }}>
              Edit Employee ({editingEmp.company_name}): {editingEmp.full_name}
            </h3>
            <div className="emp-form-grid">
              <div className="input-group">
                <label>Employee ID</label>
                <input type="text" value={editingEmp.emp_code} onChange={(e) => setEditingEmp({ ...editingEmp, emp_code: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Full Name</label>
                <input type="text" value={editingEmp.full_name} onChange={(e) => setEditingEmp({ ...editingEmp, full_name: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Email</label>
                <input type="email" value={editingEmp.email} onChange={(e) => setEditingEmp({ ...editingEmp, email: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Phone</label>
                <input type="text" value={editingEmp.phone || ''} onChange={(e) => setEditingEmp({ ...editingEmp, phone: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Department</label>
                <input type="text" value={editingEmp.department} onChange={(e) => setEditingEmp({ ...editingEmp, department: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Designation</label>
                <input type="text" value={editingEmp.designation} onChange={(e) => setEditingEmp({ ...editingEmp, designation: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Assigned Shift</label>
                <select value={editingEmp.shift} onChange={(e) => setEditingEmp({ ...editingEmp, shift: e.target.value })}>
                  {selectedCompanyShifts.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                  {!selectedCompanyShifts.includes(editingEmp.shift) && (
                    <option value={editingEmp.shift}>{editingEmp.shift}</option>
                  )}
                </select>
              </div>
              <div className="input-group">
                <label>Role</label>
                <select value={editingEmp.role} onChange={(e) => setEditingEmp({ ...editingEmp, role: e.target.value })}>
                  <option value="Employee">Employee</option>
                  <option value="Manager">Manager</option>
                  <option value="HR">HR</option>
                  <option value="Admin">Admin</option>
                </select>
              </div>
              <div className="input-group">
                <label>Monthly Salary (₹)</label>
                <input type="number" value={editingEmp.monthly_salary} onChange={(e) => setEditingEmp({ ...editingEmp, monthly_salary: e.target.value })} required />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '1rem' }}>
              <button type="button" className="demo-chip" onClick={() => setEditingEmp(null)}>Cancel</button>
              <button type="submit" className="btn-primary">Save Employee Details</button>
            </div>
          </form>
        </div>
      )}

      {/* Client Companies Table with Full Edit + Shifts + Expiry Indicator */}
      <div className="card table-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
          <Building2 size={20} color="#2563eb" />
          <h3>All Registered Client Companies &amp; Shifts ({companies.length})</h3>
        </div>
        <table>
          <thead>
            <tr>
              <th>Company &amp; GSTIN</th>
              <th>Shifts &amp; Timings</th>
              <th>Company Admin</th>
              <th>Plan &amp; Quota</th>
              <th>Status</th>
              <th>Super Admin Controls</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((c) => (
              <tr key={c.id} style={{ background: c.id === activeCompanyId ? '#eff6ff' : '' }}>
                <td>
                  <strong>{c.company_name}</strong> ({c.company_code})
                  <div style={{ fontSize: '0.75rem', color: '#475569' }}>GST: {c.gst_number} • {c.city}</div>
                </td>
                <td style={{ fontSize: '0.75rem' }}>
                  {(c.shifts || []).map((sh, i) => (
                    <div key={i}>• {sh}</div>
                  ))}
                </td>
                <td style={{ fontSize: '0.8rem' }}>
                  <div><strong>{c.admin_name}</strong></div>
                  <div style={{ color: '#2563eb' }}>{c.admin_email}</div>
                </td>
                <td style={{ fontSize: '0.8rem' }}>
                  <div><strong>{c.plan_tier || 'Pro'}</strong> • {c.employee_count} / {c.max_employees || 100} Staff</div>
                  <div style={{ color: c.is_expired ? '#dc2626' : '#64748b', fontWeight: c.is_expired ? 700 : 400 }}>
                    {c.is_expired ? `Expired (${c.plan_expiry})` : `Till ${c.plan_expiry || '2027-12-31'}`}
                  </div>
                </td>
                <td>
                  <span className={`badge ${c.status === 'Active' && !c.is_expired ? 'present' : 'absent'}`}>
                    {c.is_expired ? 'Expired' : c.status}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '0.35rem 0.65rem', fontSize: '0.76rem' }}
                      onClick={() => onCompanyCreatedOrSwitched && onCompanyCreatedOrSwitched(c.id)}
                    >
                      {c.id === activeCompanyId ? 'Selected' : 'Switch'}
                    </button>
                    <button
                      type="button"
                      className="demo-chip"
                      style={{ padding: '0.35rem 0.55rem', background: '#eff6ff', borderColor: '#93c5fd', color: '#1d4ed8' }}
                      onClick={() => openFullCompanyEditor(c)}
                    >
                      <ShieldCheck size={13} /> Edit Company &amp; Shifts
                    </button>
                    <button type="button" className="demo-chip" style={{ padding: '0.35rem 0.55rem' }} onClick={() => handleResetCompanyAdminPass(c)}>
                      <KeyRound size={13} color="#d97706" /> Admin Pass
                    </button>
                    <button
                      type="button"
                      className="demo-chip"
                      style={{ padding: '0.35rem 0.55rem', color: c.status === 'Active' ? '#dc2626' : '#16a34a' }}
                      onClick={() => handleQuickToggleSuspend(c)}
                    >
                      <Power size={13} /> {c.status === 'Active' ? 'Suspend' : 'Activate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Cross-Company Live Attendance Editor */}
      <div className="card table-card" style={{ borderLeft: '4px solid #d97706' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldAlert size={20} color="#d97706" />
            <h3>Global Cross-Company Attendance Editor ({allAttendance.length} logs)</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>Date:</label>
            <input type="date" className="filter-select" value={attDateFilter} onChange={(e) => setAttDateFilter(e.target.value)} />
          </div>
        </div>

        {editingAtt && (
          <form onSubmit={handleSaveAttendanceOverride} style={{ background: '#fffbeb', padding: '1rem', borderRadius: '10px', border: '1px solid #fcd34d', marginBottom: '1rem', display: 'flex', gap: '0.6rem', flexWrap: 'wrap', alignItems: 'end' }}>
            <div className="input-group">
              <label>Company &amp; Employee</label>
              <input type="text" className="filter-select" value={`${editingAtt.company_name} — ${editingAtt.full_name}`} disabled />
            </div>
            <div className="input-group">
              <label>Check-In</label>
              <input type="text" className="filter-select" value={editingAtt.check_in} onChange={(e) => setEditingAtt({ ...editingAtt, check_in: e.target.value })} required />
            </div>
            <div className="input-group">
              <label>Check-Out</label>
              <input type="text" className="filter-select" value={editingAtt.check_out || ''} onChange={(e) => setEditingAtt({ ...editingAtt, check_out: e.target.value })} />
            </div>
            <div className="input-group">
              <label>Reg Hours</label>
              <input type="number" step="0.1" className="filter-select" style={{ width: '90px' }} value={editingAtt.worked_hours} onChange={(e) => setEditingAtt({ ...editingAtt, worked_hours: e.target.value })} />
            </div>
            <div className="input-group">
              <label>OT Hours</label>
              <input type="number" step="0.1" className="filter-select" style={{ width: '90px' }} value={editingAtt.overtime_hours} onChange={(e) => setEditingAtt({ ...editingAtt, overtime_hours: e.target.value })} />
            </div>
            <div className="input-group">
              <label>Status</label>
              <select className="filter-select" value={editingAtt.status} onChange={(e) => setEditingAtt({ ...editingAtt, status: e.target.value })}>
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Half-Day">Half-Day</option>
              </select>
            </div>
            <button type="submit" className="btn-primary">Save Override</button>
            <button type="button" className="demo-chip" onClick={() => setEditingAtt(null)}>Cancel</button>
          </form>
        )}

        <table>
          <thead>
            <tr>
              <th>Company &amp; Branch</th>
              <th>Employee</th>
              <th>In → Out</th>
              <th>Reg / OT</th>
              <th>Status</th>
              <th>Modify Attendance</th>
            </tr>
          </thead>
          <tbody>
            {allAttendance.length > 0 ? (
              allAttendance.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.company_name}</strong>
                    <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{r.branch_name || 'Head Office'} • {r.date}</div>
                  </td>
                  <td><strong>{r.full_name}</strong> ({r.emp_code})</td>
                  <td>{r.check_in} → {r.check_out || 'Active'}</td>
                  <td>{r.worked_hours}h / +{r.overtime_hours}h OT</td>
                  <td><span className={`badge ${r.status === 'Half-Day' ? 'pending' : r.status.toLowerCase()}`}>{r.status}</span></td>
                  <td>
                    <button type="button" className="demo-chip" onClick={() => setEditingAtt({ ...r })}>
                      <Edit3 size={13} color="#d97706" /> Edit Attendance
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: '#64748b' }}>
                  No attendance entries found across companies on {attDateFilter}.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Global Cross-Company Employee Directory & Modifier */}
      <div className="card table-card" style={{ borderLeft: '4px solid #7c3aed' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={20} color="#7c3aed" />
            <h3>All Companies Workforce Directory ({filteredGlobalEmployees.length})</h3>
          </div>
          <div className="search-box" style={{ maxWidth: '280px' }}>
            <Search size={15} color="#64748b" />
            <input type="text" placeholder="Search staff or company..." value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} />
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Company</th>
              <th>Emp ID &amp; Name</th>
              <th>Shift, Dept &amp; Role</th>
              <th>Salary</th>
              <th>Modify Details</th>
            </tr>
          </thead>
          <tbody>
            {filteredGlobalEmployees.map((emp) => (
              <tr key={emp.id}>
                <td>
                  <strong>{emp.company_name}</strong>
                  <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{emp.company_code}</div>
                </td>
                <td>
                  <strong>{emp.full_name}</strong> ({emp.emp_code})
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{emp.email}</div>
                </td>
                <td>
                  <div><strong>{emp.shift}</strong></div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{emp.department} • {emp.role}</div>
                </td>
                <td>₹{(emp.monthly_salary || 0).toLocaleString('en-IN')}</td>
                <td>
                  <button type="button" className="demo-chip" onClick={() => setEditingEmp({ ...emp })}>
                    <Edit3 size={13} color="#7c3aed" /> Edit Employee
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Onboard New Company + Company Admin + Plan Details */}
      <div className="card form-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
          <PlusCircle size={20} color="#2563eb" />
          <h3>Onboard New Client Company, GST &amp; Subscription Plan</h3>
        </div>

        <form onSubmit={handleCreateCompany} className="emp-form-grid">
          <div className="input-group">
            <label>Company Legal Name *</label>
            <input type="text" placeholder="e.g. Kushagra Enterprises Pvt. Ltd." value={compForm.company_name} onChange={(e) => setCompForm({ ...compForm, company_name: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Unique Company Code *</label>
            <input type="text" placeholder="e.g. KE-02" value={compForm.company_code} onChange={(e) => setCompForm({ ...compForm, company_code: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>GSTIN Number *</label>
            <input type="text" placeholder="07AABCK1234F1Z2" value={compForm.gst_number} onChange={(e) => setCompForm({ ...compForm, gst_number: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>PAN / CIN Number</label>
            <input type="text" placeholder="AABCK1234F" value={compForm.pan_number} onChange={(e) => setCompForm({ ...compForm, pan_number: e.target.value })} />
          </div>
          <div className="input-group">
            <label>Registered Office Address *</label>
            <input type="text" placeholder="Plot 45, Industrial Area" value={compForm.address} onChange={(e) => setCompForm({ ...compForm, address: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>City *</label>
            <input type="text" placeholder="New Delhi" value={compForm.city} onChange={(e) => setCompForm({ ...compForm, city: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>State *</label>
            <input type="text" placeholder="Delhi" value={compForm.state} onChange={(e) => setCompForm({ ...compForm, state: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Company Email *</label>
            <input type="email" placeholder="hr@kushagra.in" value={compForm.company_email} onChange={(e) => setCompForm({ ...compForm, company_email: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Company Phone *</label>
            <input type="text" placeholder="9811002233" value={compForm.company_phone} onChange={(e) => setCompForm({ ...compForm, company_phone: e.target.value })} required />
          </div>

          <div className="input-group">
            <label>Subscription Plan Tier *</label>
            <select value={compForm.plan_tier} onChange={(e) => setCompForm({ ...compForm, plan_tier: e.target.value })}>
              <option value="Starter">Starter</option>
              <option value="Pro">Pro</option>
              <option value="Enterprise">Enterprise</option>
            </select>
          </div>
          <div className="input-group">
            <label>Max Employee Quota *</label>
            <input type="number" min="1" value={compForm.max_employees} onChange={(e) => setCompForm({ ...compForm, max_employees: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Plan Expiry Date *</label>
            <input type="date" value={compForm.plan_expiry} onChange={(e) => setCompForm({ ...compForm, plan_expiry: e.target.value })} required />
          </div>

          <div style={{ gridColumn: '1 / -1', borderTop: '1px dashed #cbd5e1', paddingTop: '0.75rem', fontWeight: 700, fontSize: '0.88rem', color: '#1e3a8a' }}>
            Company Admin Credentials (Ready-to-Handover Login):
          </div>

          <div className="input-group">
            <label>Company Admin Name *</label>
            <input type="text" placeholder="e.g. Rajesh Sharma" value={compForm.admin_name} onChange={(e) => setCompForm({ ...compForm, admin_name: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Admin Login Email *</label>
            <input type="email" placeholder="admin@kushagra.in" value={compForm.admin_email} onChange={(e) => setCompForm({ ...compForm, admin_email: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Admin Mobile Phone *</label>
            <input type="text" placeholder="9876500112" value={compForm.admin_phone} onChange={(e) => setCompForm({ ...compForm, admin_phone: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>Admin Initial Password *</label>
            <input type="text" placeholder="Set initial password" value={compForm.admin_password} onChange={(e) => setCompForm({ ...compForm, admin_password: e.target.value })} required />
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.86rem', fontWeight: 600 }}>
              <input type="checkbox" checked={compForm.statutory_enabled} onChange={(e) => setCompForm({ ...compForm, statutory_enabled: e.target.checked })} />
              Enable Indian Statutory Payroll (EPF / ESIC / PT) by default
            </label>
            <button type="submit" className="btn-primary">Create Company &amp; Provision Admin</button>
          </div>
        </form>
      </div>

      {/* Global Broadcast & Remote Branch Location Manager */}
      <div className="attendance-grid">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <MapPin size={20} color="#16a34a" />
            <h3>{editingBranch ? `Edit Location: ${editingBranch.branch_name}` : 'Add / Edit Company Branch Location'}</h3>
          </div>

          <form onSubmit={handleSaveBranch} className="login-form">
            <div className="input-group">
              <label>Target Company</label>
              <select className="filter-select" value={branchForm.company_id} onChange={(e) => setBranchForm({ ...branchForm, company_id: e.target.value })}>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.company_name} ({c.company_code})</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
              <div className="input-group">
                <label>Branch Name *</label>
                <input type="text" className="filter-select" placeholder="e.g. Plant 2 / Warehouse" value={branchForm.branch_name} onChange={(e) => setBranchForm({ ...branchForm, branch_name: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>Unique Gate QR Code *</label>
                <input type="text" className="filter-select" placeholder="ATTENDIFY-AT01-BR02" value={branchForm.qr_code} onChange={(e) => setBranchForm({ ...branchForm, qr_code: e.target.value })} required />
              </div>
            </div>

            <div className="input-group">
              <label>Location Address *</label>
              <input type="text" className="filter-select" placeholder="Full branch address" value={branchForm.address} onChange={(e) => setBranchForm({ ...branchForm, address: e.target.value })} required />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
              <div className="input-group">
                <label>Latitude</label>
                <input type="number" step="any" className="filter-select" value={branchForm.office_lat} onChange={(e) => setBranchForm({ ...branchForm, office_lat: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Longitude</label>
                <input type="number" step="any" className="filter-select" value={branchForm.office_lng} onChange={(e) => setBranchForm({ ...branchForm, office_lng: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Radius (m)</label>
                <input type="number" className="filter-select" value={branchForm.radius_meters} onChange={(e) => setBranchForm({ ...branchForm, radius_meters: e.target.value })} />
              </div>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', fontWeight: 600 }}>
              <input type="checkbox" checked={branchForm.geo_enabled} onChange={(e) => setBranchForm({ ...branchForm, geo_enabled: e.target.checked })} />
              Enforce GPS Geo-Fence on this Location
            </label>

            <button type="submit" className="btn-primary" style={{ background: '#16a34a' }}>
              <Save size={15} /> {editingBranch ? 'Save Location Changes' : 'Add Branch Location'}
            </button>
          </form>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div className="card" style={{ borderLeft: '4px solid #2563eb' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.65rem' }}>
              <Megaphone size={19} color="#2563eb" />
              <h3>Global Notice Broadcast (To All Active Companies)</h3>
            </div>
            <form onSubmit={handleGlobalBroadcast} className="login-form">
              <input type="text" className="filter-select" placeholder="Announcement Title" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} required />
              <input type="text" className="filter-select" placeholder="Message for every client company..." value={broadcastMsg} onChange={(e) => setBroadcastMsg(e.target.value)} required />
              <button type="submit" className="btn-primary">Broadcast to All Companies</button>
            </form>
          </div>

          <div className="card table-card" style={{ marginBottom: 0 }}>
            <h3>All Active Company Locations ({branches.length})</h3>
            <table>
              <thead>
                <tr>
                  <th>Company &amp; Branch</th>
                  <th>Gate QR &amp; GPS</th>
                  <th>Edit</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.branch_name}</strong>
                      <div style={{ fontSize: '0.75rem', color: '#2563eb' }}>{b.company_name}</div>
                    </td>
                    <td style={{ fontSize: '0.75rem' }}>
                      <div><QrCode size={12} /> <code>{b.qr_code}</code></div>
                      <div style={{ color: '#64748b' }}>{b.office_lat}, {b.office_lng} ({b.radius_meters}m)</div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="demo-chip"
                        onClick={() => {
                          setEditingBranch(b);
                          setBranchForm({
                            company_id: b.company_id,
                            branch_name: b.branch_name,
                            branch_code: b.branch_code,
                            address: b.address,
                            qr_code: b.qr_code,
                            geo_enabled: Boolean(b.geo_enabled),
                            office_lat: b.office_lat,
                            office_lng: b.office_lng,
                            radius_meters: b.radius_meters
                          });
                        }}
                      >
                        <Edit3 size={13} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Immutable Super Admin Security & Override Audit Trail */}
      {overview?.audit_logs && (
        <div className="card table-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <History size={20} color="#0f172a" />
            <h3>Global Security &amp; Override Audit Trail ({overview.audit_logs.length})</h3>
          </div>
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Target Company</th>
                <th>Action</th>
                <th>Audit Details</th>
              </tr>
            </thead>
            <tbody>
              {overview.audit_logs.length > 0 ? (
                overview.audit_logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ fontSize: '0.76rem' }}>{log.created_at}</td>
                    <td style={{ fontSize: '0.78rem' }}>{log.actor_email}</td>
                    <td><strong>{log.company_name}</strong></td>
                    <td><span className="method-tag">{log.action_type}</span></td>
                    <td style={{ fontSize: '0.8rem', color: '#334155' }}>{log.details}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', color: '#64748b' }}>
                    No audit events logged yet.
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