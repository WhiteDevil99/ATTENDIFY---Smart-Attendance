import { useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Trash2,
  Edit3,
  X,
  Briefcase,
  FolderPlus,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck
} from 'lucide-react';
import { API_BASE_URL } from '../config';

const DEFAULT_SHIFTS = [
  'Morning (09:00 - 18:00)',
  'General (10:00 - 19:00)',
  'Evening (14:00 - 23:00)',
  'Night (22:00 - 07:00)'
];

const ROLES = ['Employee', 'Manager', 'HR', 'Admin'];

const PERMISSION_LIST = [
  { key: 'view_employees', label: 'View Staff Directory' },
  { key: 'manage_departments', label: 'Create Departments' },
  { key: 'mark_staff_attendance', label: 'Mark Other Staff Attendance' },
  { key: 'approve_leaves', label: 'Approve / Reject Leaves' },
  { key: 'manage_payroll', label: 'Payroll, Advances & Offs' },
  { key: 'view_all_reports', label: 'View All Slips & Excel' },
  { key: 'manage_alerts', label: 'Notices & WhatsApp Alerts' }
];

const ROLE_PRESETS = {
  Admin: {
    view_employees: true,
    manage_departments: true,
    mark_staff_attendance: true,
    approve_leaves: true,
    manage_payroll: true,
    view_all_reports: true,
    manage_alerts: true
  },
  HR: {
    view_employees: true,
    manage_departments: true,
    mark_staff_attendance: true,
    approve_leaves: true,
    manage_payroll: true,
    view_all_reports: true,
    manage_alerts: true
  },
  Manager: {
    view_employees: true,
    manage_departments: false,
    mark_staff_attendance: true,
    approve_leaves: true,
    manage_payroll: false,
    view_all_reports: true,
    manage_alerts: true
  },
  Employee: {
    view_employees: false,
    manage_departments: false,
    mark_staff_attendance: false,
    approve_leaves: false,
    manage_payroll: false,
    view_all_reports: false,
    manage_alerts: false
  }
};

