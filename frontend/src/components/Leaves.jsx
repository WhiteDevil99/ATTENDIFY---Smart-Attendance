import { useEffect, useState } from 'react';
import { CalendarPlus, Check, X, CheckCircle2, AlertCircle, Clock } from 'lucide-react';

const LEAVE_TYPES = ['Casual Leave', 'Sick Leave', 'Earned Leave', 'Work From Home'];

export default function Leaves({ token, user, onLeaveUpdate }) {
  const [leaves, setLeaves] = useState([]);
  const todayStr = new Date().toISOString().split('T')[0];

  const [formData, setFormData] = useState({
    leave_type: 'Casual Leave',
    start_date: todayStr,
    end_date: todayStr,
    reason: ''
  });

  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const isEmployee = user.role === 'Employee';
  const canApprove = ['Admin', 'HR', 'Manager'].includes(user.role);

  const fetchLeaves = () => {
    fetch('http://127.0.0.1:8000/api/leaves', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setLeaves(data);
      })
      .catch((err) => console.error('Failed to load leaves:', err));
  };

  useEffect(() => {
    fetchLeaves();
  }, [token]);

  const handleApply = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });

    const res = await fetch('http://127.0.0.1:8000/api/leaves', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(formData)
    });

    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not submit leave' });
      return;
    }

    setFeedback({ type: 'success', text: data.message });
    setFormData({
      leave_type: 'Casual Leave',
      start_date: todayStr,
      end_date: todayStr,
      reason: ''
    });
    fetchLeaves();
    if (onLeaveUpdate) onLeaveUpdate();
  };

  const handleDecision = async (leaveId, status) => {
    const res = await fetch(`http://127.0.0.1:8000/api/leaves/${leaveId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ status })
    });

    const data = await res.json();
    if (res.ok) {
      setFeedback({ type: 'success', text: data.message });
      fetchLeaves();
      if (onLeaveUpdate) onLeaveUpdate();
    }
  };

  const pendingCount = leaves.filter((l) => l.status === 'Pending').length;

  return (
    <div>
      {feedback.text && (
        <div className={feedback.type === 'error' ? 'error-banner' : 'success-banner'}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* VIEW 1: ONLY EMPLOYEE SEES THE APPLY FORM */}
      {isEmployee && (
        <div className="card form-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem' }}>
            <CalendarPlus size={20} color="#2563eb" />
            <h3>Apply for Leave</h3>
          </div>

          <form onSubmit={handleApply} className="emp-form-grid">
            <div className="input-group">
              <label>Leave Type *</label>
              <select
                value={formData.leave_type}
                onChange={(e) => setFormData({ ...formData, leave_type: e.target.value })}
              >
                {LEAVE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label>From Date *</label>
              <input
                type="date"
                value={formData.start_date}
                onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
                required
              />
            </div>

            <div className="input-group">
              <label>To Date *</label>
              <input
                type="date"
                value={formData.end_date}
                onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
                required
              />
            </div>

            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>Reason *</label>
              <input
                type="text"
                placeholder="Write reason for leave (sent to HR & Admin for approval)..."
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                required
              />
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn-primary">Submit Leave Request</button>
            </div>
          </form>
        </div>
      )}

      {/* VIEW 2: HR / ADMIN / MANAGER APPROVAL SUMMARY BANNER */}
      {canApprove && (
        <div className="card" style={{ marginBottom: '1.25rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 style={{ marginBottom: '4px' }}>Leave Approval Queue ({user.role} Portal)</h3>
            <p style={{ fontSize: '0.84rem', color: '#64748b' }}>
              Review leave applications submitted by employees and approve or reject them.
            </p>
          </div>
          <span className="badge pending" style={{ fontSize: '0.82rem', padding: '0.4rem 0.85rem' }}>
            <Clock size={14} style={{ marginRight: '5px' }} /> {pendingCount} Pending Approval
          </span>
        </div>
      )}

      {/* LEAVE REQUESTS TABLE */}
      <div className="card table-card">
        <h3>{canApprove ? `All Employee Leave Applications (${leaves.length})` : `My Leave Applications (${leaves.length})`}</h3>
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Leave Type</th>
              <th>Dates</th>
              <th>Reason</th>
              <th>Status</th>
              {canApprove && <th>HR / Admin Action</th>}
            </tr>
          </thead>
          <tbody>
            {leaves.length > 0 ? (
              leaves.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div><strong>{item.applicant_name}</strong></div>
                    <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{item.department}</div>
                  </td>
                  <td><span className="method-tag">{item.leave_type}</span></td>
                  <td>
                    <div><strong>{item.start_date}</strong></div>
                    {item.end_date !== item.start_date && (
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>to {item.end_date}</div>
                    )}
                  </td>
                  <td>{item.reason}</td>
                  <td>
                    <span className={`badge ${item.status.toLowerCase()}`}>
                      {item.status}
                    </span>
                  </td>
                  {canApprove && (
                    <td>
                      {item.status === 'Pending' ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button
                            className="approve-btn"
                            onClick={() => handleDecision(item.id, 'Approved')}
                          >
                            <Check size={14} /> Approve
                          </button>
                          <button
                            className="reject-btn"
                            onClick={() => handleDecision(item.id, 'Rejected')}
                          >
                            <X size={14} /> Reject
                          </button>
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>
                          {item.status}
                        </span>
                      )}
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={canApprove ? 6 : 5} style={{ textAlign: 'center', color: '#64748b' }}>
                  {isEmployee
                    ? 'You have not applied for any leave yet.'
                    : 'No employee leave requests pending right now.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}