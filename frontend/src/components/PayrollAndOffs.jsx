import { useEffect, useState } from 'react';
import {
  IndianRupee,
  CalendarOff,
  PlusCircle,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Wallet,
  CalendarCheck,
  MapPin,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';

export default function PayrollAndOffs({ token, onUpdate }) {
  const currentMonthStr = new Date().toISOString().slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr);
  const [payroll, setPayroll] = useState(null);
  const [statutoryEnabled, setStatutoryEnabled] = useState(true);
  const [companyOffs, setCompanyOffs] = useState([]);
  const [advances, setAdvances] = useState([]);
  const [employees, setEmployees] = useState([]);

  // Manual Advance Entry States
  const [advEmpCode, setAdvEmpCode] = useState('');
  const [advAmount, setAdvAmount] = useState('');
  const [advNote, setAdvNote] = useState('');

  // Company Off States
  const [offDate, setOffDate] = useState('');
  const [offTitle, setOffTitle] = useState('');

  // Geo-Fencing States
  const [geo, setGeo] = useState({ enabled: false, office_lat: 28.6139, office_lng: 77.2090, radius_meters: 150 });
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const loadAll = () => {
    fetch(`http://127.0.0.1:8000/api/payroll/summary?month=${selectedMonth}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        setPayroll(data);
        if (typeof data.statutory_enabled === 'boolean') {
          setStatutoryEnabled(data.statutory_enabled);
        }
      });

    fetch(`http://127.0.0.1:8000/api/advances?month=${selectedMonth}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setAdvances(data);
      });

    fetch('http://127.0.0.1:8000/api/employees', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setEmployees(data);
          if (data.length > 0 && !advEmpCode) setAdvEmpCode(data[0].emp_code);
        }
      });

    fetch('http://127.0.0.1:8000/api/company-offs', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setCompanyOffs(data);
      });

    fetch('http://127.0.0.1:8000/api/settings/geofence', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (data && typeof data.enabled !== 'undefined') {
          setGeo({ ...data, enabled: Boolean(data.enabled) });
        }
      });
  };

  useEffect(() => {
    loadAll();
  }, [token, selectedMonth]);

  const handleToggleStatutory = async () => {
    const nextState = !statutoryEnabled;
    const res = await fetch('http://127.0.0.1:8000/api/settings/payroll', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ statutory_enabled: nextState })
    });
    const data = await res.json();
    if (res.ok) {
      setStatutoryEnabled(nextState);
      setFeedback({ type: 'success', text: data.message });
      loadAll();
      if (onUpdate) onUpdate();
    }
  };

  const handleAddAdvance = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    const res = await fetch('http://127.0.0.1:8000/api/advances', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        emp_code: advEmpCode,
        month: selectedMonth,
        amount: Number(advAmount),
        note: advNote || 'Cash / Bank Salary Advance'
      })
    });

    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not record advance' });
      return;
    }

    setFeedback({ type: 'success', text: `${data.message} — Will be auto-debited from ${selectedMonth} Net Salary.` });
    setAdvAmount('');
    setAdvNote('');
    loadAll();
    if (onUpdate) onUpdate();
  };

  const handleDeleteAdvance = async (advId) => {
    if (!window.confirm('Delete this advance entry?')) return;
    await fetch(`http://127.0.0.1:8000/api/advances/${advId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    loadAll();
    if (onUpdate) onUpdate();
  };

  const handleAddCompanyOff = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    const res = await fetch('http://127.0.0.1:8000/api/company-offs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ off_date: offDate, title: offTitle })
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Error adding off' });
      return;
    }
    setFeedback({ type: 'success', text: data.message });
    setOffDate('');
    setOffTitle('');
    loadAll();
    if (onUpdate) onUpdate();
  };

  const handleAutoSundays = async () => {
    const res = await fetch('http://127.0.0.1:8000/api/company-offs/auto-sundays', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ month: selectedMonth })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      loadAll();
      if (onUpdate) onUpdate();
    }
  };

  const handleDeleteOff = async (offId) => {
    await fetch(`http://127.0.0.1:8000/api/company-offs/${offId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` }
    });
    loadAll();
    if (onUpdate) onUpdate();
  };

  const handleSaveGeo = async (e) => {
    e.preventDefault();
    const res = await fetch('http://127.0.0.1:8000/api/settings/geofence', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        enabled: geo.enabled,
        office_lat: Number(geo.office_lat),
        office_lng: Number(geo.office_lng),
        radius_meters: Number(geo.radius_meters)
      })
    });
    const data = await res.json();
    if (res.ok) setFeedback({ type: 'success', text: data.message });
  };

  return (
    <div>
      {feedback.text && (
        <div className={feedback.type === 'error' ? 'error-banner' : 'success-banner'}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Month & Statutory Mode Switch Bar */}
      <div className="toolbar-row" style={{ justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '0.88rem', fontWeight: 700 }}>Payroll Month:</label>
          <input
            type="month"
            className="filter-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
          />

          <button type="button" className="btn-primary" style={{ background: '#0f172a' }} onClick={handleAutoSundays}>
            <CalendarCheck size={16} /> Auto-Mark All Sundays OFF
          </button>
        </div>

        {/* Statutory ON / OFF Toggle */}
        <button
          type="button"
          onClick={handleToggleStatutory}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0.6rem 1rem',
            borderRadius: '10px',
            border: '1.5px solid',
            borderColor: statutoryEnabled ? '#2563eb' : '#16a34a',
            background: statutoryEnabled ? '#eff6ff' : '#f0fdf4',
            color: statutoryEnabled ? '#1d4ed8' : '#15803d',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer'
          }}
        >
          {statutoryEnabled ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
          {statutoryEnabled
            ? 'Statutory Mode: ON (EPF / ESIC / PT Active)'
            : 'Statutory Mode: OFF (Direct Hours & Days Pay)'}
        </button>
      </div>

      {/* Manual Staff Advance Entry Section */}
      <div className="attendance-grid">
        <div className="card" style={{ borderLeft: '4px solid #dc2626' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.75rem' }}>
            <Wallet size={20} color="#dc2626" />
            <h3>Manual Staff Advance Entry (Salary Debit)</h3>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.9rem' }}>
            Enter any cash/UPI/bank advance taken by staff in <strong>{selectedMonth}</strong>. It will be automatically deducted from their monthly Net Pay Slip.
          </p>

          <form onSubmit={handleAddAdvance} className="login-form">
            <div className="input-group">
              <label>Select Employee *</label>
              <select
                className="filter-select"
                style={{ width: '100%' }}
                value={advEmpCode}
                onChange={(e) => setAdvEmpCode(e.target.value)}
                required
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.emp_code}>
                    {emp.emp_code} — {emp.full_name} ({emp.department})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="input-group">
                <label>Advance Amount (₹) *</label>
                <input
                  type="number"
                  min="1"
                  step="50"
                  className="filter-select"
                  placeholder="e.g. 5000"
                  value={advAmount}
                  onChange={(e) => setAdvAmount(e.target.value)}
                  required
                />
              </div>

              <div className="input-group">
                <label>Payment Note / Reason</label>
                <input
                  type="text"
                  className="filter-select"
                  placeholder="e.g. Medical / Cash Advance"
                  value={advNote}
                  onChange={(e) => setAdvNote(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" style={{ background: '#dc2626' }}>
              <PlusCircle size={16} /> Record Advance &amp; Debit from Salary
            </button>
          </form>
        </div>

        {/* Advance Ledger for Selected Month */}
        <div className="card table-card">
          <h3>Advances Issued in {selectedMonth} ({advances.length})</h3>
          {advances.length > 0 ? (
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Date</th>
                  <th>Note</th>
                  <th>Debit Amount</th>
                  <th>Remove</th>
                </tr>
              </thead>
              <tbody>
                {advances.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.full_name}</strong>
                      <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{a.emp_code}</div>
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>{a.created_at}</td>
                    <td style={{ fontSize: '0.8rem', color: '#475569' }}>{a.note || 'Advance'}</td>
                    <td style={{ color: '#dc2626', fontWeight: 700 }}>- ₹{a.amount.toLocaleString('en-IN')}</td>
                    <td>
                      <button className="icon-delete-btn" title="Delete Advance" onClick={() => handleDeleteAdvance(a.id)}>
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.5rem' }}>
              No advances recorded for {selectedMonth} yet.
            </p>
          )}
        </div>
      </div>

      {/* Live Monthly Payroll & Advance Debit Preview */}
      {payroll && (
        <div className="card table-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <IndianRupee size={20} color="#16a34a" />
              <h3>
                Monthly Salary Sheet ({selectedMonth}) —{' '}
                <span style={{ color: '#2563eb' }}>
                  {statutoryEnabled ? 'Statutory Mode' : 'Direct Hours & Days Mode'}
                </span>
              </h3>
            </div>
            <span className="method-tag">
              {payroll.company_on_days} Working Days • {payroll.company_off_days} Company Offs
            </span>
          </div>

          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Base Salary</th>
                <th>Earned (Hours + OT)</th>
                {statutoryEnabled && <th>EPF + ESIC + PT</th>}
                <th>Advance Debit</th>
                <th>Net In-Hand</th>
              </tr>
            </thead>
            <tbody>
              {payroll.employees.map((e) => (
                <tr key={e.emp_code}>
                  <td>
                    <strong>{e.full_name}</strong>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {e.emp_code} • {e.days_present_on}d ({e.total_on_hours}h ON + {e.total_ot_hours}h OT)
                    </div>
                  </td>
                  <td>₹{e.monthly_salary.toLocaleString('en-IN')}</td>
                  <td>₹{e.gross_earned.toLocaleString('en-IN')}</td>
                  {statutoryEnabled && (
                    <td style={{ color: '#b45309' }}>- ₹{e.total_statutory_deduction.toLocaleString('en-IN')}</td>
                  )}
                  <td style={{ color: '#dc2626', fontWeight: 700 }}>
                    - ₹{e.advance_deduction.toLocaleString('en-IN')}
                  </td>
                  <td style={{ color: '#16a34a', fontWeight: 800, fontSize: '0.96rem' }}>
                    ₹{e.net_payable_salary.toLocaleString('en-IN')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Company Offs & GPS Geo-Fencing */}
      <div className="attendance-grid">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.8rem' }}>
            <CalendarOff size={19} color="#2563eb" />
            <h3>Declare Company Holiday / Off</h3>
          </div>
          <form onSubmit={handleAddCompanyOff} style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <input type="date" className="filter-select" value={offDate} onChange={(e) => setOffDate(e.target.value)} required />
            <input type="text" className="filter-select" style={{ flex: 1 }} placeholder="Holiday title (e.g. Diwali)" value={offTitle} onChange={(e) => setOffTitle(e.target.value)} required />
            <button type="submit" className="btn-primary">Add Off</button>
          </form>

          <div style={{ maxHeight: '180px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {companyOffs.map((o) => (
              <div key={o.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#f8fafc', padding: '0.5rem 0.75rem', borderRadius: '8px', border: '1px solid #e2e8f0', fontSize: '0.83rem' }}>
                <span><strong>{o.off_date}</strong> — {o.title}</span>
                <button className="icon-delete-btn" onClick={() => handleDeleteOff(o.id)}><Trash2 size={13} /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.8rem' }}>
            <MapPin size={19} color="#2563eb" />
            <h3>Office GPS Geo-Fencing Lock</h3>
          </div>
          <form onSubmit={handleSaveGeo} className="login-form">
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', fontWeight: 600 }}>
              <input type="checkbox" checked={geo.enabled} onChange={(e) => setGeo({ ...geo, enabled: e.target.checked })} />
              Enforce Office Radius Lock for QR Check-In
            </label>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.5rem' }}>
              <div className="input-group">
                <label>Latitude</label>
                <input type="number" step="any" className="filter-select" value={geo.office_lat} onChange={(e) => setGeo({ ...geo, office_lat: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Longitude</label>
                <input type="number" step="any" className="filter-select" value={geo.office_lng} onChange={(e) => setGeo({ ...geo, office_lng: e.target.value })} />
              </div>
              <div className="input-group">
                <label>Radius (m)</label>
                <input type="number" className="filter-select" value={geo.radius_meters} onChange={(e) => setGeo({ ...geo, radius_meters: e.target.value })} />
              </div>
            </div>

            <button type="submit" className="btn-primary">Save GPS Settings</button>
          </form>
        </div>
      </div>
    </div>
  );
}