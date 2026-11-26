import { useEffect, useState } from 'react';
import { BellRing, MessageCircle, Mail, Send, CheckCircle2, ClipboardCheck } from 'lucide-react';

export default function AlertsCenter({ token }) {
  const [employees, setEmployees] = useState([]);
  const [logs, setLogs] = useState([]);
  const [dailySummary, setDailySummary] = useState('');

  const [empCode, setEmpCode] = useState('');
  const [channel, setChannel] = useState('WhatsApp');
  const [alertType, setAlertType] = useState('Attendance / Shift Reminder');
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadData = () => {
    fetch('http://127.0.0.1:8000/api/employees', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setEmployees(data);
          if (data.length > 0 && !empCode) setEmpCode(data[0].emp_code);
        }
      });

    fetch('http://127.0.0.1:8000/api/alerts/logs', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setLogs(data);
      });

    fetch('http://127.0.0.1:8000/api/alerts/daily-summary', {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.summary_text) setDailySummary(data.summary_text);
      });
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const handleDispatch = async (e) => {
    e.preventDefault();
    setFeedback('');

    const res = await fetch('http://127.0.0.1:8000/api/alerts/dispatch', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        emp_code: empCode,
        channel,
        alert_type: alertType,
        message
      })
    });
    const data = await res.json();
    if (res.ok) {
      setFeedback(data.message);
      if (channel === 'WhatsApp') {
        const cleanPhone = (data.phone || '').replace(/\D/g, '');
        const waUrl = cleanPhone
          ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(message)}`
          : `https://wa.me/?text=${encodeURIComponent(message)}`;
        window.open(waUrl, '_blank');
      } else {
        window.open(`mailto:${data.email}?subject=${encodeURIComponent(alertType)}&body=${encodeURIComponent(message)}`, '_blank');
      }
      setMessage('');
      loadData();
    }
  };

  const shareDailySummaryWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(dailySummary)}`, '_blank');
  };

  return (
    <div>
      {feedback && (
        <div className="success-banner">
          <CheckCircle2 size={16} />
          <span>{feedback}</span>
        </div>
      )}

      <div className="attendance-grid">
        {/* Send Instant WhatsApp / Email Alert */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <BellRing size={20} color="#2563eb" />
            <h3>Dispatch WhatsApp / Email Alert</h3>
          </div>

          <form onSubmit={handleDispatch} className="login-form">
            <div className="input-group">
              <label>Recipient Employee</label>
              <select className="filter-select" value={empCode} onChange={(e) => setEmpCode(e.target.value)}>
                {employees.map((e) => (
                  <option key={e.id} value={e.emp_code}>
                    {e.emp_code} — {e.full_name} ({e.phone || e.email})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div className="input-group">
                <label>Channel</label>
                <select className="filter-select" value={channel} onChange={(e) => setChannel(e.target.value)}>
                  <option value="WhatsApp">WhatsApp</option>
                  <option value="Email">Official Email</option>
                </select>
              </div>

              <div className="input-group">
                <label>Alert Category</label>
                <select className="filter-select" value={alertType} onChange={(e) => setAlertType(e.target.value)}>
                  <option value="Attendance / Shift Reminder">Shift Reminder</option>
                  <option value="Late Arrival Notice">Late Arrival Notice</option>
                  <option value="Salary & Compliance Update">Salary Update</option>
                  <option value="Urgent HR Notice">Urgent HR Notice</option>
                </select>
              </div>
            </div>

            <div className="input-group">
              <label>Message Content *</label>
              <input
                type="text"
                className="filter-select"
                placeholder="Write message to send via WhatsApp or Email..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn-primary" style={{ background: channel === 'WhatsApp' ? '#16a34a' : '#2563eb' }}>
              {channel === 'WhatsApp' ? <MessageCircle size={16} /> : <Mail size={16} />}
              Send &amp; Log {channel} Alert
            </button>
          </form>
        </div>

        {/* Daily Evening Attendance Digest */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <ClipboardCheck size={20} color="#16a34a" />
            <h3>Daily Attendance Executive Summary</h3>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#64748b', marginBottom: '0.75rem' }}>
            Auto-compiled live report of Present, Late, and Absent staff for management sharing:
          </p>
          <pre
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '10px',
              padding: '0.9rem',
              fontSize: '0.82rem',
              whiteSpace: 'pre-wrap',
              fontFamily: 'inherit',
              marginBottom: '0.9rem'
            }}
          >
            {dailySummary || 'Compiling live summary...'}
          </pre>

          <button type="button" className="btn-primary" style={{ background: '#16a34a', width: '100%' }} onClick={shareDailySummaryWhatsApp}>
            <Send size={15} /> Forward Daily Summary on WhatsApp
          </button>
        </div>
      </div>

      {/* Automated Alert Audit Trail */}
      <div className="card table-card">
        <h3>Automated Alert &amp; Notification Audit Log ({logs.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Recipient</th>
              <th>Channel</th>
              <th>Category</th>
              <th>Message</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {logs.length > 0 ? (
              logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: '0.78rem' }}>{l.sent_at}</td>
                  <td><strong>{l.recipient_name}</strong> ({l.emp_code})</td>
                  <td><span className="method-tag">{l.channel}</span></td>
                  <td>{l.alert_type}</td>
                  <td style={{ maxWidth: '340px' }}>{l.message}</td>
                  <td><span className="badge present">{l.status}</span></td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="6" style={{ textAlign: 'center', color: '#64748b' }}>
                  No alerts dispatched yet. Late check-ins and Leave approvals will appear here automatically.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}