import { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Mail, AlertCircle, KeyRound, ArrowLeft, CheckCircle2, UserCheck, Building2, Phone } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || 'https://attendify-smart-attendance.onrender.com').replace(/\/$/, '');

export default function Login({ onLoginSuccess }) {
  const [setupLocked, setSetupLocked] = useState(true);
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [mode, setMode] = useState('login'); // 'setup', 'login', or 'forgot'

  // Login fields (blank by default—no hardcoded demo accounts)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // First-time Master Super Admin setup fields
  const [saName, setSaName] = useState('');
  const [saOrg, setSaOrg] = useState('');
  const [saEmail, setSaEmail] = useState('');
  const [saPhone, setSaPhone] = useState('');
  const [saPassword, setSaPassword] = useState('');
  const [saConfirmPassword, setSaConfirmPassword] = useState('');

  // Forgot password fields
  const [resetCompCode, setResetCompCode] = useState('');
  const [resetEmail, setResetEmail] = useState('');
  const [resetEmpCode, setResetEmpCode] = useState('');
  const [resetPhone, setResetPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch(`${API_BASE}/api/auth/setup-status`)
      .then((res) => res.json())
      .then((data) => {
        const isLocked = Boolean(data.setup_locked);
        setSetupLocked(isLocked);
        if (!isLocked) {
          setMode('setup');
        }
      })
      .catch(() => {
        setSetupLocked(true);
      })
      .finally(() => setCheckingSetup(false));
  }, []);

  const handleSetupSuperAdmin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (saPassword !== saConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (saPassword.trim().length < 6) {
      setError('Master Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/setup-superadmin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: saName,
          organization_name: saOrg,
          email: saEmail,
          phone: saPhone,
          password: saPassword
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Setup failed');

      localStorage.setItem('attendify_token', data.access_token);
      localStorage.setItem('attendify_user', JSON.stringify(data.user));
      onLoginSuccess(data.user, data.access_token);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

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
          company_code: resetCompCode,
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

        {checkingSetup ? (
          <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b', fontSize: '0.9rem' }}>
            Checking system security lock...
          </div>
        ) : mode === 'setup' && !setupLocked ? (
          <form onSubmit={handleSetupSuperAdmin} className="login-form">
            <div style={{ fontSize: '0.82rem', color: '#92400e', background: '#fffbeb', border: '1px solid #fcd34d', padding: '0.65rem', borderRadius: '8px' }}>
              <strong>One-Time Master Setup:</strong> Register your Super Admin account below. Once created, Super Admin registration will be <strong>permanently locked</strong> so only you can access it.
            </div>

            <div className="input-group">
              <label>Your Full Name *</label>
              <div className="input-box">
                <UserCheck size={16} color="#64748b" />
                <input
                  type="text"
                  value={saName}
                  onChange={(e) => setSaName(e.target.value)}
                  placeholder="Enter your full name"
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label>Platform / SaaS Organization Name *</label>
              <div className="input-box">
                <Building2 size={16} color="#64748b" />
                <input
                  type="text"
                  value={saOrg}
                  onChange={(e) => setSaOrg(e.target.value)}
                  placeholder="e.g. ATTENDIFY Master Control"
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label>Master Email ID *</label>
              <div className="input-box">
                <Mail size={16} color="#64748b" />
                <input
                  type="email"
                  value={saEmail}
                  onChange={(e) => setSaEmail(e.target.value)}
                  placeholder="yourname@domain.com"
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label>Mobile Number *</label>
              <div className="input-box">
                <Phone size={16} color="#64748b" />
                <input
                  type="text"
                  value={saPhone}
                  onChange={(e) => setSaPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label>Create Master Password (min 6 chars) *</label>
              <div className="input-box">
                <Lock size={16} color="#64748b" />
                <input
                  type="password"
                  value={saPassword}
                  onChange={(e) => setSaPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label>Confirm Master Password *</label>
              <div className="input-box">
                <KeyRound size={16} color="#64748b" />
                <input
                  type="password"
                  value={saConfirmPassword}
                  onChange={(e) => setSaConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? 'Locking & Creating Super Admin...' : 'Create & Lock Super Admin'}
            </button>
          </form>
        ) : mode === 'login' ? (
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

            <div style={{ textAlign: 'center', fontSize: '0.76rem', color: '#64748b', marginTop: '0.5rem' }}>
              🔒 Super Admin setup is locked. Company &amp; staff accounts are provisioned by Super Admin / Company Admin.
            </div>
          </form>
        ) : (
          <form onSubmit={handleForgotSubmit} className="login-form">
            <div style={{ fontSize: '0.82rem', color: '#475569', background: '#f8fafc', padding: '0.6rem', borderRadius: '8px' }}>
              Verify your <strong>Company Code + Email + Employee ID + Phone</strong> to reset your password.
            </div>

            <div className="input-group">
              <label>Company Code</label>
              <input
                type="text"
                className="filter-select"
                style={{ width: '100%' }}
                placeholder="e.g. AT-01"
                value={resetCompCode}
                onChange={(e) => setResetCompCode(e.target.value)}
              />
            </div>

            <div className="input-group">
              <label>Work Email *</label>
              <input
                type="email"
                className="filter-select"
                style={{ width: '100%' }}
                placeholder="name@company.com"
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
                placeholder="e.g. EMP-1001"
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
                placeholder="10-digit mobile number"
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
      </div>
    </div>
  );
}