export default function Employees({
  token,
  companyId,
  companyShifts,
  userRole,
  userPermissions = {},
  onEmployeeChange
}) {
  const availableShifts =
    Array.isArray(companyShifts) && companyShifts.length > 0
      ? companyShifts
      : DEFAULT_SHIFTS;

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showDeptBox, setShowDeptBox] = useState(false);
  const [newDeptName, setNewDeptName] = useState('');

  const [permModalEmp, setPermModalEmp] = useState(null);
  const [modalPerms, setModalPerms] = useState({});

  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const cidQuery = companyId ? `?company_id=${companyId}` : '';

  const [formData, setFormData] = useState({
    emp_code: '',
    full_name: '',
    email: '',
    phone: '',
    department: 'Management',
    designation: '',
    shift: availableShifts[0] || DEFAULT_SHIFTS[0],
    role: 'Employee',
    monthly_salary: 30000,
    password: '',
    permissions: { ...ROLE_PRESETS.Employee }
  });

  const isAdmin = userRole === 'Admin' || userRole === 'SuperAdmin';
  const canCreateDept = isAdmin || Boolean(userPermissions.manage_departments);

  const getNextEmpCode = (empList) => {
    const nums = empList
      .map((e) => parseInt((e.emp_code || '').replace(/\D/g, ''), 10))
      .filter((n) => !isNaN(n));
    const maxNum = nums.length > 0 ? Math.max(...nums) : 1000;
    return `EMP-${maxNum + 1}`;
  };

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789@#$';
    let pass = '';
    for (let i = 0; i < 8; i++) {
      pass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return pass;
  };

  const fetchEmployees = () => {
    fetch(`${API_BASE_URL}/api/employees${cidQuery}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setEmployees(data);
        else setEmployees([]);
      })
      .catch((err) => console.error('Error loading employees:', err));
  };

  const fetchDepartments = () => {
    fetch(`${API_BASE_URL}/api/departments${cidQuery}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setDepartments(data);
          if (data.length > 0 && !editingId) {
            setFormData((prev) => ({
              ...prev,
              department: data.some((d) => d.name === prev.department) ? prev.department : data[0].name
            }));
          }
        } else {
          setDepartments([]);
        }
      })
      .catch((err) => console.error('Error loading departments:', err));
  };

  useEffect(() => {
    setDeptFilter('All');
    setSearch('');
    setShowForm(false);
    setEditingId(null);
    setFeedback({ type: '', text: '' });
    setFormData((prev) => ({
      ...prev,
      shift: availableShifts[0] || DEFAULT_SHIFTS[0]
    }));
    fetchEmployees();
    fetchDepartments();
  }, [token, companyId]);

  const resetForm = () => {
    setFormData({
      emp_code: '',
      full_name: '',
      email: '',
      phone: '',
      department: departments[0]?.name || 'Management',
      designation: '',
      shift: availableShifts[0] || DEFAULT_SHIFTS[0],
      role: 'Employee',
      monthly_salary: 30000,
      password: '',
      permissions: { ...ROLE_PRESETS.Employee }
    });
    setEditingId(null);
    setShowForm(false);
  };

  const handleOpenAdd = () => {
    if (showForm && !editingId) {
      resetForm();
      return;
    }
    setEditingId(null);
    setFormData({
      emp_code: getNextEmpCode(employees),
      full_name: '',
      email: '',
      phone: '',
      department: departments[0]?.name || 'Management',
      designation: '',
      shift: availableShifts[0] || DEFAULT_SHIFTS[0],
      role: 'Employee',
      monthly_salary: 30000,
      password: '',
      permissions: { ...ROLE_PRESETS.Employee }
    });
    setFeedback({ type: '', text: '' });
    setShowForm(true);
  };

  const handleStartEdit = (emp) => {
    setEditingId(emp.id);
    setFormData({
      emp_code: emp.emp_code,
      full_name: emp.full_name,
      email: emp.email,
      phone: emp.phone || '',
      department: emp.department,
      designation: emp.designation,
      shift: emp.shift || availableShifts[0] || DEFAULT_SHIFTS[0],
      role: emp.role || 'Employee',
      monthly_salary: emp.monthly_salary || 30000,
      password: '',
      permissions: emp.permissions || { ...ROLE_PRESETS[emp.role || 'Employee'] }
    });
    setFeedback({ type: '', text: '' });
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRoleDropdownChange = (newRole) => {
    setFormData((prev) => ({
      ...prev,
      role: newRole,
      permissions: { ...(ROLE_PRESETS[newRole] || ROLE_PRESETS.Employee) }
    }));
  };

  const toggleFormPermission = (key) => {
    setFormData((prev) => ({
      ...prev,
      permissions: {
        ...prev.permissions,
        [key]: !prev.permissions[key]
      }
    }));
  };

  const handleSaveEmployee = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    if (!editingId && formData.password.trim().length < 4) {
      setFeedback({ type: 'error', text: 'Admin must create an initial password (minimum 4 characters).' });
      return;
    }

    const url = editingId
      ? `${API_BASE_URL}/api/employees/${editingId}${cidQuery}`
      : `${API_BASE_URL}/api/employees${cidQuery}`;
    const method = editingId ? 'PUT' : 'POST';

    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        ...formData,
        monthly_salary: Number(formData.monthly_salary) || 30000
      })
    });

    const data = await response.json();
    if (!response.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not save employee' });
      return;
    }

    setFeedback({
      type: 'success',
      text: data.message || (editingId ? `Updated ${formData.full_name}'s profile!` : 'New employee created!')
    });
    resetForm();
    fetchEmployees();
    if (onEmployeeChange) onEmployeeChange();
  };

  const openPermissionModal = (emp) => {
    setPermModalEmp(emp);
    setModalPerms(emp.permissions || { ...ROLE_PRESETS[emp.role || 'Employee'] });
  };

  const saveModalPermissions = async () => {
    if (!permModalEmp) return;
    const res = await fetch(`${API_BASE_URL}/api/employees/${permModalEmp.id}/permissions${cidQuery}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ permissions: modalPerms })
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not update permissions' });
      return;
    }
    setFeedback({ type: 'success', text: data.message });
    setPermModalEmp(null);
    fetchEmployees();
    if (onEmployeeChange) onEmployeeChange();
  };

  const handleAdminResetPassword = async (emp) => {
    const newPass = window.prompt(
      `Admin Password Reset for ${emp.full_name} (${emp.email}) — Enter new password:`,
      ''
    );
    if (!newPass || !newPass.trim()) return;

    const res = await fetch(`${API_BASE_URL}/api/employees/${emp.id}/reset-password${cidQuery}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ new_password: newPass.trim() })
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Password reset failed' });
      return;
    }
    setFeedback({ type: 'success', text: data.message });
  };

  const handleCreateDepartment = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    const res = await fetch(`${API_BASE_URL}/api/departments${cidQuery}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ name: newDeptName })
    });

    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not create department' });
      return;
    }

    setFeedback({ type: 'success', text: data.message });
    setFormData((prev) => ({ ...prev, department: newDeptName.trim() }));
    setNewDeptName('');
    setShowDeptBox(false);
    fetchDepartments();
  };

  const handleDelete = async (id, name) => {
    if (!window.confirm(`Remove ${name} from this company?`)) return;

    const res = await fetch(`${API_BASE_URL}/api/employees/${id}${cidQuery}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not remove employee' });
      return;
    }
    fetchEmployees();
    if (onEmployeeChange) onEmployeeChange();
  };

  const filteredEmployees = employees.filter((emp) => {
    const matchesSearch =
      emp.full_name.toLowerCase().includes(search.toLowerCase()) ||
      emp.emp_code.toLowerCase().includes(search.toLowerCase()) ||
      emp.designation.toLowerCase().includes(search.toLowerCase());
    const matchesDept = deptFilter === 'All' || emp.department === deptFilter;
    return matchesSearch && matchesDept;
  });

  return (
    <div>
      {feedback.text && (
        <div className={feedback.type === 'error' ? 'error-banner' : 'success-banner'}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {permModalEmp && isAdmin && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '1rem' }}
        >
          <div className="card" style={{ width: '100%', maxWidth: '460px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={20} color="#2563eb" />
                <h3>Assign Permissions: {permModalEmp.full_name}</h3>
              </div>
              <button type="button" className="demo-chip" onClick={() => setPermModalEmp(null)}><X size={14} /></button>
            </div>
            <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.9rem' }}>
              Select exact system modules <strong>{permModalEmp.full_name} ({permModalEmp.emp_code})</strong> is allowed to access:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1.2rem' }}>
              {PERMISSION_LIST.map((p) => (
                <label
                  key={p.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: modalPerms[p.key] ? '#eff6ff' : '#f8fafc',
                    cursor: 'pointer',
                    fontSize: '0.86rem',
                    fontWeight: 600
                  }}
                >
                  <span>{p.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(modalPerms[p.key])}
                    onChange={() => setModalPerms({ ...modalPerms, [p.key]: !modalPerms[p.key] })}
                    style={{ width: '17px', height: '17px' }}
                  />
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="demo-chip" onClick={() => setPermModalEmp(null)}>Cancel</button>
              <button type="button" className="btn-primary" onClick={saveModalPermissions}>Save Permissions</button>
            </div>
          </div>
        </div>
      )}

      {!isAdmin && (
        <div className="card" style={{ marginBottom: '1rem', background: '#eff6ff', borderColor: '#bfdbfe', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#1e40af' }}>
          <ShieldAlert size={18} />
          <span>View-Only Directory: Only <strong>Admin</strong> can create employees, set first passwords, and assign module permissions.</span>
        </div>
      )}

      <div className="toolbar-row">
        <div className="search-box">
          <Search size={16} color="#64748b" />
          <input
            type="text"
            placeholder="Search by name, ID (EMP-1000), or role..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <select
          className="filter-select"
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
        >
          <option value="All">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.name}>{d.name}</option>
          ))}
        </select>

        {canCreateDept && (
          <button
            type="button"
            className="demo-chip"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '0.62rem 0.9rem', fontSize: '0.86rem' }}
            onClick={() => setShowDeptBox(!showDeptBox)}
          >
            <FolderPlus size={16} /> New Department
          </button>
        )}

        {isAdmin && (
          <button className="btn-primary add-emp-btn" onClick={handleOpenAdd}>
            {showForm && !editingId ? <><X size={16} /> Close Form</> : <><UserPlus size={16} /> Add Employee &amp; Permissions</>}
          </button>
        )}
      </div>

      {showDeptBox && canCreateDept && (
        <div className="card form-card" style={{ borderLeftColor: '#16a34a' }}>
          <h3 style={{ marginBottom: '0.75rem' }}>Create New Department</h3>
          <form onSubmit={handleCreateDepartment} style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <input
              type="text"
              className="filter-select"
              style={{ flex: 1, minWidth: '220px' }}
              placeholder="e.g. Finance, Customer Support, Logistics..."
              value={newDeptName}
              onChange={(e) => setNewDeptName(e.target.value)}
              required
            />
            <button type="submit" className="btn-primary" style={{ background: '#16a34a' }}>
              Save Department
            </button>
            <button type="button" className="demo-chip" onClick={() => setShowDeptBox(false)}>
              Cancel
            </button>
          </form>
        </div>
      )}

      {showForm && isAdmin && (
        <div className="card form-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3>{editingId ? `Edit Profile & Permissions (${formData.emp_code})` : 'Admin: Register Employee, Password & Custom Permissions'}</h3>
            <button type="button" className="demo-chip" onClick={resetForm}>
              <X size={14} /> Cancel
            </button>
          </div>

          <form onSubmit={handleSaveEmployee} className="emp-form-grid">
            <div className="input-group">
              <label>Employee ID *</label>
              <input
                type="text"
                value={formData.emp_code}
                onChange={(e) => setFormData({ ...formData, emp_code: e.target.value })}
                required
              />
            </div>

            <div className="input-group">
              <label>Full Name *</label>
              <input
                type="text"
                placeholder="e.g. Neha Gupta"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                required
              />
            </div>

            <div className="input-group">
              <label>Work Email (Login ID) *</label>
              <input
                type="email"
                placeholder="neha@company.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>

            <div className="input-group">
              <label>Registered Phone (For Recovery) *</label>
              <input
                type="text"
                placeholder="9876543215"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                required
              />
            </div>

            {!editingId && (
              <div className="input-group">
                <label>Create First Password (Admin) *</label>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <input
                    type="text"
                    style={{ flex: 1 }}
                    placeholder="Type initial password..."
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    required
                  />
                  <button
                    type="button"
                    className="demo-chip"
                    title="Auto-fill Strong Password"
                    onClick={() => setFormData({ ...formData, password: generateRandomPassword() })}
                  >
                    <RefreshCw size={14} />
                  </button>
                </div>
              </div>
            )}

            <div className="input-group">
              <label>Department *</label>
              <select
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.name}>{d.name}</option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label>Designation *</label>
              <input
                type="text"
                placeholder="e.g. Supervisor"
                value={formData.designation}
                onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                required
              />
            </div>

            <div className="input-group">
              <label>Base Role Preset *</label>
              <select
                value={formData.role}
                onChange={(e) => handleRoleDropdownChange(e.target.value)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label>Assigned Shift *</label>
              <select
                value={formData.shift}
                onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
              >
                {availableShifts.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
                {!availableShifts.includes(formData.shift) && (
                  <option value={formData.shift}>{formData.shift}</option>
                )}
              </select>
            </div>

            <div className="input-group">
              <label>Monthly Base Salary (₹) *</label>
              <input
                type="number"
                min="0"
                step="500"
                value={formData.monthly_salary}
                onChange={(e) => setFormData({ ...formData, monthly_salary: e.target.value })}
                required
              />
            </div>

            {formData.role !== 'Admin' && (
              <div style={{ gridColumn: '1 / -1', background: '#f8fafc', padding: '0.95rem', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: '0.6rem', color: '#0f172a' }}>
                  Custom Module Permissions (Admin Decision):
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.5rem' }}>
                  {PERMISSION_LIST.map((p) => (
                    <label
                      key={p.key}
                      style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.82rem', fontWeight: 500, cursor: 'pointer' }}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(formData.permissions[p.key])}
                        onChange={() => toggleFormPermission(p.key)}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" className="demo-chip" onClick={resetForm}>Cancel</button>
              <button type="submit" className="btn-primary">
                {editingId ? 'Save Profile & Permissions' : 'Create Employee & Assign Access'}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="card table-card">
        <h3>Workforce Directory &amp; Active Permissions ({filteredEmployees.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Emp ID</th>
              <th>Name, Email &amp; Phone</th>
              <th>Shift, Dept &amp; Role</th>
              <th>Assigned Permissions</th>
              {isAdmin && <th>Admin Controls</th>}
            </tr>
          </thead>
          <tbody>
            {filteredEmployees.map((emp) => {
              const activePermCount = Object.values(emp.permissions || {}).filter(Boolean).length;
              return (
                <tr key={emp.id}>
                  <td><strong>{emp.emp_code}</strong></td>
                  <td>
                    <div><strong>{emp.full_name}</strong></div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{emp.email}</div>
                    {emp.phone && <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>📞 {emp.phone}</div>}
                  </td>
                  <td>
                    <div style={{ fontWeight: 600, color: '#0f172a' }}>{emp.shift}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem', marginTop: '2px' }}>
                      <Briefcase size={13} color="#2563eb" /> {emp.department}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: '#64748b' }}>{emp.designation} • <strong>{emp.role}</strong></div>
                    <div style={{ fontSize: '0.75rem', color: '#0f172a', marginTop: '2px' }}>
                      ₹{(emp.monthly_salary || 30000).toLocaleString('en-IN')}/mo
                    </div>
                  </td>
                  <td>
                    {emp.role === 'Admin' ? (
                      <span className="badge present">Full Root Access (All 7)</span>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '250px' }}>
                        {activePermCount === 0 ? (
                          <span style={{ fontSize: '0.76rem', color: '#64748b' }}>Self-Service Only (Own QR, Leaves &amp; Slip)</span>
                        ) : (
                          PERMISSION_LIST.filter((p) => emp.permissions?.[p.key]).map((p) => (
                            <span key={p.key} className="method-tag" style={{ fontSize: '0.7rem', padding: '0.16rem 0.45rem' }}>
                              {p.label}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </td>
                  {isAdmin && (
                    <td>
                      <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                        {emp.role !== 'Admin' && (
                          <button
                            className="demo-chip"
                            title="Assign Custom Permissions"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.35rem 0.55rem', background: '#eff6ff', borderColor: '#93c5fd', color: '#1d4ed8' }}
                            onClick={() => openPermissionModal(emp)}
                          >
                            <ShieldCheck size={13} /> Permissions
                          </button>
                        )}
                        <button
                          className="demo-chip"
                          title="Edit Profile"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.35rem 0.55rem' }}
                          onClick={() => handleStartEdit(emp)}
                        >
                          <Edit3 size={13} color="#2563eb" /> Edit
                        </button>
                        <button
                          className="demo-chip"
                          title="Reset Login Password"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.35rem 0.55rem' }}
                          onClick={() => handleAdminResetPassword(emp)}
                        >
                          <KeyRound size={13} color="#d97706" /> Reset Pass
                        </button>
                        {emp.role !== 'Admin' && (
                          <button
                            className="icon-delete-btn"
                            title="Delete Employee"
                            onClick={() => handleDelete(emp.id, emp.full_name)}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}