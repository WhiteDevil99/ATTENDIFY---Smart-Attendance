// ============================================================================
// ATTENDIFY ATTENDANCE MODULE (Attendance.jsx)
// Includes: 50m Live GPS Distance Radar, Anti-Proxy Camera QR + Selfie Check-In,
//           Missed Punch Regularization Request & Approval, Selfie Audit Grid
// ============================================================================

import { useEffect, useRef, useState } from 'react';
import {
  QrCode,
  Camera,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Clock,
  FileEdit,
  Image as ImageIcon,
  LogOut,
  Navigation
} from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || '[https://attendify-smart-attendance.onrender.com](https://attendify-smart-attendance.onrender.com)').replace(/\/$/, '');

function calcDistanceMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export default function Attendance({ token, companyId, user, onAttendanceUpdate }) {
  const [records, setRecords] = useState([]);
  const [regularizations, setRegularizations] = useState([]);
  const [qrInfo, setQrInfo] = useState(null);
  const [geoInfo, setGeoInfo] = useState(null);
  const [liveGps, setLiveGps] = useState({ lat: null, lng: null, distance: null, error: '' });

  const [empCode, setEmpCode] = useState(user?.emp_code || '');
  const [qrInput, setQrInput] = useState('');
  const [manualCode, setManualCode] = useState('');
  const [manualStatus, setManualStatus] = useState('Present');

  // Missed Punch Regularization Form
  const [regDate, setRegDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [regIn, setRegIn] = useState('09:00 AM');
  const [regOut, setRegOut] = useState('06:00 PM');
  const [regReason, setRegReason] = useState('');

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [selfieData, setSelfieData] = useState('');
  const videoRef = useRef(null);

  const isManager =
    user?.role === 'SuperAdmin' ||
    user?.role === 'Admin' ||
    Boolean(user?.permissions?.mark_staff_attendance);

  const loadAll = () => {
    fetch(`${API_BASE}/api/attendance/today?company_id=${companyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setRecords(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/attendance/qr-token?company_id=${companyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((d) => {
        setQrInfo(d);
        if (d?.qr_code && !qrInput) setQrInput(d.qr_code);
      })
      .catch(() => {});

    fetch(`${API_BASE}/api/settings/geofence?company_id=${companyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((d) => setGeoInfo(d))
      .catch(() => {});

    fetch(`${API_BASE}/api/attendance/regularizations?company_id=${companyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((r) => r.json())
      .then((d) => Array.isArray(d) && setRegularizations(d))
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [companyId]);

  // Live 50m GPS Radar Tracker
  const refreshLiveGps = () => {
    if (!navigator.geolocation) {
      setLiveGps((p) => ({ ...p, error: 'GPS not supported on this browser' }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const dist =
          geoInfo?.office_lat && geoInfo?.office_lng
            ? calcDistanceMeters(geoInfo.office_lat, geoInfo.office_lng, lat, lng)
            : null;
        setLiveGps({ lat, lng, distance: dist, error: '' });
      },
      () => setLiveGps((p) => ({ ...p, error: 'Enable Location permission for 50m QR verification' })),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    if (geoInfo) refreshLiveGps();
  }, [geoInfo]);

  const startCamera = async () => {
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch {
      setErr('Camera permission denied.');
    }
  };

  const captureSelfie = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    canvas.getContext('2d').drawImage(videoRef.current, 0, 0, 320, 240);
    setSelfieData(canvas.toDataURL('image/jpeg', 0.7));
    const tracks = videoRef.current.srcObject?.getTracks() || [];
    tracks.forEach((t) => t.stop());
    setCameraOpen(false);
  };

  const handleQrCheckIn = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = await fetch(`${API_BASE}/api/attendance/qr-checkin?company_id=${companyId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        emp_code: empCode,
        qr_code: qrInput,
        lat: liveGps.lat,
        lng: liveGps.lng,
        selfie_data: selfieData || null
      })
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.detail || 'QR Check-in failed');
    setMsg(data.message);
    setSelfieData('');
    loadAll();
    onAttendanceUpdate?.();
  };

  const handleManualCheckIn = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = await fetch(`${API_BASE}/api/attendance/manual?company_id=${companyId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ emp_code: manualCode, status: manualStatus })
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.detail || 'Manual check-in failed');
    setMsg(data.message);
    setManualCode('');
    loadAll();
    onAttendanceUpdate?.();
  };

  const handleCheckout = async (id) => {
    setErr('');
    setMsg('');
    const res = await fetch(`${API_BASE}/api/attendance/checkout/${id}?company_id=${companyId}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.detail || 'Checkout failed');
    setMsg(data.message);
    loadAll();
    onAttendanceUpdate?.();
  };

  const handleRegularizationSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    setMsg('');
    const res = await fetch(`${API_BASE}/api/attendance/regularizations?company_id=${companyId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        date: regDate,
        requested_check_in: regIn,
        requested_check_out: regOut,
        reason: regReason
      })
    });
    const data = await res.json();
    if (!res.ok) return setErr(data.detail || 'Failed to submit regularization');
    setMsg(data.message);
    setRegReason('');
    loadAll();
  };

  const handleRegularizationAction = async (id, status) => {
    const res = await fetch(`${API_BASE}/api/attendance/regularizations/${id}?company_id=${companyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status })
    });
    const data = await res.json();
    if (res.ok) {
      setMsg(data.message);
      loadAll();
      onAttendanceUpdate?.();
    }
  };

  const inside50m = liveGps.distance !== null && liveGps.distance <= 50;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {msg && <div className="success-banner"><CheckCircle2 size={16} /> {msg}</div>}
      {err && <div className="error-banner"><AlertTriangle size={16} /> {err}</div>}

      {/* Live 50m GPS Distance Radar Bar */}
      <div className="card" style={{ borderLeft: inside50m ? '4px solid #4ade80' : '4px solid #facc15', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <MapPin size={18} color={inside50m ? '#4ade80' : '#facc15'} />
            <strong>50-Meter Anti-Proxy GPS Radar</strong>
          </div>
          <p style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '4px' }}>
            {liveGps.error
              ? liveGps.error
              : liveGps.distance !== null
              ? `Live Distance from ${geoInfo?.branch_name || 'Office'}: ${liveGps.distance} meters (${inside50m ? 'INSIDE 50M ZONE - QR ACTIVE' : 'OUTSIDE 50M ZONE - QR BLOCKED'})`
              : 'Detecting your live GPS coordinates...'}
          </p>
        </div>
        <button className="btn-3d-secondary" onClick={refreshLiveGps}>
          <Navigation size={14} /> Refresh GPS Ping
        </button>
      </div>

      {/* QR + Selfie Check-In & Manual Override Grid */}
      <div className="attendance-grid">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <QrCode size={19} color="#38bdf8" />
            <h3>50m Geo-Fenced QR &amp; Selfie Check-In</h3>
          </div>

          {qrInfo?.qr_code && (
            <div className="qr-display-box" style={{ marginBottom: '1rem' }}>
              <img
                className="qr-img"
                src={`[https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=$](https://api.qrserver.com/v1/create-qr-code/?size=140x140&data=$){encodeURIComponent(qrInfo.qr_code)}`}
                alt="Branch Gate QR"
              />
              <div className="qr-code-pill">
                <span>Gate Pass: <strong>{qrInfo.qr_code}</strong></span>
              </div>
            </div>
          )}

          <form onSubmit={handleQrCheckIn} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <input
              type="text"
              placeholder="Employee ID (e.g., EMP-1001)"
              value={empCode}
              onChange={(e) => setEmpCode(e.target.value)}
              required
            />
            <input
              type="text"
              placeholder="Branch QR Code"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              required
            />

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn-3d-secondary" onClick={startCamera}>
                <Camera size={15} /> {selfieData ? 'Retake Selfie' : 'Capture Live Selfie'}
              </button>
              <button type="submit" className="btn-3d-primary">
                Verify 50m GPS &amp; Punch In
              </button>
            </div>

            {cameraOpen && (
              <div style={{ marginTop: '0.5rem' }}>
                <video ref={videoRef} autoPlay playsInline style={{ width: '100%', maxWidth: '280px', borderRadius: '10px' }} />
                <button type="button" className="btn-3d-primary" style={{ marginTop: '6px' }} onClick={captureSelfie}>
                  Snap Photo
                </button>
              </div>
            )}
            {selfieData && <img src={selfieData} alt="Captured Selfie" style={{ width: '110px', borderRadius: '10px', border: '2px solid #4ade80' }} />}
          </form>
        </div>

        {/* Missed Punch & Correction Request Panel */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <FileEdit size={19} color="#facc15" />
            <h3>Missed Punch / Attendance Regularization</h3>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#94a3b8', marginBottom: '0.85rem' }}>
            Forgot to check out or faced network drop? Submit a time correction request for Admin approval.
          </p>

          <form onSubmit={handleRegularizationSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <input type="date" value={regDate} onChange={(e) => setRegDate(e.target.value)} required />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
              <input type="text" placeholder="Check-In (09:00 AM)" value={regIn} onChange={(e) => setRegIn(e.target.value)} required />
              <input type="text" placeholder="Check-Out (06:00 PM)" value={regOut} onChange={(e) => setRegOut(e.target.value)} required />
            </div>
            <input
              type="text"
              placeholder="Genuine reason (e.g., Network issue at gate)"
              value={regReason}
              onChange={(e) => setRegReason(e.target.value)}
              required
            />
            <button type="submit" className="btn-3d-primary">Submit Correction Request</button>
          </form>

          {isManager && (
            <form onSubmit={handleManualCheckIn} style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid #1e293b', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <input type="text" placeholder="Admin Quick Punch ID" value={manualCode} onChange={(e) => setManualCode(e.target.value)} required />
              <select value={manualStatus} onChange={(e) => setManualStatus(e.target.value)}>
                <option value="Present">Present</option>
                <option value="Late">Late</option>
                <option value="Half-Day">Half-Day</option>
              </select>
              <button type="submit" className="btn-3d-secondary">Mark Manual</button>
            </form>
          )}
        </div>
      </div>

      {/* Today's Attendance Logs & Checkout */}
      <div className="card table-card">
        <h3>Today&apos;s Active Attendance &amp; Checkout</h3>
        <table>
          <thead>
            <tr>
              <th>Emp ID</th>
              <th>Name</th>
              <th>Check In</th>
              <th>Check Out</th>
              <th>GPS Distance</th>
              <th>Hours / OT</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {records.length > 0 ? records.map((r) => (
              <tr key={r.id}>
                <td><strong>{r.emp_code}</strong></td>
                <td>{r.full_name}</td>
                <td>{r.check_in}</td>
                <td>{r.check_out || 'Active'}</td>
                <td><span className="method-tag">{r.distance_meters || 0}m</span></td>
                <td>{r.worked_hours}h / <strong style={{ color: '#4ade80' }}>{r.overtime_hours}h OT</strong></td>
                <td><span className={`badge ${r.status === 'Half-Day' ? 'pending' : r.status.toLowerCase()}`}>{r.status}</span></td>
                <td>
                  {!r.check_out ? (
                    <button className="checkout-btn" onClick={() => handleCheckout(r.id)}>
                      <LogOut size={13} /> Check Out
                    </button>
                  ) : (
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>Completed</span>
                  )}
                </td>
              </tr>
            )) : (
              <tr><td colSpan="8" style={{ textAlign: 'center', color: '#94a3b8' }}>No punches recorded yet today.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Admin Selfie Audit Gallery */}
      {isManager && records.some((r) => r.selfie_data) && (
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.85rem' }}>
            <ImageIcon size={18} color="#38bdf8" />
            <h3>Live Selfie &amp; GPS Verification Audit Gallery</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: '0.9rem' }}>
            {records.filter((r) => r.selfie_data).map((r) => (
              <div key={r.id} style={{ background: '#080e1c', padding: '0.65rem', borderRadius: '12px', border: '1px solid #1e293b', textAlign: 'center' }}>
                <img src={r.selfie_data} alt={r.full_name} style={{ width: '100%', height: '120px', objectFit: 'cover', borderRadius: '8px' }} />
                <div style={{ fontWeight: 700, fontSize: '0.82rem', marginTop: '6px' }}>{r.full_name}</div>
                <div style={{ fontSize: '0.72rem', color: '#4ade80' }}>{r.check_in} • {r.distance_meters || 0}m away</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Regularization Approval Queue */}
      {regularizations.length > 0 && (
        <div className="card table-card">
          <h3><Clock size={16} /> Missed Punch Regularization Requests</h3>
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Date</th>
                <th>Requested Timing</th>
                <th>Reason</th>
                <th>Status</th>
                {isManager && <th>Review</th>}
              </tr>
            </thead>
            <tbody>
              {regularizations.map((rq) => (
                <tr key={rq.id}>
                  <td><strong>{rq.full_name}</strong> ({rq.emp_code})</td>
                  <td>{rq.date}</td>
                  <td>{rq.requested_check_in} → {rq.requested_check_out}</td>
                  <td>{rq.reason}</td>
                  <td><span className={`badge ${rq.status.toLowerCase()}`}>{rq.status}</span></td>
                  {isManager && (
                    <td>
                      {rq.status === 'Pending' ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button className="checkout-btn" onClick={() => handleRegularizationAction(rq.id, 'Approved')}>Approve</button>
                          <button className="icon-delete-btn" onClick={() => handleRegularizationAction(rq.id, 'Rejected')}>Reject</button>
                        </div>
                      ) : '—'}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}