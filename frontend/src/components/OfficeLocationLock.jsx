import { useEffect, useState } from 'react';
import { MapPin, Lock, CheckCircle2, AlertTriangle, Navigation, ShieldAlert, RefreshCw } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || 'https://attendify-smart-attendance.onrender.com').replace(/\/$/, '');

export default function OfficeLocationLock({ token, companyId, userRole }) {
  const [geo, setGeo] = useState(null);
  const [capturing, setCapturing] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadGeo = () => {
    fetch(`${API_BASE}/api/settings/geofence?company_id=${companyId}`, {
      headers: { Authorization: `Bearer ${token}` }
    })
      .then((res) => res.json())
      .then((data) => setGeo(data))
      .catch(() => {});
  };

  useEffect(() => {
    loadGeo();
  }, [companyId]);

  const handleCaptureAndLock = () => {
    setErr('');
    setMsg('');
    if (!navigator.geolocation) {
      setErr('Your browser/device does not support GPS Location.');
      return;
    }

    const isEmergencyRemap = Number(geo?.geo_locked) === 2;
    const confirmed = window.confirm(
      isEmergencyRemap
        ? 'EMERGENCY REMAP CONFIRMATION:\n\nAre you standing INSIDE the NEW office location right now?\n\nOnce captured, this location will IMMEDIATELY RE-LOCK (50m radius) and cannot be edited again unless Super Admin triggers another emergency unlock.'
        : 'FIRST-TIME GPS LOCK CONFIRMATION:\n\nMake sure you are standing INSIDE your office right now.\n\nOnce locked, this GPS coordinate (50m strict QR radius) CANNOT be changed by Company Admin again. Proceed?'
    );
    if (!confirmed) return;

    setCapturing(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch(`${API_BASE}/api/settings/geofence?company_id=${companyId}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`
            },
            body: JSON.stringify({
              enabled: true,
              office_lat: Number(pos.coords.latitude.toFixed(6)),
              office_lng: Number(pos.coords.longitude.toFixed(6)),
              radius_meters: 50
            })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || 'Failed to lock office GPS location');
          setMsg(data.message);
          loadGeo();
        } catch (e) {
          setErr(e.message);
        } finally {
          setCapturing(false);
        }
      },
      () => {
        setCapturing(false);
        setErr('Location permission denied. Please enable High-Accuracy GPS in browser settings and try again.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSuperAdminEmergencyUnlock = async () => {
    if (!geo?.branch_id) return;
    const reason = window.prompt(
      'EMERGENCY GPS UNLOCK (SUPER ADMIN ONLY):\n\nEnter official reason for unlocking this company location (e.g., Office Relocated to New Sector):',
      'Office Relocation / Emergency Remap'
    );
    if (reason === null) return;

    setErr('');
    setMsg('');
    setUnlocking(true);
    try {
      const res = await fetch(`${API_BASE}/api/superadmin/branches/${geo.branch_id}/unlock-geo`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ reason: reason.trim() || 'Emergency Office Relocation Remap' })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Emergency unlock failed');
      setMsg(data.message);
      loadGeo();
    } catch (e) {
      setErr(e.message);
    } finally {
      setUnlocking(false);
    }
  };

  if (!geo) return null;

  const lockState = Number(geo.geo_locked || 0); // 0 = Initial Unlocked, 1 = Permanently Locked, 2 = Emergency Remap Mode
  const isPermanentlyLocked = lockState === 1;
  const isEmergencyRemap = lockState === 2;

  return (
    <div
      className="card"
      style={{
        marginBottom: '1.25rem',
        borderLeft: isPermanentlyLocked
          ? '4px solid #4ade80'
          : isEmergencyRemap
          ? '4px solid #f87171'
          : '4px solid #facc15'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ flex: 1, minWidth: '260px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isPermanentlyLocked ? (
              <Lock size={18} color="#4ade80" />
            ) : isEmergencyRemap ? (
              <ShieldAlert size={18} color="#f87171" />
            ) : (
              <MapPin size={18} color="#facc15" />
            )}

            <h3 style={{ margin: 0, color: '#f8fafc', fontSize: '1rem' }}>
              {isPermanentlyLocked
                ? `Office GPS Permanently Locked • Strict 50m QR Anti-Proxy Active (${geo.branch_name || 'Head Office'})`
                : isEmergencyRemap
                ? `EMERGENCY REMAP MODE UNLOCKED: Re-Lock New Office GPS (${geo.branch_name || 'Head Office'})`
                : `Action Required: Capture & Lock Live Office GPS (${geo.branch_name || 'Head Office'})`}
            </h3>
          </div>

          <p style={{ margin: '5px 0 0', fontSize: '0.82rem', color: '#94a3b8' }}>
            {isPermanentlyLocked ? (
              <>
                Locked Coordinates: <strong style={{ color: '#e2e8f0' }}>{geo.office_lat}, {geo.office_lng}</strong> • QR check-in works strictly within <strong style={{ color: '#4ade80' }}>50 meters</strong>. Only Super Admin can trigger an Emergency Unlock.
              </>
            ) : isEmergencyRemap ? (
              <>
                Super Admin enabled <strong>One-Time Emergency Remap</strong> ({geo.remap_reason || 'Relocation'}). Stand inside the new office and capture live GPS now—it will <strong>automatically re-lock</strong> immediately after saving.
              </>
            ) : (
              <>
                Stand inside your office and capture live GPS once. Once locked, employees outside <strong>50 meters</strong> will be blocked from scanning QR codes.
              </>
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {!isPermanentlyLocked ? (
            <button
              className="btn-primary"
              onClick={handleCaptureAndLock}
              disabled={capturing}
              style={{
                background: isEmergencyRemap
                  ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                  : 'linear-gradient(135deg, #eab308, #ca8a04)',
                color: isEmergencyRemap ? '#ffffff' : '#090f1d',
                fontWeight: 700
              }}
            >
              {isEmergencyRemap ? <RefreshCw size={15} /> : <Navigation size={15} />}
              {capturing
                ? 'Locking Live GPS...'
                : isEmergencyRemap
                ? 'Capture & Re-Lock New Office GPS (50m)'
                : 'Capture & Permanently Lock Live GPS (50m)'}
            </button>
          ) : (
            <span className="badge present" style={{ padding: '0.45rem 0.85rem' }}>
              <CheckCircle2 size={14} /> Permanently Locked (50m)
            </span>
          )}

          {isPermanentlyLocked && userRole === 'SuperAdmin' && (
            <button
              className="logout-btn"
              style={{ width: 'auto', padding: '0.48rem 0.85rem' }}
              onClick={handleSuperAdminEmergencyUnlock}
              disabled={unlocking}
            >
              <ShieldAlert size={14} /> {unlocking ? 'Unlocking...' : 'Emergency Unlock (For Admin Remap)'}
            </button>
          )}
        </div>
      </div>

      {msg && <div className="success-banner" style={{ marginTop: '0.75rem', marginBottom: 0 }}>{msg}</div>}
      {err && <div className="error-banner" style={{ marginTop: '0.75rem', marginBottom: 0 }}><AlertTriangle size={15} /> {err}</div>}
    </div>
  );
}