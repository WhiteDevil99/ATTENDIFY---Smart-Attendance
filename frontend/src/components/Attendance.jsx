import { useEffect, useRef, useState } from 'react';
import {
  QrCode,
  Camera,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Lock,
  ScanLine,
  StopCircle
} from 'lucide-react';

export default function Attendance({ token, companyId, user, onAttendanceUpdate }) {
  const [selectedEmp, setSelectedEmp] = useState(user.emp_code || 'EMP-1000');
  const [status, setStatus] = useState('Present');
  const [qrInput, setQrInput] = useState('');
  const [qrInfo, setQrInfo] = useState(null);
  const [todayLogs, setTodayLogs] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [feedback, setFeedback] = useState({ type: '', text: '' });
  const [submitting, setSubmitting] = useState(false);

  // Live Camera + Selfie States
  const [cameraActive, setCameraActive] = useState(false);
  const [selfieImage, setSelfieImage] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const scanTimerRef = useRef(null);

  const canMarkStaff =
    user.role === 'SuperAdmin' ||
    user.role === 'Admin' ||
    Boolean(user.permissions?.mark_staff_attendance);

  const cidQuery = companyId ? `?company_id=${companyId}` : '';

  const loadData = () => {
    fetch(`http://127.0.0.1:8000/api/attendance/today${cidQuery}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data)) setTodayLogs(data);
        else setTodayLogs([]);
      });

    fetch(`http://127.0.0.1:8000/api/attendance/qr-token${cidQuery}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        setQrInfo(data);
        if (data?.qr_code) setQrInput(data.qr_code);
      });

    fetch(`http://127.0.0.1:8000/api/employees${cidQuery}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data) && data.length > 0) {
          setEmployees(data);
          if (!canMarkStaff && user.emp_code) {
            setSelectedEmp(user.emp_code);
          } else if (!data.some((e) => e.emp_code === selectedEmp)) {
            setSelectedEmp(data[0].emp_code);
          }
        } else {
          setEmployees([]);
        }
      });
  };

  useEffect(() => {
    stopCamera();
    setSelfieImage('');
    setFeedback({ type: '', text: '' });
    loadData();
    return () => stopCamera();
  }, [token, companyId]);

  const stopCamera = () => {
    if (scanTimerRef.current) {
      clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (videoRef.current && videoRef.current.srcObject) {
      videoRef.current.srcObject.getTracks().forEach((t) => t.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const captureSelfieFrame = () => {
    if (!videoRef.current || !canvasRef.current) return '';
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video.videoWidth || !video.videoHeight) return '';
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.65);
  };

  const startLiveCamera = async () => {
    setFeedback({ type: '', text: '' });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);

      if ('BarcodeDetector' in window) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        scanTimerRef.current = setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState !== 4) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            if (barcodes.length > 0 && barcodes[0].rawValue) {
              const detectedCode = barcodes[0].rawValue.trim();
              setQrInput(detectedCode);
              const snap = captureSelfieFrame();
              if (snap) setSelfieImage(snap);
              stopCamera();
              await submitQrCheckin(detectedCode, snap);
            }
          } catch {
            // Frame scan retry
          }
        }, 700);
      }
    } catch {
      setFeedback({
        type: 'error',
        text: 'Camera permission denied or no webcam found. You can still use the QR token below.'
      });
    }
  };

  const handleTakeSelfie = () => {
    const snap = captureSelfieFrame();
    if (snap) {
      setSelfieImage(snap);
      setFeedback({ type: 'success', text: 'Selfie captured! Ready for QR check-in.' });
    }
  };

  const getCurrentPosition = () =>
    new Promise((resolve) => {
      if (!navigator.geolocation) return resolve({ lat: null, lng: null });
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve({ lat: null, lng: null }),
        { timeout: 4000 }
      );
    });

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!canMarkStaff) return;
    setFeedback({ type: '', text: '' });
    setSubmitting(true);

    const res = await fetch(`http://127.0.0.1:8000/api/attendance/manual${cidQuery}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ emp_code: selectedEmp, status })
    });

    const data = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Could not mark attendance' });
      return;
    }

    setFeedback({ type: 'success', text: data.message });
    loadData();
    if (onAttendanceUpdate) onAttendanceUpdate();
  };

  const submitQrCheckin = async (codeToUse, selfieToUse) => {
    setFeedback({ type: '', text: '' });
    setSubmitting(true);
    const coords = await getCurrentPosition();

    const res = await fetch(`http://127.0.0.1:8000/api/attendance/qr-checkin${cidQuery}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        emp_code: selectedEmp,
        qr_code: codeToUse,
        lat: coords.lat,
        lng: coords.lng,
        selfie_data: selfieToUse || selfieImage || null
      })
    });

    const data = await res.json();
    setSubmitting(false);

    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'QR check-in failed' });
      return;
    }

    setFeedback({ type: 'success', text: data.message });
    setSelfieImage('');
    loadData();
    if (onAttendanceUpdate) onAttendanceUpdate();
  };

  const handleQrFormSubmit = async (e) => {
    e.preventDefault();
    await submitQrCheckin(qrInput, selfieImage);
  };

  const handleCheckout = async (recordId) => {
    setFeedback({ type: '', text: '' });
    const res = await fetch(`http://127.0.0.1:8000/api/attendance/checkout/${recordId}${cidQuery}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) {
      setFeedback({ type: 'error', text: data.detail || 'Check-out failed' });
      return;
    }
    setFeedback({ type: 'success', text: data.message });
    loadData();
    if (onAttendanceUpdate) onAttendanceUpdate();
  };

  return (
    <div>
      {feedback.text && (
        <div className={feedback.type === 'error' ? 'error-banner' : 'success-banner'}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="attendance-grid">
        {/* Live Camera QR Scanner + Selfie Check-In */}
        <div className="card qr-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '0.6rem' }}>
            <QrCode size={22} color="#2563eb" />
            <h3>Live Camera QR &amp; Selfie Check-In</h3>
          </div>

          {qrInfo && (
            <div className="qr-token-box" style={{ marginBottom: '0.85rem' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: '#1e40af', fontWeight: 700 }}>{qrInfo.type}</div>
                <code style={{ fontSize: '0.84rem', fontWeight: 700 }}>{qrInfo.qr_code}</code>
              </div>
              <span className="badge present">Branch QR</span>
            </div>
          )}

          {/* Camera Viewport */}
          <div style={{ background: '#0f172a', borderRadius: '12px', overflow: 'hidden', marginBottom: '0.8rem', position: 'relative', minHeight: '170px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <video ref={videoRef} style={{ width: '100%', maxHeight: '220px', objectFit: 'cover', display: cameraActive ? 'block' : 'none' }} playsInline muted />
            {!cameraActive && !selfieImage && (
              <div style={{ color: '#94a3b8', fontSize: '0.82rem', textAlign: 'center', padding: '1rem' }}>
                <Camera size={28} style={{ marginBottom: '6px' }} />
                <div>Click &ldquo;Start Camera&rdquo; to scan QR code &amp; capture live selfie</div>
              </div>
            )}
            {!cameraActive && selfieImage && (
              <img src={selfieImage} alt="Captured Selfie" style={{ width: '100%', maxHeight: '220px', objectFit: 'cover' }} />
            )}
            <canvas ref={canvasRef} style={{ display: 'none' }} />
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
            {!cameraActive ? (
              <button type="button" className="btn-primary" style={{ flex: 1 }} onClick={startLiveCamera}>
                <ScanLine size={16} /> Start Camera
              </button>
            ) : (
              <>
                <button type="button" className="btn-primary" style={{ flex: 1, background: '#16a34a' }} onClick={handleTakeSelfie}>
                  <Camera size={16} /> Capture Selfie
                </button>
                <button type="button" className="demo-chip" onClick={stopCamera}>
                  <StopCircle size={15} /> Stop
                </button>
              </>
            )}
          </div>

          <form onSubmit={handleQrFormSubmit} className="login-form">
            <div className="input-group">
              <label>Employee</label>
              <select
                className="filter-select"
                value={selectedEmp}
                onChange={(e) => setSelectedEmp(e.target.value)}
                disabled={!canMarkStaff}
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.emp_code}>
                    {emp.emp_code} — {emp.full_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="input-group">
              <label>Scanned / Active Branch QR Token</label>
              <input
                type="text"
                className="filter-select"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                required
              />
            </div>

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Verifying...' : 'Confirm QR Check-In'}
            </button>
          </form>
        </div>

        {/* Desk / Manual Check-In (Authorized Staff Only) */}
        {canMarkStaff && (
          <div className="card">
            <h3 style={{ marginBottom: '0.75rem' }}>Desk / Manual Attendance Entry</h3>
            <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '1rem' }}>
              Once check-in and check-out are recorded, the attendance log is locked for standard staff.
            </p>

            <form onSubmit={handleManualSubmit} className="login-form">
              <div className="input-group">
                <label>Select Employee</label>
                <select
                  className="filter-select"
                  value={selectedEmp}
                  onChange={(e) => setSelectedEmp(e.target.value)}
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.emp_code}>
                      {emp.emp_code} — {emp.full_name} ({emp.department})
                    </option>
                  ))}
                </select>
              </div>

              <div className="input-group">
                <label>Attendance Status</label>
                <select
                  className="filter-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="Present">Present</option>
                  <option value="Late">Late</option>
                  <option value="Half-Day">Half-Day</option>
                </select>
              </div>

              <button type="submit" className="btn-primary" disabled={submitting}>
                {submitting ? 'Recording...' : 'Record Check-In'}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Today's Attendance & Check-Out Table */}
      <div className="card table-card">
        <h3>Today&apos;s Attendance Logs ({todayLogs.length})</h3>
        <table>
          <thead>
            <tr>
              <th>Employee &amp; Branch</th>
              <th>Method</th>
              <th>Check-In</th>
              <th>Check-Out</th>
              <th>Hours / OT</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {todayLogs.length > 0 ? (
              todayLogs.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.full_name}</strong> ({row.emp_code})
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{row.branch_name || 'Head Office'} • {row.department}</div>
                  </td>
                  <td><span className="method-tag">{row.method}</span></td>
                  <td>{row.check_in}</td>
                  <td>{row.check_out || <span style={{ color: '#d97706', fontWeight: 600 }}>Working</span>}</td>
                  <td>{row.worked_hours}h / +{row.overtime_hours}h</td>
                  <td>
                    <span className={`badge ${row.status === 'Half-Day' ? 'pending' : row.status.toLowerCase()}`}>
                      {row.status}
                    </span>
                  </td>
                  <td>
                    {!row.check_out ? (
                      <button
                        type="button"
                        className="demo-chip"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '0.35rem 0.65rem', background: '#fef2f2', borderColor: '#fecaca', color: '#dc2626' }}
                        onClick={() => handleCheckout(row.id)}
                      >
                        <LogOut size={13} /> Check Out
                      </button>
                    ) : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.76rem', color: '#64748b' }}>
                        <Lock size={13} /> Locked
                      </span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7" style={{ textAlign: 'center', color: '#64748b' }}>
                  No attendance marked yet today for this company.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}