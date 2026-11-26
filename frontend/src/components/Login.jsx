import { useState } from 'react';
import { ShieldCheck, Lock, Mail, AlertCircle, KeyRound, ArrowLeft, CheckCircle2 } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || 'https://attendify-smart-attendance.onrender.com').replace(/\/$/, '');

export default function Login({ onLoginSuccess }) {
  const [mode, setMode] = useState('login'); // 'login' or 'forgot'
  const [email, setEmail] = useState('superadmin@attendify.com');
  const [password, setPassword] = useState('super123');

  // Forgot password fields
  const [resetEmail, setResetEmail] = useState('');
  const [resetEmpCode, setResetEmpCode] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.detail || 'Authentication failed');
      }

      localStorage.setItem('attendify_token', data.access_token);
      localStorage.setItem('attendify_user', JSON.stringify(data.user));
      onLoginSuccess(data.user, data.access_token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail,
          emp_code: resetEmpCode,
          phone: resetPhone,
          new_password: newPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Verification failed');

      setSuccessMsg(data.message);
      setEmail(resetEmail);
      setPassword(newPassword);
      setMode('login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fillDemoAccount = (demoEmail, demoPass) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="login-wrapper">
      <div className="login-card">
        <div className="login-brand">
          <ShieldCheck size={36} color="#2563eb" />
          <div>
            <h1>ATTENDIFY</h1>
            <p>Multi-Company SaaS &amp; Workforce Control</p>
          </div>
        </div>

        {error && (
          <div className="error-banner">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="success-banner">
            <CheckCircle2 size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={handleSubmit} className="login-form">
            <div className="input-group">
              <label>Work Email</label>
              <div className="input-box">
                <Mail size={16} color="#64748b" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label>Password</label>
                <button
                  type="button"
                  onClick={() => { setMode('forgot'); setError(''); setSuccessMsg(''); }}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  Forgot Password?
                </button>
              </div>
              <div className="input-box">
                <Lock size={16} color="#64748b" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Verifying Credentials...' : 'Sign In to Dashboard'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleForgotSubmit} className="login-form">
            <div style={{ fontSize: '0.82rem', color: '#475569', background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
              Verify your <strong>Email + Employee ID + Phone Number</strong> to reset your password immediately.
            </div>

            <div className="input-group">
              <label>Work Email *</label>
              <input
                type="email"
                className="filter-select"
                style={{ width: '100%' }}
                placeholder="employee@attendify.com"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label>Employee ID *</label>
              <input
                type="text"
                className="filter-select"
                style={{ width: '100%' }}
                placeholder="e.g. EMP-1002"
                value={resetEmpCode}
                onChange={(e) => setResetEmpCode(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label>Registered Phone Number *</label>
              <input
                type="text"
                className="filter-select"
                style={{ width: '100%' }}
                placeholder="e.g. 9876543210"
                value={resetPhone}
                onChange={(e) => setResetPhone(e.target.value)}
                required
              />
            </div>

            <div className="input-group">
              <label>New Password *</label>
              <div className="input-box">
                <KeyRound size={16} color="#64748b" />
                <input
                  type="password"
                  placeholder="Enter new password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Resetting...' : 'Verify & Reset Password'}
            </button>

            <button
              type="button"
              className="demo-chip"
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              onClick={() => { setMode('login'); setError(''); }}
            >
              <ArrowLeft size={14} /> Back to Sign In
            </button>
          </form>
        )}

        <div className="demo-box">
          <span>Quick Role Demo Switcher:</span>
          <div className="demo-buttons">
            <button
              type="button"
              className="demo-chip"
              style={{ background: '#fef3c7', borderColor: '#f59e0b', color: '#92400e' }}
              onClick={() => fillDemoAccount('superadmin@attendify.com', 'super123')}
            >
              Super Admin
            </button>
            <button type="button" className="demo-chip" onClick={() => fillDemoAccount('admin@attendify.com', 'admin123')}>
              Company Admin
            </button>
            <button type="button" className="demo-chip" onClick={() => fillDemoAccount('hr@attendify.com', 'hr123')}>
              HR
            </button>
            <button type="button" className="demo-chip" onClick={() => fillDemoAccount('employee@attendify.com', 'emp123')}>
              Employee
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}