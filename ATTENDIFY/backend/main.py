# ============================================================================
# ATTENDIFY MULTI-COMPANY ENTERPRISE SAAS BACKEND (main.py)
# Features: Neon PostgreSQL + SQLite Hybrid, One-Time Locked Super Admin,
#           Strict 50m Geo-Fence + Emergency Remap, 1-Phone Device Lock,
#           Missed Punch Regularization, Bulk CSV Import, Muster Roll & Charts
# ============================================================================

from fastapi import FastAPI, HTTPException, Depends, Query, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional, Dict, List
import sqlite3
import hashlib
import hmac
import secrets
import json
import base64
import calendar
import math
import os
import re
import shutil
from datetime import datetime, timedelta, timezone

try:
    import psycopg2  # type: ignore
    from psycopg2.extras import RealDictCursor  # type: ignore
except ImportError:
    psycopg2 = None
    RealDictCursor = None

app = FastAPI(title="ATTENDIFY Multi-Company SaaS API", version="17.0.0-CompleteEnterprise")

# ============================================================================
# 1. CORS & ENVIRONMENT CONFIGURATION
# ============================================================================

ALLOWED_ORIGINS = os.getenv(
    "ALLOWED_ORIGINS",
    "https://attendify-smart-attendance-nu.vercel.app,http://localhost:5173,http://127.0.0.1:5173"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip().rstrip("/") for o in ALLOWED_ORIGINS if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
DB_NAME = os.getenv("ATTENDIFY_DB_PATH", "attendify.db")
SECRET_KEY = os.getenv("ATTENDIFY_SECRET_KEY", "attendify-super-secret-dev-key-change-in-prod")
GRACE_MINUTES = 15
STRICT_GEO_RADIUS_METERS = 50
IST = timezone(timedelta(hours=5, minutes=30))
security = HTTPBearer()

def now_ist() -> datetime:
    return datetime.now(IST)

DEFAULT_SHIFTS = [
    "Morning (09:00 - 18:00)",
    "General (10:00 - 19:00)",
    "Evening (14:00 - 23:00)",
    "Night (22:00 - 07:00)"
]

DEFAULT_ROLE_PERMISSIONS = {
    "SuperAdmin": {
        "view_employees": True,
        "manage_departments": True,
        "mark_staff_attendance": True,
        "approve_leaves": True,
        "manage_payroll": True,
        "view_all_reports": True,
        "manage_alerts": True
    },
    "Admin": {
        "view_employees": True,
        "manage_departments": True,
        "mark_staff_attendance": True,
        "approve_leaves": True,
        "manage_payroll": True,
        "view_all_reports": True,
        "manage_alerts": True
    },
    "HR": {
        "view_employees": True,
        "manage_departments": True,
        "mark_staff_attendance": True,
        "approve_leaves": True,
        "manage_payroll": True,
        "view_all_reports": True,
        "manage_alerts": True
    },
    "Manager": {
        "view_employees": True,
        "manage_departments": False,
        "mark_staff_attendance": True,
        "approve_leaves": True,
        "manage_payroll": False,
        "view_all_reports": True,
        "manage_alerts": True
    },
    "Employee": {
        "view_employees": False,
        "manage_departments": False,
        "mark_staff_attendance": False,
        "approve_leaves": False,
        "manage_payroll": False,
        "view_all_reports": False,
        "manage_alerts": False
    }
}

# ============================================================================
# 2. UNIFIED POSTGRESQL + SQLITE HYBRID DATABASE ENGINE
# ============================================================================

class HybridCursor:
    def __init__(self, raw_cursor, is_pg: bool):
        self._cur = raw_cursor
        self._is_pg = is_pg
        self.lastrowid = None
        self.rowcount = 0

    def _adapt_sql(self, sql: str) -> str:
        if not self._is_pg:
            return sql
        adapted = sql.replace("?", "%s")
        adapted = re.sub(
            r"INSERT\s+OR\s+IGNORE\s+INTO\s+([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*VALUES\s*\(([^)]+)\)",
            r"INSERT INTO \1 (\2) VALUES (\3) ON CONFLICT DO NOTHING",
            adapted,
            flags=re.IGNORECASE
        )
        adapted = re.sub(
            r"INSERT\s+OR\s+REPLACE\s+INTO\s+system_config\s*\(\s*key\s*,\s*value\s*\)\s*VALUES\s*\(([^)]+)\)",
            r"INSERT INTO system_config (key, value) VALUES (\1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
            adapted,
            flags=re.IGNORECASE
        )
        return adapted

    def execute(self, sql: str, params=()):
        adapted = self._adapt_sql(sql)
        is_insert = (
            self._is_pg
            and bool(re.match(r"^\s*INSERT\s+INTO\s+", adapted, re.IGNORECASE))
            and "ON CONFLICT" not in adapted.upper()
            and "RETURNING" not in adapted.upper()
        )
        if is_insert:
            adapted_ret = adapted.rstrip().rstrip(";") + " RETURNING id"
            try:
                self._cur.execute(adapted_ret, params)
                row = self._cur.fetchone()
                if row:
                    self.lastrowid = row["id"] if isinstance(row, dict) else row[0]
                self.rowcount = self._cur.rowcount
                return self
            except Exception:
                self._cur.connection.rollback()
        self._cur.execute(adapted, params)
        self.rowcount = self._cur.rowcount
        return self

    def executemany(self, sql: str, seq_of_params):
        adapted = self._adapt_sql(sql)
        self._cur.executemany(adapted, seq_of_params)
        self.rowcount = self._cur.rowcount
        return self

    def fetchone(self):
        row = self._cur.fetchone()
        if row is None:
            return None
        if self._is_pg and isinstance(row, dict):
            return DualRow(row)
        return row

    def fetchall(self):
        rows = self._cur.fetchall()
        if self._is_pg:
            return [DualRow(r) if isinstance(r, dict) else r for r in rows]
        return rows

class DualRow(dict):
    def __getitem__(self, key):
        if isinstance(key, int):
            return list(self.values())[key]
        return super().__getitem__(key)

class HybridConnection:
    def __init__(self, raw_conn, is_pg: bool):
        self._conn = raw_conn
        self.is_pg = is_pg

    def cursor(self):
        if self.is_pg:
            return HybridCursor(self._conn.cursor(cursor_factory=RealDictCursor), True)
        return HybridCursor(self._conn.cursor(), False)

    def execute(self, sql: str, params=()):
        cur = self.cursor()
        cur.execute(sql, params)
        return cur

    def commit(self):
        self._conn.commit()

    def close(self):
        self._conn.close()

def get_db_connection() -> HybridConnection:
    if DATABASE_URL and psycopg2 is not None:
        conn = psycopg2.connect(DATABASE_URL)
        return HybridConnection(conn, True)
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    return HybridConnection(conn, False)

# ============================================================================
# 3. SECURITY, TOKEN, PERMISSION & GEO-CALCULATION HELPERS
# ============================================================================

def parse_permissions(perm_json: Optional[str], role: str) -> dict:
    if role in ["SuperAdmin", "Admin"]:
        return DEFAULT_ROLE_PERMISSIONS["Admin"].copy()
    base = DEFAULT_ROLE_PERMISSIONS.get(role, DEFAULT_ROLE_PERMISSIONS["Employee"]).copy()
    if perm_json:
        try:
            loaded = json.loads(perm_json)
            if isinstance(loaded, dict):
                base.update({k: bool(v) for k, v in loaded.items() if k in base})
        except Exception:
            pass
    return base

def parse_shifts(shifts_json: Optional[str]) -> List[str]:
    if shifts_json:
        try:
            loaded = json.loads(shifts_json)
            if isinstance(loaded, list) and len(loaded) > 0:
                cleaned = [str(s).strip() for s in loaded if str(s).strip()]
                if cleaned:
                    return cleaned
        except Exception:
            pass
    return DEFAULT_SHIFTS.copy()

def evaluate_shift_status(shift_str: Optional[str], now_dt: datetime, grace_mins: int = GRACE_MINUTES) -> str:
    start_hour, start_min = 9, 0
    if shift_str:
        match = re.search(r"(\d{1,2}):(\d{2})", shift_str)
        if match:
            h = int(match.group(1))
            m = int(match.group(2))
            if 0 <= h <= 23 and 0 <= m <= 59:
                start_hour, start_min = h, m

    shift_start = now_dt.replace(hour=start_hour, minute=start_min, second=0, microsecond=0)
    late_cutoff = shift_start + timedelta(minutes=grace_mins)
    return "Late" if now_dt > late_cutoff else "Present"

def is_plan_expired(plan_expiry: Optional[str]) -> bool:
    if not plan_expiry:
        return False
    today_str = now_ist().strftime("%Y-%m-%d")
    return today_str > plan_expiry.strip()

def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000)
    return f"pbkdf2${salt}${dk.hex()}"

def verify_password(plain_password: str, stored_hash: str) -> bool:
    if not stored_hash or not stored_hash.startswith("pbkdf2$"):
        return False
    try:
        _, salt, hex_hash = stored_hash.split("$")
        dk = hashlib.pbkdf2_hmac("sha256", plain_password.encode("utf-8"), salt.encode("utf-8"), 100000)
        return hmac.compare_digest(dk.hex(), hex_hash)
    except Exception:
        return False

def create_access_token(data: dict) -> str:
    payload = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(hours=12)
    payload["exp"] = int(expire.timestamp())
    payload_bytes = json.dumps(payload).encode("utf-8")
    b64_payload = base64.urlsafe_b64encode(payload_bytes).decode("utf-8")
    signature = hmac.new(SECRET_KEY.encode("utf-8"), b64_payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{b64_payload}.{signature}"

def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    try:
        b64_payload, signature = token.split(".")
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), b64_payload.encode("utf-8"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(signature, expected_sig):
            raise HTTPException(status_code=401, detail="Invalid token signature")
        payload = json.loads(base64.urlsafe_b64decode(b64_payload.encode("utf-8")).decode("utf-8"))
        if datetime.now(timezone.utc).timestamp() > payload.get("exp", 0):
            raise HTTPException(status_code=401, detail="Session expired. Please log in again.")
        return payload
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid authentication token")

def resolve_company_id(conn, current_user: dict, requested_company_id: Optional[int] = None) -> int:
    if current_user["role"] == "SuperAdmin":
        if requested_company_id and int(requested_company_id) > 0:
            return int(requested_company_id)
        first_co = conn.execute("SELECT id FROM companies ORDER BY id ASC LIMIT 1").fetchone()
        return int(first_co["id"]) if first_co else 0

    db_user = conn.execute("SELECT company_id FROM users WHERE id = ? AND email = ?", (int(current_user["sub"]), current_user["email"])).fetchone()
    if not db_user:
        conn.close()
        raise HTTPException(status_code=401, detail="User session invalid")
    return int(db_user["company_id"])

def get_live_user_permissions(conn, current_user: dict) -> dict:
    if current_user["role"] in ["SuperAdmin", "Admin"]:
        return DEFAULT_ROLE_PERMISSIONS["Admin"].copy()
    emp = conn.execute("SELECT role, permissions_json FROM employees WHERE email = ?", (current_user["email"],)).fetchone()
    if emp:
        return parse_permissions(emp["permissions_json"], emp["role"])
    return parse_permissions(None, current_user["role"])

def require_permission(conn, current_user: dict, perm_key: str, error_msg: str = "Permission denied"):
    perms = get_live_user_permissions(conn, current_user)
    if not perms.get(perm_key, False):
        conn.close()
        raise HTTPException(status_code=403, detail=error_msg)

def calculate_hours(check_in_str: str, check_out_str: str) -> float:
    fmt = "%I:%M %p"
    t1 = datetime.strptime(check_in_str, fmt)
    t2 = datetime.strptime(check_out_str, fmt)
    diff = (t2 - t1).total_seconds() / 3600.0
    if diff < 0:
        diff += 24.0
    return round(max(diff, 0.0), 2)

def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

# ============================================================================
# 4. PYDANTIC REQUEST SCHEMAS
# ============================================================================

class SuperAdminBootstrapRequest(BaseModel):
    full_name: str
    organization_name: str
    email: str
    phone: str
    password: str

class LoginRequest(BaseModel):
    email: str
    password: str
    device_id: Optional[str] = ""

class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str

class ForgotPasswordRequest(BaseModel):
    company_code: Optional[str] = ""
    email: str
    emp_code: str
    phone: str
    new_password: str

class AdminResetPasswordRequest(BaseModel):
    new_password: str

class PermissionsUpdateRequest(BaseModel):
    permissions: Dict[str, bool]

class CompanyOnboardRequest(BaseModel):
    company_name: str
    company_code: str
    gst_number: str
    pan_number: Optional[str] = ""
    address: str
    city: str
    state: str
    pincode: Optional[str] = ""
    company_email: str
    company_phone: str
    shifts: Optional[List[str]] = None
    statutory_enabled: bool = True
    plan_tier: str = "Pro"
    max_employees: int = 100
    plan_expiry: str = "2027-12-31"
    admin_name: str
    admin_email: str
    admin_phone: str
    admin_password: str
    branch_name: str = "Head Office"
    office_lat: float = 28.6139
    office_lng: float = 77.2090
    radius_meters: int = 50

class CompanyFullUpdateRequest(BaseModel):
    company_name: str
    company_code: str
    gst_number: str
    pan_number: Optional[str] = ""
    address: str
    city: str
    state: str
    pincode: Optional[str] = ""
    company_email: str
    company_phone: str
    shifts: List[str]
    statutory_enabled: bool = True
    plan_tier: str = "Pro"
    max_employees: int = 100
    plan_expiry: str = "2027-12-31"
    status: str = "Active"

class CompanySubscriptionUpdate(BaseModel):
    plan_tier: str
    max_employees: int
    plan_expiry: str
    status: str

class GlobalBroadcastRequest(BaseModel):
    title: str
    message: str

class BranchUpsertRequest(BaseModel):
    company_id: int
    branch_name: str
    branch_code: str
    address: str
    qr_code: str
    geo_enabled: bool = True
    office_lat: float = 28.6139
    office_lng: float = 77.2090
    radius_meters: int = 50

class EmergencyUnlockGeoRequest(BaseModel):
    reason: Optional[str] = "Emergency Office Location Remap"

class SuperAdminAttendanceEditRequest(BaseModel):
    check_in: str
    check_out: Optional[str] = ""
    status: str
    worked_hours: float
    overtime_hours: float

class EmployeeCreate(BaseModel):
    emp_code: str
    full_name: str
    email: str
    phone: Optional[str] = ""
    department: str
    designation: str
    shift: str
    monthly_salary: float = 30000.0
    role: str = "Employee"
    password: str
    permissions: Optional[Dict[str, bool]] = None

class BulkEmployeeItem(BaseModel):
    emp_code: str
    full_name: str
    email: str
    phone: Optional[str] = ""
    department: str = "Operations"
    designation: str = "Executive"
    shift: str = "Morning (09:00 - 18:00)"
    monthly_salary: float = 25000.0
    role: str = "Employee"
    password: str = "Welcome@123"

class BulkEmployeeImportRequest(BaseModel):
    employees: List[BulkEmployeeItem]

class EmployeeUpdate(BaseModel):
    emp_code: str
    full_name: str
    email: str
    phone: Optional[str] = ""
    department: str
    designation: str
    shift: str
    monthly_salary: float = 30000.0
    role: Optional[str] = None
    permissions: Optional[Dict[str, bool]] = None

class DepartmentCreate(BaseModel):
    name: str

class ManualAttendanceRequest(BaseModel):
    emp_code: str
    status: str = "Present"

class QRAttendanceRequest(BaseModel):
    emp_code: str
    qr_code: str
    lat: Optional[float] = None
    lng: Optional[float] = None
    selfie_data: Optional[str] = None

class RegularizationCreateRequest(BaseModel):
    date: str
    requested_check_in: str
    requested_check_out: str
    reason: str

class RegularizationActionRequest(BaseModel):
    status: str

class GeoSettingsUpdate(BaseModel):
    enabled: bool = True
    office_lat: float
    office_lng: float
    radius_meters: int = 50

class PayrollSettingsUpdate(BaseModel):
    statutory_enabled: bool
    ot_multiplier: Optional[float] = 1.0

class MonthFreezeRequest(BaseModel):
    month: str
    freeze: bool = True

class LeaveCreate(BaseModel):
    leave_type: str
    start_date: str
    end_date: str
    reason: str

class LeaveAction(BaseModel):
    status: str

class CompanyOffCreate(BaseModel):
    off_date: str
    title: str

class AutoSundayRequest(BaseModel):
    month: str

class AdvanceCreate(BaseModel):
    emp_code: str
    month: str
    amount: float
    note: str

class NoticeCreate(BaseModel):
    title: str
    message: str

class AlertDispatchRequest(BaseModel):
    emp_code: str
    channel: str
    alert_type: str
    message: str

# ============================================================================
# 5. DATABASE INITIALIZATION & SAFE SCHEMA MIGRATIONS
# ============================================================================

def log_audit(conn, actor_email: str, company_name: str, action_type: str, details: str):
    conn.execute(
        """INSERT INTO audit_logs (actor_email, company_name, action_type, details, created_at)
           VALUES (?, ?, ?, ?, ?)""",
        (actor_email, company_name, action_type, details, now_ist().strftime("%Y-%m-%d %I:%M %p"))
    )

def log_system_alert(conn, company_id: int, emp_code: str, recipient_name: str, contact: str, channel: str, alert_type: str, message: str):
    conn.execute(
        """INSERT INTO alert_logs (company_id, emp_code, recipient_name, contact, channel, alert_type, message, status, sent_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Dispatched', ?)""",
        (company_id, emp_code, recipient_name, contact, channel, alert_type, message, now_ist().strftime("%Y-%m-%d %I:%M %p"))
    )

def serialize_company(row) -> dict:
    d = dict(row)
    d["shifts"] = parse_shifts(d.get("shifts_json"))
    d["is_expired"] = is_plan_expired(d.get("plan_expiry"))
    return d

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    pk_col = "SERIAL PRIMARY KEY" if conn.is_pg else "INTEGER PRIMARY KEY AUTOINCREMENT"

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS system_config (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS companies (
            id {pk_col},
            company_code TEXT UNIQUE NOT NULL,
            company_name TEXT NOT NULL,
            gst_number TEXT NOT NULL,
            pan_number TEXT,
            address TEXT NOT NULL,
            city TEXT NOT NULL,
            state TEXT NOT NULL,
            pincode TEXT,
            company_email TEXT NOT NULL,
            company_phone TEXT NOT NULL,
            shifts_json TEXT,
            statutory_enabled INTEGER DEFAULT 1,
            ot_multiplier REAL DEFAULT 1.0,
            frozen_months_json TEXT DEFAULT '[]',
            plan_tier TEXT DEFAULT 'Pro',
            max_employees INTEGER DEFAULT 100,
            plan_expiry TEXT DEFAULT '2027-12-31',
            status TEXT DEFAULT 'Active',
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS audit_logs (
            id {pk_col},
            actor_email TEXT NOT NULL,
            company_name TEXT NOT NULL,
            action_type TEXT NOT NULL,
            details TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS branches (
            id {pk_col},
            company_id INTEGER NOT NULL,
            branch_code TEXT NOT NULL,
            branch_name TEXT NOT NULL,
            address TEXT NOT NULL,
            qr_code TEXT UNIQUE NOT NULL,
            geo_enabled INTEGER DEFAULT 0,
            geo_locked INTEGER DEFAULT 0,
            remap_reason TEXT DEFAULT '',
            office_lat REAL DEFAULT 28.6139,
            office_lng REAL DEFAULT 77.2090,
            radius_meters INTEGER DEFAULT 50
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS users (
            id {pk_col},
            company_id INTEGER DEFAULT 0,
            full_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            phone TEXT DEFAULT '',
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL,
            department TEXT NOT NULL,
            bound_device_id TEXT DEFAULT ''
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS departments (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            name TEXT NOT NULL,
            UNIQUE(company_id, name)
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS employees (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            emp_code TEXT NOT NULL,
            full_name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            phone TEXT,
            department TEXT NOT NULL,
            designation TEXT NOT NULL,
            shift TEXT NOT NULL,
            role TEXT DEFAULT 'Employee',
            permissions_json TEXT,
            monthly_salary REAL DEFAULT 30000.0,
            cl_balance INTEGER DEFAULT 6,
            sl_balance INTEGER DEFAULT 6,
            el_balance INTEGER DEFAULT 12,
            bound_device_id TEXT DEFAULT '',
            status TEXT DEFAULT 'Active',
            joined_date TEXT NOT NULL,
            UNIQUE(company_id, emp_code)
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS attendance (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            branch_name TEXT DEFAULT 'Head Office',
            emp_code TEXT NOT NULL,
            full_name TEXT NOT NULL,
            department TEXT NOT NULL,
            date TEXT NOT NULL,
            check_in TEXT NOT NULL,
            check_out TEXT,
            worked_hours REAL DEFAULT 0.0,
            overtime_hours REAL DEFAULT 0.0,
            is_company_off INTEGER DEFAULT 0,
            is_locked INTEGER DEFAULT 0,
            method TEXT NOT NULL,
            status TEXT NOT NULL,
            selfie_data TEXT,
            distance_meters INTEGER DEFAULT 0,
            UNIQUE(company_id, emp_code, date)
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS regularization_requests (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            emp_code TEXT NOT NULL,
            full_name TEXT NOT NULL,
            department TEXT NOT NULL,
            date TEXT NOT NULL,
            requested_check_in TEXT NOT NULL,
            requested_check_out TEXT NOT NULL,
            reason TEXT NOT NULL,
            status TEXT DEFAULT 'Pending',
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS leaves (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            applicant_name TEXT NOT NULL,
            applicant_email TEXT NOT NULL,
            department TEXT NOT NULL,
            leave_type TEXT NOT NULL,
            start_date TEXT NOT NULL,
            end_date TEXT NOT NULL,
            reason TEXT NOT NULL,
            status TEXT DEFAULT 'Pending',
            applied_at TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS company_offs (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            off_date TEXT NOT NULL,
            title TEXT NOT NULL,
            created_by TEXT NOT NULL,
            UNIQUE(company_id, off_date)
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS advances (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            emp_code TEXT NOT NULL,
            full_name TEXT NOT NULL,
            month TEXT NOT NULL,
            amount REAL NOT NULL,
            note TEXT,
            created_at TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS notices (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            posted_by TEXT NOT NULL,
            posted_at TEXT NOT NULL
        )
    """)

    cursor.execute(f"""
        CREATE TABLE IF NOT EXISTS alert_logs (
            id {pk_col},
            company_id INTEGER NOT NULL DEFAULT 1,
            emp_code TEXT NOT NULL,
            recipient_name TEXT NOT NULL,
            contact TEXT NOT NULL,
            channel TEXT NOT NULL,
            alert_type TEXT NOT NULL,
            message TEXT NOT NULL,
            status TEXT DEFAULT 'Dispatched',
            sent_at TEXT NOT NULL
        )
    """)

    # --- Safe Column Migrations for Existing Databases ---
    if not conn.is_pg:
        b_cols = [c[1] for c in cursor.execute("PRAGMA table_info(branches)").fetchall()]
        if b_cols:
            if "geo_locked" not in b_cols:
                cursor.execute("ALTER TABLE branches ADD COLUMN geo_locked INTEGER DEFAULT 0")
            if "remap_reason" not in b_cols:
                cursor.execute("ALTER TABLE branches ADD COLUMN remap_reason TEXT DEFAULT ''")

        c_cols = [c[1] for c in cursor.execute("PRAGMA table_info(companies)").fetchall()]
        if c_cols:
            if "ot_multiplier" not in c_cols:
                cursor.execute("ALTER TABLE companies ADD COLUMN ot_multiplier REAL DEFAULT 1.0")
            if "frozen_months_json" not in c_cols:
                cursor.execute("ALTER TABLE companies ADD COLUMN frozen_months_json TEXT DEFAULT '[]'")

        u_cols = [c[1] for c in cursor.execute("PRAGMA table_info(users)").fetchall()]
        if u_cols and "bound_device_id" not in u_cols:
            cursor.execute("ALTER TABLE users ADD COLUMN bound_device_id TEXT DEFAULT ''")

        e_cols = [c[1] for c in cursor.execute("PRAGMA table_info(employees)").fetchall()]
        if e_cols and "bound_device_id" not in e_cols:
            cursor.execute("ALTER TABLE employees ADD COLUMN bound_device_id TEXT DEFAULT ''")

        a_cols = [c[1] for c in cursor.execute("PRAGMA table_info(attendance)").fetchall()]
        if a_cols and "distance_meters" not in a_cols:
            cursor.execute("ALTER TABLE attendance ADD COLUMN distance_meters INTEGER DEFAULT 0")
    else:
        cursor.execute("ALTER TABLE branches ADD COLUMN IF NOT EXISTS geo_locked INTEGER DEFAULT 0")
        cursor.execute("ALTER TABLE branches ADD COLUMN IF NOT EXISTS remap_reason TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE companies ADD COLUMN IF NOT EXISTS ot_multiplier REAL DEFAULT 1.0")
        cursor.execute("ALTER TABLE companies ADD COLUMN IF NOT EXISTS frozen_months_json TEXT DEFAULT '[]'")
        cursor.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS bound_device_id TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE employees ADD COLUMN IF NOT EXISTS bound_device_id TEXT DEFAULT ''")
        cursor.execute("ALTER TABLE attendance ADD COLUMN IF NOT EXISTS distance_meters INTEGER DEFAULT 0")

    sa_count = cursor.execute("SELECT COUNT(*) FROM users WHERE role = 'SuperAdmin'").fetchone()[0]
    if sa_count > 0:
        cursor.execute("INSERT OR IGNORE INTO system_config (key, value) VALUES ('superadmin_locked', '1')")

    conn.commit()
    conn.close()

init_db()

# ============================================================================
# 6. HEALTH, ONE-TIME SUPER ADMIN SETUP & 1-PHONE DEVICE-LOCKED LOGIN
# ============================================================================

@app.get("/")
def root_status():
    return {
        "service": "ATTENDIFY API",
        "status": "Live",
        "database": "PostgreSQL Cloud" if (DATABASE_URL and psycopg2) else "Local SQLite"
    }

@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "version": "17.0.0-CompleteEnterprise",
        "persistent_db": bool(DATABASE_URL and psycopg2)
    }

@app.get("/api/auth/setup-status")
def get_setup_status():
    conn = get_db_connection()
    sa_exists = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'SuperAdmin'").fetchone()[0] > 0
    locked_row = conn.execute("SELECT value FROM system_config WHERE key = 'superadmin_locked'").fetchone()
    is_locked = sa_exists or (locked_row is not None and locked_row["value"] == "1")
    conn.close()
    return {
        "superadmin_exists": sa_exists,
        "setup_locked": is_locked
    }

@app.post("/api/auth/setup-superadmin")
def bootstrap_superadmin(payload: SuperAdminBootstrapRequest):
    conn = get_db_connection()
    sa_exists = conn.execute("SELECT COUNT(*) FROM users WHERE role = 'SuperAdmin'").fetchone()[0] > 0
    locked_row = conn.execute("SELECT value FROM system_config WHERE key = 'superadmin_locked'").fetchone()

    if sa_exists or (locked_row and locked_row["value"] == "1"):
        conn.close()
        raise HTTPException(
            status_code=403,
            detail="SECURITY LOCKED: Master Super Admin is already registered. Only one Super Admin is allowed."
        )

    full_name = payload.full_name.strip()
    org_name = payload.organization_name.strip() or "SaaS Command Center"
    clean_email = payload.email.strip().lower()
    phone = payload.phone.strip()
    raw_password = payload.password.strip()

    if not full_name or not clean_email or "@" not in clean_email:
        conn.close()
        raise HTTPException(status_code=400, detail="Valid Full Name and Work Email are required.")
    if len(raw_password) < 6:
        conn.close()
        raise HTTPException(status_code=400, detail="Master Password must be at least 6 characters long.")

    try:
        cur = conn.execute(
            "INSERT INTO users (company_id, full_name, email, phone, password_hash, role, department) VALUES (0, ?, ?, ?, ?, 'SuperAdmin', ?)",
            (full_name, clean_email, phone, hash_password(raw_password), org_name)
        )
        new_id = cur.lastrowid
        conn.execute("INSERT OR REPLACE INTO system_config (key, value) VALUES ('superadmin_locked', '1')")
        conn.execute("INSERT OR REPLACE INTO system_config (key, value) VALUES ('master_org_name', ?)", (org_name,))
        log_audit(conn, clean_email, org_name, "Master Super Admin Created & Locked", f"Registered {full_name} ({clean_email}) and locked setup permanently.")
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="This email is already in use.")

    conn.close()

    token_data = {
        "sub": str(new_id),
        "company_id": 0,
        "email": clean_email,
        "name": full_name,
        "role": "SuperAdmin",
        "department": org_name,
        "emp_code": "SA-001"
    }
    access_token = create_access_token(token_data)

    return {
        "message": "Master Super Admin created and permanently locked!",
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": new_id,
            "company_id": 0,
            "company_code": "SAAS",
            "company_name": org_name,
            "name": full_name,
            "email": clean_email,
            "role": "SuperAdmin",
            "department": org_name,
            "emp_code": "SA-001",
            "permissions": DEFAULT_ROLE_PERMISSIONS["SuperAdmin"]
        }
    }

@app.post("/api/login")
def login(payload: LoginRequest):
    conn = get_db_connection()
    clean_email = payload.email.strip().lower()
    user = conn.execute("SELECT * FROM users WHERE LOWER(email) = ?", (clean_email,)).fetchone()
    if not user or not verify_password(payload.password, user["password_hash"]):
        conn.close()
        raise HTTPException(status_code=401, detail="Invalid email or password")

    comp_id = int(user["company_id"] or 0)
    emp = conn.execute("SELECT * FROM employees WHERE LOWER(email) = ? AND company_id = ?", (clean_email, comp_id)).fetchone()
    company = conn.execute("SELECT * FROM companies WHERE id = ?", (comp_id,)).fetchone() if comp_id > 0 else None

    if company and user["role"] != "SuperAdmin":
        if company["status"] != "Active":
            conn.close()
            raise HTTPException(status_code=403, detail="Your company account is currently suspended. Contact Super Admin.")
        if is_plan_expired(company["plan_expiry"]):
            conn.close()
            raise HTTPException(status_code=403, detail=f"Subscription expired on {company['plan_expiry']}. Ask Super Admin to renew.")

    # 1-Employee-1-Phone Anti-Proxy Device Binding for Employee Role
    incoming_dev = (payload.device_id or "").strip()
    if user["role"] == "Employee" and incoming_dev:
        saved_dev = (user.get("bound_device_id") or "").strip()
        if not saved_dev:
            conn.execute("UPDATE users SET bound_device_id = ? WHERE id = ?", (incoming_dev, user["id"]))
            if emp:
                conn.execute("UPDATE employees SET bound_device_id = ? WHERE id = ?", (incoming_dev, emp["id"]))
            conn.commit()
        elif saved_dev != incoming_dev:
            conn.close()
            raise HTTPException(
                status_code=403,
                detail="DEVICE LOCKED: This account is bound to your registered phone. Ask Admin to reset Device Lock if you changed your phone."
            )

    conn.close()

    display_name = emp["full_name"] if emp else user["full_name"]
    display_dept = emp["department"] if emp else user["department"]
    emp_code = emp["emp_code"] if emp else ("SA-001" if user["role"] == "SuperAdmin" else "")
    active_role = emp["role"] if emp else user["role"]
    perms = parse_permissions(emp["permissions_json"] if emp else None, active_role)

    token_data = {
        "sub": str(user["id"]),
        "company_id": comp_id,
        "email": user["email"],
        "name": display_name,
        "role": active_role,
        "department": display_dept,
        "emp_code": emp_code
    }
    access_token = create_access_token(token_data)

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": {
            "id": user["id"],
            "company_id": comp_id,
            "company_code": company["company_code"] if company else "SAAS",
            "company_name": company["company_name"] if company else display_dept,
            "name": display_name,
            "email": user["email"],
            "role": active_role,
            "department": display_dept,
            "emp_code": emp_code,
            "permissions": perms
        }
    }

@app.post("/api/auth/change-password")
def change_my_password(payload: ChangePasswordRequest, current_user: dict = Depends(get_current_user)):
    if len(payload.new_password.strip()) < 4:
        raise HTTPException(status_code=400, detail="New password must be at least 4 characters")
    conn = get_db_connection()
    user = conn.execute("SELECT * FROM users WHERE id = ? AND email = ?", (int(current_user["sub"]), current_user["email"])).fetchone()
    if not user or not verify_password(payload.old_password, user["password_hash"]):
        conn.close()
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(payload.new_password.strip()), user["id"]))
    conn.commit()
    conn.close()
    return {"message": "Password changed successfully!"}

@app.post("/api/auth/forgot-password")
def forgot_password_reset(payload: ForgotPasswordRequest):
    if len(payload.new_password.strip()) < 4:
        raise HTTPException(status_code=400, detail="New password must be at least 4 characters")
    conn = get_db_connection()
    clean_email = payload.email.strip().lower()
    clean_emp_code = payload.emp_code.strip().upper()
    clean_comp_code = (payload.company_code or "").strip().upper()

    if clean_comp_code:
        comp = conn.execute("SELECT id FROM companies WHERE company_code = ?", (clean_comp_code,)).fetchone()
        if not comp:
            conn.close()
            raise HTTPException(status_code=404, detail=f"Company Code '{clean_comp_code}' not found")
        emp = conn.execute(
            "SELECT * FROM employees WHERE company_id = ? AND email = ? AND emp_code = ?",
            (comp["id"], clean_email, clean_emp_code)
        ).fetchone()
    else:
        emp = conn.execute(
            "SELECT * FROM employees WHERE email = ? AND emp_code = ?",
            (clean_email, clean_emp_code)
        ).fetchone()

    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Company Code, Email and Employee ID do not match our records")
    if (emp["phone"] or "").strip() != payload.phone.strip():
        conn.close()
        raise HTTPException(status_code=400, detail="Registered Phone Number does not match")

    conn.execute(
        "UPDATE users SET password_hash = ? WHERE email = ? AND company_id = ?",
        (hash_password(payload.new_password.strip()), emp["email"], emp["company_id"])
    )
    conn.commit()
    conn.close()
    return {"message": f"Password reset verified for {emp['full_name']}! Please sign in now."}

# ============================================================================
# 7. SUPER ADMIN SAAS COMMAND CENTER ENDPOINTS
# ============================================================================

@app.get("/api/superadmin/overview")
def get_superadmin_overview(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Unauthorized")
    today_str = now_ist().strftime("%Y-%m-%d")
    conn = get_db_connection()
    total_companies = conn.execute("SELECT COUNT(*) FROM companies").fetchone()[0]
    active_companies = conn.execute("SELECT COUNT(*) FROM companies WHERE status = 'Active'").fetchone()[0]
    suspended_companies = conn.execute("SELECT COUNT(*) FROM companies WHERE status != 'Active'").fetchone()[0]
    total_workforce = conn.execute("SELECT COUNT(*) FROM employees").fetchone()[0]
    total_branches = conn.execute("SELECT COUNT(*) FROM branches").fetchone()[0]
    present_global = conn.execute("SELECT COUNT(*) FROM attendance WHERE date = ?", (today_str,)).fetchone()[0]
    audit_rows = conn.execute("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 30").fetchall()
    conn.close()
    return {
        "metrics": {
            "total_companies": total_companies,
            "active_companies": active_companies,
            "suspended_companies": suspended_companies,
            "total_workforce": total_workforce,
            "total_branches": total_branches,
            "present_global": present_global
        },
        "audit_logs": [dict(a) for a in audit_rows]
    }

@app.get("/api/superadmin/all-employees")
def superadmin_list_all_employees(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Unauthorized")
    conn = get_db_connection()
    rows = conn.execute(
        """SELECT e.*, c.company_name, c.company_code
           FROM employees e
           LEFT JOIN companies c ON e.company_id = c.id
           ORDER BY e.company_id ASC, e.id ASC"""
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.get("/api/superadmin/all-attendance")
def superadmin_list_all_attendance(date_filter: Optional[str] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Unauthorized")
    target_date = date_filter or now_ist().strftime("%Y-%m-%d")
    conn = get_db_connection()
    rows = conn.execute(
        """SELECT a.*, c.company_name, c.company_code
           FROM attendance a
           LEFT JOIN companies c ON a.company_id = c.id
           WHERE a.date = ?
           ORDER BY a.id DESC""",
        (target_date,)
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.get("/api/superadmin/companies")
def list_all_companies(current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    if current_user["role"] == "SuperAdmin":
        rows = conn.execute("SELECT * FROM companies ORDER BY id ASC").fetchall()
    else:
        cid = resolve_company_id(conn, current_user)
        rows = conn.execute("SELECT * FROM companies WHERE id = ?", (cid,)).fetchall()

    result = []
    for r in rows:
        item = serialize_company(r)
        item["employee_count"] = conn.execute("SELECT COUNT(*) FROM employees WHERE company_id = ?", (r["id"],)).fetchone()[0]
        item["branch_count"] = conn.execute("SELECT COUNT(*) FROM branches WHERE company_id = ?", (r["id"],)).fetchone()[0]
        admin_user = conn.execute("SELECT full_name, email FROM users WHERE company_id = ? AND role = 'Admin' LIMIT 1", (r["id"],)).fetchone()
        item["admin_name"] = admin_user["full_name"] if admin_user else "Not Assigned"
        item["admin_email"] = admin_user["email"] if admin_user else "-"
        primary_branch = conn.execute("SELECT id, branch_name, geo_locked, office_lat, office_lng, radius_meters FROM branches WHERE company_id = ? ORDER BY id ASC LIMIT 1", (r["id"],)).fetchone()
        item["primary_branch"] = dict(primary_branch) if primary_branch else None
        result.append(item)
    conn.close()
    return result

@app.post("/api/superadmin/companies")
def onboard_new_company(payload: CompanyOnboardRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can onboard new companies")

    conn = get_db_connection()
    c_code = payload.company_code.strip().upper()
    admin_email = payload.admin_email.strip().lower()

    if conn.execute("SELECT id FROM users WHERE email = ?", (admin_email,)).fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail=f"Email '{admin_email}' is already registered. Use a unique Company Admin email.")

    shifts_list = parse_shifts(json.dumps(payload.shifts) if payload.shifts else None)

    try:
        cur = conn.execute(
            """INSERT INTO companies (company_code, company_name, gst_number, pan_number, address, city, state, pincode, company_email, company_phone, shifts_json, statutory_enabled, plan_tier, max_employees, plan_expiry, status, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)""",
            (
                c_code, payload.company_name.strip(), payload.gst_number.strip().upper(),
                (payload.pan_number or "").strip().upper(), payload.address.strip(),
                payload.city.strip(), payload.state.strip(), (payload.pincode or "").strip(),
                payload.company_email.strip().lower(), payload.company_phone.strip(),
                json.dumps(shifts_list),
                1 if payload.statutory_enabled else 0,
                payload.plan_tier, payload.max_employees, payload.plan_expiry,
                now_ist().strftime("%Y-%m-%d")
            )
        )
        new_company_id = cur.lastrowid

        qr_val = f"ATTENDIFY-{c_code}-GATE-01"
        conn.execute(
            """INSERT INTO branches (company_id, branch_code, branch_name, address, qr_code, geo_enabled, geo_locked, remap_reason, office_lat, office_lng, radius_meters)
               VALUES (?, 'BR-01', ?, ?, ?, 0, 0, 'Initial Setup Pending', ?, ?, 50)""",
            (new_company_id, payload.branch_name.strip(), payload.address.strip(), qr_val, payload.office_lat, payload.office_lng)
        )

        for d in ["Management", "Human Resources", "Operations", "Accounts"]:
            conn.execute("INSERT INTO departments (company_id, name) VALUES (?, ?)", (new_company_id, d))

        conn.execute(
            "INSERT INTO users (company_id, full_name, email, phone, password_hash, role, department) VALUES (?, ?, ?, ?, ?, 'Admin', 'Management')",
            (new_company_id, payload.admin_name.strip(), admin_email, payload.admin_phone.strip(), hash_password(payload.admin_password.strip()))
        )
        conn.execute(
            """INSERT INTO employees (company_id, emp_code, full_name, email, phone, department, designation, shift, role, permissions_json, monthly_salary, status, joined_date)
               VALUES (?, 'EMP-1000', ?, ?, ?, 'Management', 'Company Admin', ?, 'Admin', ?, 75000.0, 'Active', ?)""",
            (new_company_id, payload.admin_name.strip(), admin_email, payload.admin_phone.strip(), shifts_list[0], json.dumps(DEFAULT_ROLE_PERMISSIONS["Admin"]), now_ist().strftime("%Y-%m-%d"))
        )

        conn.execute(
            "INSERT INTO notices (company_id, title, message, posted_by, posted_at) VALUES (?, ?, ?, 'Super Admin', ?)",
            (new_company_id, f"Welcome {payload.company_name.strip()}", f"Plan: {payload.plan_tier} (Max {payload.max_employees} staff, valid till {payload.plan_expiry}).", now_ist().strftime("%Y-%m-%d %I:%M %p"))
        )

        log_audit(conn, current_user["email"], payload.company_name.strip(), "Onboarded Company", f"Code: {c_code}, GST: {payload.gst_number.upper()}, Shifts: {len(shifts_list)}, Admin: {admin_email}")
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(status_code=400, detail=f"Company Code or Admin Email already exists ({str(e)})")

    conn.close()
    return {
        "message": f"Company '{payload.company_name}' onboarded! Admin Login: {admin_email} | Password: {payload.admin_password.strip()}",
        "company_id": new_company_id
    }

@app.put("/api/superadmin/companies/{comp_id}")
def update_company_full_details(comp_id: int, payload: CompanyFullUpdateRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can modify company details and shifts")

    conn = get_db_connection()
    existing = conn.execute("SELECT * FROM companies WHERE id = ?", (comp_id,)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Company not found")

    clean_shifts = parse_shifts(json.dumps(payload.shifts))
    new_code = payload.company_code.strip().upper()
    new_name = payload.company_name.strip()

    try:
        conn.execute(
            """UPDATE companies
               SET company_code = ?, company_name = ?, gst_number = ?, pan_number = ?,
                   address = ?, city = ?, state = ?, pincode = ?,
                   company_email = ?, company_phone = ?, shifts_json = ?,
                   statutory_enabled = ?, plan_tier = ?, max_employees = ?, plan_expiry = ?, status = ?
               WHERE id = ?""",
            (
                new_code, new_name, payload.gst_number.strip().upper(),
                (payload.pan_number or "").strip().upper(), payload.address.strip(),
                payload.city.strip(), payload.state.strip(), (payload.pincode or "").strip(),
                payload.company_email.strip().lower(), payload.company_phone.strip(),
                json.dumps(clean_shifts), 1 if payload.statutory_enabled else 0,
                payload.plan_tier, int(payload.max_employees), payload.plan_expiry,
                payload.status, comp_id
            )
        )
        log_audit(
            conn, current_user["email"], new_name,
            "Full Company & Shift Edit",
            f"Code: {new_code}, GST: {payload.gst_number.upper()}, Shifts: {', '.join(clean_shifts)}, Status: {payload.status}"
        )
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="Company Code already belongs to another company")

    conn.close()
    return {"message": f"Updated all details & shifts for {new_name}"}

@app.put("/api/superadmin/companies/{comp_id}/subscription")
def update_company_subscription(comp_id: int, payload: CompanySubscriptionUpdate, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can update subscription & status")
    conn = get_db_connection()
    comp = conn.execute("SELECT company_name FROM companies WHERE id = ?", (comp_id,)).fetchone()
    if not comp:
        conn.close()
        raise HTTPException(status_code=404, detail="Company not found")
    conn.execute(
        "UPDATE companies SET plan_tier = ?, max_employees = ?, plan_expiry = ?, status = ? WHERE id = ?",
        (payload.plan_tier, payload.max_employees, payload.plan_expiry, payload.status, comp_id)
    )
    log_audit(conn, current_user["email"], comp["company_name"], "Subscription / Status Update", f"Status: {payload.status}, Plan: {payload.plan_tier}, Limit: {payload.max_employees}, Expiry: {payload.plan_expiry}")
    conn.commit()
    conn.close()
    return {"message": f"Updated {comp['company_name']} — Status: {payload.status}, Plan: {payload.plan_tier} (Max {payload.max_employees})"}

@app.patch("/api/superadmin/companies/{comp_id}/reset-admin-password")
def superadmin_reset_company_admin_password(comp_id: int, payload: AdminResetPasswordRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can reset Company Admin passwords")
    if len(payload.new_password.strip()) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters")
    conn = get_db_connection()
    comp = conn.execute("SELECT company_name, company_code FROM companies WHERE id = ?", (comp_id,)).fetchone()
    admin_user = conn.execute("SELECT id, full_name, email FROM users WHERE company_id = ? AND role = 'Admin' LIMIT 1", (comp_id,)).fetchone()
    if not comp or not admin_user:
        conn.close()
        raise HTTPException(status_code=404, detail="Company Admin account not found")
    conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (hash_password(payload.new_password.strip()), admin_user["id"]))
    log_audit(conn, current_user["email"], comp["company_name"], "Admin Password Reset", f"Reset password for Company Admin {admin_user['email']}")
    conn.commit()
    conn.close()
    return {
        "message": f"Reset password for {admin_user['full_name']} ({admin_user['email']})",
        "company_name": comp["company_name"],
        "company_code": comp["company_code"],
        "admin_email": admin_user["email"],
        "new_password": payload.new_password.strip()
    }

@app.post("/api/superadmin/broadcast")
def global_broadcast_notice(payload: GlobalBroadcastRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can send global broadcasts")
    conn = get_db_connection()
    companies = conn.execute("SELECT id FROM companies WHERE status = 'Active'").fetchall()
    now_str = now_ist().strftime("%Y-%m-%d %I:%M %p")
    for c in companies:
        conn.execute(
            "INSERT INTO notices (company_id, title, message, posted_by, posted_at) VALUES (?, ?, ?, 'Super Admin (Global)', ?)",
            (c["id"], payload.title.strip(), payload.message.strip(), now_str)
        )
    log_audit(conn, current_user["email"], "ALL COMPANIES", "Global Broadcast", f"Sent notice '{payload.title.strip()}' to {len(companies)} companies")
    conn.commit()
    conn.close()
    return {"message": f"Global notice broadcasted to all {len(companies)} active companies!"}

@app.get("/api/superadmin/backup")
def download_database_backup(current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can download master database backups")
    if DATABASE_URL and psycopg2:
        raise HTTPException(status_code=400, detail="Data is already safely stored on Neon Cloud PostgreSQL.")
    if not os.path.exists(DB_NAME):
        raise HTTPException(status_code=404, detail="Database file not found")
    conn = get_db_connection()
    log_audit(conn, current_user["email"], "SYSTEM MASTER", "Database Backup", "Downloaded full SQLite database snapshot")
    conn.commit()
    conn.close()
    stamp = now_ist().strftime("%Y%m%d_%H%M")
    return FileResponse(path=DB_NAME, filename=f"ATTENDIFY_Master_Backup_{stamp}.db", media_type="application/octet-stream")

@app.post("/api/superadmin/restore")
async def restore_database_backup(file: UploadFile = File(...), current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can restore database backups")
    if DATABASE_URL and psycopg2:
        raise HTTPException(status_code=400, detail="Cloud PostgreSQL mode active—SQLite file restore is disabled.")
    if not file.filename.endswith(".db"):
        raise HTTPException(status_code=400, detail="Please upload a valid .db backup file")

    temp_path = f"{DB_NAME}.upload_tmp"
    with open(temp_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        test_conn = sqlite3.connect(temp_path)
        test_conn.execute("SELECT COUNT(*) FROM companies").fetchone()
        test_conn.close()
    except Exception:
        if os.path.exists(temp_path):
            os.remove(temp_path)
        raise HTTPException(status_code=400, detail="Uploaded file is not a valid ATTENDIFY SQLite database")

    if os.path.exists(DB_NAME):
        shutil.copy2(DB_NAME, f"{DB_NAME}.pre_restore_safety_copy")
    shutil.move(temp_path, DB_NAME)
    init_db()

    conn = get_db_connection()
    log_audit(conn, current_user["email"], "SYSTEM MASTER", "Database Restored", f"Restored database from {file.filename}")
    conn.commit()
    conn.close()
    return {"message": f"Database successfully restored from '{file.filename}'!"}

@app.get("/api/superadmin/branches")
def list_branches(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    if current_user["role"] == "SuperAdmin" and not company_id:
        rows = conn.execute(
            """SELECT b.*, c.company_name FROM branches b
               LEFT JOIN companies c ON b.company_id = c.id ORDER BY b.company_id ASC, b.id ASC"""
        ).fetchall()
    else:
        cid = resolve_company_id(conn, current_user, company_id)
        rows = conn.execute(
            """SELECT b.*, c.company_name FROM branches b
               LEFT JOIN companies c ON b.company_id = c.id WHERE b.company_id = ? ORDER BY b.id ASC""",
            (cid,)
        ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/superadmin/branches")
def create_branch(payload: BranchUpsertRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can create company locations/branches")
    conn = get_db_connection()
    comp = conn.execute("SELECT company_name FROM companies WHERE id = ?", (payload.company_id,)).fetchone()
    try:
        conn.execute(
            """INSERT INTO branches (company_id, branch_code, branch_name, address, qr_code, geo_enabled, geo_locked, remap_reason, office_lat, office_lng, radius_meters)
               VALUES (?, ?, ?, ?, ?, 0, 0, 'Initial Setup Pending', ?, ?, 50)""",
            (
                payload.company_id, payload.branch_code.strip().upper(), payload.branch_name.strip(),
                payload.address.strip(), payload.qr_code.strip().upper(),
                payload.office_lat, payload.office_lng
            )
        )
        log_audit(conn, current_user["email"], comp["company_name"] if comp else "Company", "Added Branch Location", f"{payload.branch_name} ({payload.qr_code.upper()})")
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="QR Code must be unique across all branches")
    conn.close()
    return {"message": f"Branch '{payload.branch_name}' added successfully"}

@app.put("/api/superadmin/branches/{branch_id}")
def update_branch(branch_id: int, payload: BranchUpsertRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Only Super Admin can edit locations")
    conn = get_db_connection()
    comp = conn.execute("SELECT company_name FROM companies WHERE id = ?", (payload.company_id,)).fetchone()
    conn.execute(
        """UPDATE branches
           SET branch_code = ?, branch_name = ?, address = ?, qr_code = ?, geo_enabled = 1, geo_locked = 1, office_lat = ?, office_lng = ?, radius_meters = 50
           WHERE id = ?""",
        (
            payload.branch_code.strip().upper(), payload.branch_name.strip(), payload.address.strip(),
            payload.qr_code.strip().upper(),
            payload.office_lat, payload.office_lng, branch_id
        )
    )
    log_audit(conn, current_user["email"], comp["company_name"] if comp else "Company", "Edited & Locked Branch GPS", f"Updated {payload.branch_name} ({payload.office_lat}, {payload.office_lng}) - 50m")
    conn.commit()
    conn.close()
    return {"message": f"Location '{payload.branch_name}' updated and locked at 50m"}

@app.post("/api/superadmin/branches/{branch_id}/unlock-geo")
def superadmin_emergency_unlock_geo(
    branch_id: int,
    payload: Optional[EmergencyUnlockGeoRequest] = None,
    current_user: dict = Depends(get_current_user)
):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="SECURITY VIOLATION: Only Super Admin can trigger Emergency GPS Unlock.")

    conn = get_db_connection()
    branch = conn.execute("SELECT * FROM branches WHERE id = ?", (branch_id,)).fetchone()
    if not branch:
        conn.close()
        raise HTTPException(status_code=404, detail="Branch not found")

    comp = conn.execute("SELECT company_name FROM companies WHERE id = ?", (branch["company_id"],)).fetchone()
    reason_text = (payload.reason.strip() if payload and payload.reason else "") or "Emergency Office Relocation Remap"

    conn.execute("UPDATE branches SET geo_locked = 2, remap_reason = ? WHERE id = ?", (reason_text, branch_id))
    conn.execute(
        "INSERT INTO notices (company_id, title, message, posted_by, posted_at) VALUES (?, ?, ?, 'Super Admin (Emergency Security)', ?)",
        (
            branch["company_id"],
            f"EMERGENCY GPS REMAP UNLOCKED: {branch['branch_name']}",
            f"Super Admin unlocked office coordinates for one-time remapping ({reason_text}). Company Admin must capture live location inside the new office to re-lock 50m QR security.",
            now_ist().strftime("%Y-%m-%d %I:%M %p")
        )
    )
    log_audit(
        conn, current_user["email"], comp["company_name"] if comp else "Company",
        "EMERGENCY GPS UNLOCK",
        f"Unlocked {branch['branch_name']} (ID {branch_id}) for one-time Admin remap. Reason: {reason_text}"
    )
    conn.commit()
    conn.close()
    return {
        "message": f"EMERGENCY UNLOCK ACTIVE for {branch['branch_name']}! Company Admin can now remap live office GPS once—it will auto-lock immediately after saving."
    }

@app.put("/api/superadmin/attendance/{record_id}")
def superadmin_edit_attendance(record_id: int, payload: SuperAdminAttendanceEditRequest, current_user: dict = Depends(get_current_user)):
    if current_user["role"] != "SuperAdmin":
        raise HTTPException(status_code=403, detail="Access Denied: Only Super Admin has override permission to edit attendance.")
    conn = get_db_connection()
    rec = conn.execute("SELECT * FROM attendance WHERE id = ?", (record_id,)).fetchone()
    if not rec:
        conn.close()
        raise HTTPException(status_code=404, detail="Attendance record not found")

    comp = conn.execute("SELECT company_name FROM companies WHERE id = ?", (rec["company_id"],)).fetchone()
    clean_out = payload.check_out.strip() if payload.check_out else None
    locked_flag = 1 if clean_out else 0
    conn.execute(
        """UPDATE attendance
           SET check_in = ?, check_out = ?, status = ?, worked_hours = ?, overtime_hours = ?, is_locked = ?
           WHERE id = ?""",
        (payload.check_in.strip(), clean_out, payload.status, payload.worked_hours, payload.overtime_hours, locked_flag, record_id)
    )
    log_audit(
        conn, current_user["email"], comp["company_name"] if comp else "Company",
        "Attendance Override",
        f"{rec['full_name']} ({rec['date']}): {rec['check_in']}→{rec['check_out']} changed to {payload.check_in}→{clean_out} ({payload.status}, {payload.worked_hours}h + {payload.overtime_hours}h OT)"
    )
    conn.commit()
    conn.close()
    return {"message": f"Super Admin Override: Updated attendance for {rec['full_name']} ({rec['date']})"}

# ============================================================================
# 8. DASHBOARD SUMMARY & NOTICE BOARD
# ============================================================================

@app.get("/api/dashboard/summary")
def get_dashboard_summary(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    today_str = now_ist().strftime("%Y-%m-%d")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)

    if cid == 0:
        conn.close()
        return {
            "company": None,
            "viewer_role": current_user["role"],
            "latest_name": current_user["name"],
            "latest_department": current_user["department"],
            "latest_permissions": DEFAULT_ROLE_PERMISSIONS["SuperAdmin"],
            "company_status": "NO COMPANY ONBOARDED YET",
            "is_company_off": False,
            "metrics": {"total_employees": 0, "present_today": 0, "absent_today": 0, "on_leave": 0},
            "leave_balances": {"cl": 6, "sl": 6, "el": 12},
            "notices": [],
            "recent_activity": []
        }

    company = conn.execute("SELECT * FROM companies WHERE id = ?", (cid,)).fetchone()
    total_emp = conn.execute("SELECT COUNT(*) FROM employees WHERE company_id = ?", (cid,)).fetchone()[0]
    off_today = conn.execute("SELECT * FROM company_offs WHERE company_id = ? AND off_date = ?", (cid, today_str)).fetchone()
    present_today = conn.execute(
        "SELECT COUNT(DISTINCT emp_code) FROM attendance WHERE company_id = ? AND date = ?", (cid, today_str)
    ).fetchone()[0]
    on_leave_today = conn.execute(
        "SELECT COUNT(*) FROM leaves WHERE company_id = ? AND status = 'Approved' AND start_date <= ? AND end_date >= ?",
        (cid, today_str, today_str)
    ).fetchone()[0]
    recent_rows = conn.execute(
        "SELECT * FROM attendance WHERE company_id = ? AND date = ? ORDER BY id DESC LIMIT 6", (cid, today_str)
    ).fetchall()
    notices = conn.execute("SELECT * FROM notices WHERE company_id = ? ORDER BY id DESC LIMIT 4", (cid,)).fetchall()

    emp_profile = conn.execute("SELECT * FROM employees WHERE email = ? AND company_id = ?", (current_user["email"], cid)).fetchone()
    live_perms = get_live_user_permissions(conn, current_user)
    conn.close()

    absent_today = 0 if off_today else max(total_emp - present_today - on_leave_today, 0)

    return {
        "company": serialize_company(company) if company else None,
        "viewer_role": emp_profile["role"] if emp_profile else current_user["role"],
        "latest_name": emp_profile["full_name"] if emp_profile else current_user["name"],
        "latest_department": emp_profile["department"] if emp_profile else current_user["department"],
        "latest_permissions": live_perms,
        "company_status": f"COMPANY OFF ({off_today['title']})" if off_today else "COMPANY ON (Working Day)",
        "is_company_off": bool(off_today),
        "metrics": {
            "total_employees": total_emp,
            "present_today": present_today,
            "absent_today": absent_today,
            "on_leave": on_leave_today
        },
        "leave_balances": {
            "cl": emp_profile["cl_balance"] if emp_profile else 6,
            "sl": emp_profile["sl_balance"] if emp_profile else 6,
            "el": emp_profile["el_balance"] if emp_profile else 12,
        },
        "notices": [dict(n) for n in notices],
        "recent_activity": [
            {
                "id": r["id"],
                "name": r["full_name"],
                "department": r["department"],
                "method": r["method"],
                "time": f"{r['check_in']} → {r['check_out'] or 'Active'} ({r['worked_hours']}h | OT: {r['overtime_hours']}h)",
                "status": r["status"],
                "is_locked": bool(r["is_locked"])
            }
            for r in recent_rows
        ]
    }

@app.post("/api/notices")
def post_notice(payload: NoticeCreate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_alerts", "Permission denied")
    cid = resolve_company_id(conn, current_user, company_id)
    if cid == 0:
        conn.close()
        raise HTTPException(status_code=400, detail="Onboard a company first")
    conn.execute(
        "INSERT INTO notices (company_id, title, message, posted_by, posted_at) VALUES (?, ?, ?, ?, ?)",
        (cid, payload.title.strip(), payload.message.strip(), current_user["name"], now_ist().strftime("%Y-%m-%d %I:%M %p"))
    )
    conn.commit()
    conn.close()
    return {"message": "Notice published"}

@app.delete("/api/notices/{notice_id}")
def delete_notice(notice_id: int, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_alerts", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    conn.execute("DELETE FROM notices WHERE id = ? AND company_id = ?", (notice_id, cid))
    conn.commit()
    conn.close()
    return {"message": "Notice removed"}

# ============================================================================
# 9. STRICT 50M GEO-FENCING, PAYROLL SETTINGS & MONTH FREEZE
# ============================================================================

@app.get("/api/settings/geofence")
def get_geofence(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    branch = conn.execute("SELECT * FROM branches WHERE company_id = ? ORDER BY id ASC LIMIT 1", (cid,)).fetchone()
    conn.close()
    if not branch:
        return {
            "enabled": 0,
            "geo_locked": 0,
            "remap_reason": "",
            "office_lat": 28.6139,
            "office_lng": 77.2090,
            "radius_meters": STRICT_GEO_RADIUS_METERS
        }
    return {
        "branch_id": branch["id"],
        "branch_name": branch["branch_name"],
        "enabled": int(branch["geo_enabled"] or 0),
        "geo_locked": int(branch.get("geo_locked") or 0),
        "remap_reason": branch.get("remap_reason") or "",
        "office_lat": branch["office_lat"],
        "office_lng": branch["office_lng"],
        "radius_meters": STRICT_GEO_RADIUS_METERS
    }

@app.put("/api/settings/geofence")
def update_geofence(payload: GeoSettingsUpdate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        conn.close()
        raise HTTPException(status_code=403, detail="Only Company Admin or Super Admin can lock office GPS location")

    cid = resolve_company_id(conn, current_user, company_id)
    branch = conn.execute("SELECT * FROM branches WHERE company_id = ? ORDER BY id ASC LIMIT 1", (cid,)).fetchone()
    if not branch:
        conn.close()
        raise HTTPException(status_code=404, detail="Company branch not found")

    lock_state = int(branch.get("geo_locked") or 0)
    if lock_state == 1 and current_user["role"] != "SuperAdmin":
        conn.close()
        raise HTTPException(
            status_code=403,
            detail="PERMANENTLY LOCKED: Office GPS coordinates are locked. Ask Super Admin to trigger Emergency GPS Unlock for remapping."
        )

    was_emergency_remap = (lock_state == 2)
    conn.execute(
        """UPDATE branches
           SET geo_enabled = 1, geo_locked = 1, remap_reason = '', office_lat = ?, office_lng = ?, radius_meters = ?
           WHERE id = ?""",
        (payload.office_lat, payload.office_lng, STRICT_GEO_RADIUS_METERS, branch["id"])
    )
    comp = conn.execute("SELECT company_name FROM companies WHERE id = ?", (cid,)).fetchone()
    action_label = "Emergency GPS Remapped & Re-Locked" if was_emergency_remap else "Office GPS Captured & Locked"
    log_audit(
        conn, current_user["email"], comp["company_name"] if comp else "Company",
        action_label,
        f"Locked {branch['branch_name']} at ({payload.office_lat}, {payload.office_lng}) with strict {STRICT_GEO_RADIUS_METERS}m QR radius"
    )
    conn.commit()
    conn.close()
    return {
        "message": (
            f"Emergency Remap Complete! New office location ({payload.office_lat}, {payload.office_lng}) is now PERMANENTLY RE-LOCKED with a strict 50m QR geofence."
            if was_emergency_remap
            else f"Office Live Location ({payload.office_lat}, {payload.office_lng}) PERMANENTLY LOCKED! QR attendance now works strictly within 50m."
        ),
        "geo_locked": 1,
        "radius_meters": STRICT_GEO_RADIUS_METERS
    }

@app.get("/api/settings/payroll")
def get_payroll_settings(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    row = conn.execute("SELECT statutory_enabled, ot_multiplier, frozen_months_json FROM companies WHERE id = ?", (cid,)).fetchone()
    conn.close()
    frozen = []
    if row and row.get("frozen_months_json"):
        try:
            frozen = json.loads(row["frozen_months_json"])
        except Exception:
            frozen = []
    return {
        "statutory_enabled": bool(row["statutory_enabled"]) if row else True,
        "ot_multiplier": float(row.get("ot_multiplier") or 1.0) if row else 1.0,
        "frozen_months": frozen
    }

@app.put("/api/settings/payroll")
def update_payroll_settings(payload: PayrollSettingsUpdate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Permission denied")
    cid = resolve_company_id(conn, current_user, company_id)
    mult = float(payload.ot_multiplier or 1.0)
    conn.execute("UPDATE companies SET statutory_enabled = ?, ot_multiplier = ? WHERE id = ?", (1 if payload.statutory_enabled else 0, mult, cid))
    conn.commit()
    conn.close()
    return {"message": f"Payroll Settings Updated (Statutory: {'ON' if payload.statutory_enabled else 'OFF'}, OT Rate: {mult}x)"}

@app.post("/api/payroll/freeze-month")
def freeze_or_unfreeze_month(payload: MonthFreezeRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Permission denied")
    cid = resolve_company_id(conn, current_user, company_id)
    row = conn.execute("SELECT frozen_months_json FROM companies WHERE id = ?", (cid,)).fetchone()
    frozen = []
    if row and row.get("frozen_months_json"):
        try:
            frozen = json.loads(row["frozen_months_json"])
        except Exception:
            frozen = []
    if payload.freeze and payload.month not in frozen:
        frozen.append(payload.month)
    elif not payload.freeze and payload.month in frozen:
        frozen.remove(payload.month)
    conn.execute("UPDATE companies SET frozen_months_json = ? WHERE id = ?", (json.dumps(frozen), cid))
    conn.commit()
    conn.close()
    return {"message": f"Month {payload.month} is now {'LOCKED / FROZEN' if payload.freeze else 'UNFROZEN'}", "frozen_months": frozen}

# ============================================================================
# 10. DEPARTMENTS, EMPLOYEES, BULK CSV IMPORT & DEVICE RESET
# ============================================================================

@app.get("/api/departments")
def list_departments(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    rows = conn.execute("SELECT * FROM departments WHERE company_id = ? ORDER BY name ASC", (cid,)).fetchall()
    conn.close()
    return [dict(row) for row in rows]

@app.post("/api/departments")
def create_department(payload: DepartmentCreate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_departments", "Permission denied")
    cid = resolve_company_id(conn, current_user, company_id)
    dept_name = payload.name.strip()
    try:
        conn.execute("INSERT INTO departments (company_id, name) VALUES (?, ?)", (cid, dept_name))
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="Department already exists in this company")
    conn.close()
    return {"message": f"Department '{dept_name}' created"}

@app.get("/api/employees")
def list_employees(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    perms = get_live_user_permissions(conn, current_user)
    if perms.get("view_employees") or perms.get("mark_staff_attendance") or perms.get("manage_payroll") or perms.get("manage_alerts"):
        rows = conn.execute("SELECT * FROM employees WHERE company_id = ? ORDER BY id ASC", (cid,)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM employees WHERE company_id = ? AND email = ?", (cid, current_user["email"])).fetchall()
    conn.close()

    result = []
    for r in rows:
        item = dict(r)
        item["permissions"] = parse_permissions(item.get("permissions_json"), item.get("role", "Employee"))
        result.append(item)
    return result

@app.post("/api/employees")
def add_employee(emp: EmployeeCreate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Only Super Admin or Company Admin can register employees & set first passwords.")

    raw_password = (emp.password or "").strip()
    if len(raw_password) < 4:
        raise HTTPException(status_code=400, detail="Initial password must be at least 4 characters.")

    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    if cid == 0:
        conn.close()
        raise HTTPException(status_code=400, detail="Please onboard a company first.")

    comp = conn.execute("SELECT company_name, plan_tier, max_employees, plan_expiry FROM companies WHERE id = ?", (cid,)).fetchone()
    if comp and is_plan_expired(comp["plan_expiry"]) and current_user["role"] != "SuperAdmin":
        conn.close()
        raise HTTPException(status_code=403, detail=f"Subscription expired on {comp['plan_expiry']}. Renew plan to add staff.")

    curr_count = conn.execute("SELECT COUNT(*) FROM employees WHERE company_id = ?", (cid,)).fetchone()[0]
    if comp and curr_count >= (comp["max_employees"] or 100):
        conn.close()
        raise HTTPException(
            status_code=403,
            detail=f"Subscription Limit Reached ({curr_count}/{comp['max_employees']} employees on {comp['plan_tier']} Plan)."
        )

    clean_email = emp.email.strip().lower()
    clean_name = emp.full_name.strip()
    clean_dept = emp.department.strip()
    clean_code = emp.emp_code.strip().upper()
    resolved_perms = parse_permissions(json.dumps(emp.permissions) if emp.permissions else None, emp.role)

    if conn.execute("SELECT id FROM users WHERE email = ?", (clean_email,)).fetchone():
        conn.close()
        raise HTTPException(status_code=400, detail=f"Email '{clean_email}' is already in use.")

    try:
        conn.execute(
            """INSERT INTO employees (company_id, emp_code, full_name, email, phone, department, designation, shift, role, permissions_json, monthly_salary, status, joined_date)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)""",
            (
                cid, clean_code, clean_name, clean_email,
                (emp.phone or "").strip(), clean_dept, emp.designation.strip(),
                emp.shift, emp.role, json.dumps(resolved_perms), emp.monthly_salary, now_ist().strftime("%Y-%m-%d")
            )
        )
        conn.execute(
            "INSERT INTO users (company_id, full_name, email, phone, password_hash, role, department) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (cid, clean_name, clean_email, (emp.phone or "").strip(), hash_password(raw_password), emp.role, clean_dept)
        )
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="Employee ID already exists in this company")
    conn.close()
    return {"message": f"Created {clean_name} | Login: {clean_email} | First Password: {raw_password}"}

@app.post("/api/employees/bulk-import")
def bulk_import_employees(payload: BulkEmployeeImportRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Only Super Admin or Company Admin can bulk import staff.")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    created_count = 0
    skipped = []
    today_str = now_ist().strftime("%Y-%m-%d")

    for item in payload.employees:
        c_code = item.emp_code.strip().upper()
        c_email = item.email.strip().lower()
        c_name = item.full_name.strip()
        if not c_code or not c_email or not c_name:
            continue
        if conn.execute("SELECT id FROM users WHERE email = ?", (c_email,)).fetchone():
            skipped.append(c_email)
            continue
        try:
            perms = parse_permissions(None, item.role or "Employee")
            conn.execute(
                """INSERT INTO employees (company_id, emp_code, full_name, email, phone, department, designation, shift, role, permissions_json, monthly_salary, status, joined_date)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', ?)""",
                (cid, c_code, c_name, c_email, (item.phone or "").strip(), item.department.strip(), item.designation.strip(), item.shift, item.role or "Employee", json.dumps(perms), float(item.monthly_salary or 25000.0), today_str)
            )
            conn.execute(
                "INSERT INTO users (company_id, full_name, email, phone, password_hash, role, department) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (cid, c_name, c_email, (item.phone or "").strip(), hash_password((item.password or "Welcome@123").strip()), item.role or "Employee", item.department.strip())
            )
            created_count += 1
        except Exception:
            skipped.append(c_code)

    conn.commit()
    conn.close()
    return {
        "message": f"Bulk Import Complete: {created_count} employees created ({len(skipped)} skipped/duplicates)."
    }

@app.patch("/api/employees/{emp_id}/reset-device")
def reset_employee_device_lock(emp_id: int, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE id = ? AND company_id = ?", (emp_id, cid)).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee not found")
    conn.execute("UPDATE employees SET bound_device_id = '' WHERE id = ?", (emp_id,))
    conn.execute("UPDATE users SET bound_device_id = '' WHERE email = ? AND company_id = ?", (emp["email"], cid))
    conn.commit()
    conn.close()
    return {"message": f"Device binding reset for {emp['full_name']}. Next phone login will become their registered device."}

@app.put("/api/employees/{emp_id}")
def update_employee(emp_id: int, emp: EmployeeUpdate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Only Super Admin or Admin can edit employee profiles")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    existing = conn.execute("SELECT * FROM employees WHERE id = ? AND company_id = ?", (emp_id, cid)).fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee not found in your company")

    clean_code = emp.emp_code.strip().upper()
    clean_name = emp.full_name.strip()
    clean_email = emp.email.strip().lower()
    clean_dept = emp.department.strip()
    new_role = emp.role or existing["role"]
    resolved_perms = parse_permissions(
        json.dumps(emp.permissions) if emp.permissions is not None else existing["permissions_json"],
        new_role
    )

    try:
        conn.execute(
            """UPDATE employees
               SET emp_code = ?, full_name = ?, email = ?, phone = ?, department = ?, designation = ?, shift = ?, role = ?, permissions_json = ?, monthly_salary = ?
               WHERE id = ? AND company_id = ?""",
            (
                clean_code, clean_name, clean_email,
                (emp.phone or "").strip(), clean_dept, emp.designation.strip(),
                emp.shift, new_role, json.dumps(resolved_perms), emp.monthly_salary, emp_id, cid
            )
        )
        conn.execute(
            "UPDATE users SET full_name = ?, email = ?, phone = ?, department = ?, role = ? WHERE email = ? AND company_id = ?",
            (clean_name, clean_email, (emp.phone or "").strip(), clean_dept, new_role, existing["email"], cid)
        )
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="Employee Code or Email already exists")
    conn.close()
    return {"message": f"Updated profile & permissions for {clean_name}"}

@app.patch("/api/employees/{emp_id}/permissions")
def update_employee_permissions(emp_id: int, payload: PermissionsUpdateRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Only Super Admin or Admin can assign permissions")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE id = ? AND company_id = ?", (emp_id, cid)).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee not found in your company")
    clean_perms = parse_permissions(json.dumps(payload.permissions), "Employee")
    conn.execute("UPDATE employees SET permissions_json = ? WHERE id = ? AND company_id = ?", (json.dumps(clean_perms), emp_id, cid))
    conn.commit()
    conn.close()
    return {"message": f"Updated access permissions for {emp['full_name']}"}

@app.patch("/api/employees/{emp_id}/reset-password")
def admin_reset_password(emp_id: int, payload: AdminResetPasswordRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE id = ? AND company_id = ?", (emp_id, cid)).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee not found in your company")
    conn.execute("UPDATE users SET password_hash = ? WHERE email = ? AND company_id = ?", (hash_password(payload.new_password.strip()), emp["email"], cid))
    conn.commit()
    conn.close()
    return {"message": f"Password reset for {emp['full_name']} ({emp['email']}) to: {payload.new_password.strip()}"}

@app.delete("/api/employees/{emp_id}")
def delete_employee(emp_id: int, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ["SuperAdmin", "Admin"]:
        raise HTTPException(status_code=403, detail="Unauthorized")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE id = ? AND company_id = ?", (emp_id, cid)).fetchone()
    if emp:
        conn.execute("DELETE FROM users WHERE email = ? AND company_id = ?", (emp["email"], cid))
        conn.execute("DELETE FROM employees WHERE id = ? AND company_id = ?", (emp_id, cid))
        conn.commit()
    conn.close()
    return {"message": "Employee removed"}

# ============================================================================
# 11. COMPANY OFFS, ATTENDANCE ENGINE (50M GPS) & MISSED PUNCH REGULARIZATION
# ============================================================================

@app.get("/api/company-offs")
def list_company_offs(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    rows = conn.execute("SELECT * FROM company_offs WHERE company_id = ? ORDER BY off_date DESC", (cid,)).fetchall()
    conn.close()
    return [dict(row) for row in rows]

@app.post("/api/company-offs")
def add_company_off(payload: CompanyOffCreate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Permission denied")
    cid = resolve_company_id(conn, current_user, company_id)
    try:
        conn.execute(
            "INSERT INTO company_offs (company_id, off_date, title, created_by) VALUES (?, ?, ?, ?)",
            (cid, payload.off_date, payload.title.strip(), current_user["name"])
        )
        conn.commit()
    except Exception:
        conn.close()
        raise HTTPException(status_code=400, detail="Date already marked as Company Off")
    conn.close()
    return {"message": f"Company Off declared for {payload.off_date}"}

@app.post("/api/company-offs/auto-sundays")
def mark_auto_sundays(payload: AutoSundayRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    year, mon = map(int, payload.month.split("-"))
    total_days = calendar.monthrange(year, mon)[1]
    added = 0
    for day in range(1, total_days + 1):
        dt = datetime(year, mon, day)
        if dt.weekday() == 6:
            d_str = dt.strftime("%Y-%m-%d")
            cur = conn.execute(
                "INSERT OR IGNORE INTO company_offs (company_id, off_date, title, created_by) VALUES (?, ?, ?, ?)",
                (cid, d_str, "Sunday Weekly Off", current_user["name"])
            )
            if cur.rowcount > 0:
                added += 1
    conn.commit()
    conn.close()
    return {"message": f"Marked {added} Sundays as Company Off for {payload.month}"}

@app.delete("/api/company-offs/{off_id}")
def delete_company_off(off_id: int, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    conn.execute("DELETE FROM company_offs WHERE id = ? AND company_id = ?", (off_id, cid))
    conn.commit()
    conn.close()
    return {"message": "Company Off removed"}

@app.get("/api/attendance/qr-token")
def get_qr_token(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    branches = conn.execute("SELECT * FROM branches WHERE company_id = ? ORDER BY id ASC", (cid,)).fetchall()
    conn.close()
    primary = branches[0] if branches else None
    return {
        "type": primary["branch_name"] if primary else "Office Gate QR",
        "qr_code": primary["qr_code"] if primary else f"ATTENDIFY-CO{cid}-GATE-01",
        "geo_locked": int(primary.get("geo_locked") or 0) if primary else 0,
        "radius_meters": STRICT_GEO_RADIUS_METERS,
        "branches": [dict(b) for b in branches]
    }

@app.get("/api/attendance/today")
def get_today_attendance(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    today_str = now_ist().strftime("%Y-%m-%d")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    perms = get_live_user_permissions(conn, current_user)
    if perms.get("mark_staff_attendance") or perms.get("view_all_reports") or perms.get("view_employees"):
        rows = conn.execute("SELECT * FROM attendance WHERE company_id = ? AND date = ? ORDER BY id DESC", (cid, today_str)).fetchall()
    else:
        emp = conn.execute("SELECT emp_code FROM employees WHERE email = ? AND company_id = ?", (current_user["email"], cid)).fetchone()
        code = emp["emp_code"] if emp else ""
        rows = conn.execute("SELECT * FROM attendance WHERE company_id = ? AND date = ? AND emp_code = ? ORDER BY id DESC", (cid, today_str, code)).fetchall()
    conn.close()
    return [dict(row) for row in rows]

def _record_checkin(conn, cid: int, emp_code: str, method: str, status: Optional[str] = None, branch_name: str = "Head Office", selfie_data: Optional[str] = None, distance_meters: int = 0):
    now_dt = now_ist()
    today_str = now_dt.strftime("%Y-%m-%d")
    now_time = now_dt.strftime("%I:%M %p")

    emp = conn.execute("SELECT * FROM employees WHERE company_id = ? AND emp_code = ?", (cid, emp_code.strip().upper())).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail=f"Employee ID '{emp_code}' not found in this company")

    existing = conn.execute("SELECT * FROM attendance WHERE company_id = ? AND emp_code = ? AND date = ?", (cid, emp["emp_code"], today_str)).fetchone()
    if existing:
        conn.close()
        raise HTTPException(status_code=400, detail=f"LOCKED: {emp['full_name']}'s attendance is already recorded at {existing['check_in']}.")

    resolved_status = status or evaluate_shift_status(emp["shift"], now_dt)

    off_today = conn.execute("SELECT * FROM company_offs WHERE company_id = ? AND off_date = ?", (cid, today_str)).fetchone()
    is_off = 1 if off_today else 0

    conn.execute(
        """INSERT INTO attendance (company_id, branch_name, emp_code, full_name, department, date, check_in, worked_hours, overtime_hours, is_company_off, is_locked, method, status, selfie_data, distance_meters)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0.0, 0.0, ?, 0, ?, ?, ?, ?)""",
        (cid, branch_name, emp["emp_code"], emp["full_name"], emp["department"], today_str, now_time, is_off, method, resolved_status, selfie_data, int(distance_meters))
    )

    if resolved_status == "Late":
        alert_msg = f"ATTENDIFY Alert: {emp['full_name']} ({emp['emp_code']}) checked in LATE for {emp['shift']} at {branch_name} ({now_time})."
        log_system_alert(conn, cid, emp["emp_code"], emp["full_name"], emp["phone"] or emp["email"], "WhatsApp + Email", "Late Arrival Alert", alert_msg)

    conn.commit()
    conn.close()
    return {
        "message": f"Welcome {emp['full_name']}, Check-in recorded as {resolved_status} at {now_time} ({branch_name} • {int(distance_meters)}m)!",
        "employee_name": emp["full_name"],
        "status": resolved_status
    }

@app.post("/api/attendance/manual")
def mark_manual_attendance(payload: ManualAttendanceRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "mark_staff_attendance", "Permission denied")
    cid = resolve_company_id(conn, current_user, company_id)
    branch = conn.execute("SELECT branch_name FROM branches WHERE company_id = ? LIMIT 1", (cid,)).fetchone()
    b_name = branch["branch_name"] if branch else "Head Office"
    return _record_checkin(conn, cid, payload.emp_code, "Manual", payload.status, b_name, None, 0)

@app.post("/api/attendance/qr-checkin")
def mark_qr_attendance(payload: QRAttendanceRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    perms = get_live_user_permissions(conn, current_user)
    emp_code = payload.emp_code.strip().upper()

    if not perms.get("mark_staff_attendance"):
        own_emp = conn.execute("SELECT emp_code FROM employees WHERE company_id = ? AND email = ?", (cid, current_user["email"])).fetchone()
        if not own_emp or own_emp["emp_code"] != emp_code:
            conn.close()
            raise HTTPException(status_code=403, detail="You only have permission to mark your own attendance.")

    scanned = payload.qr_code.strip().upper()
    branch = conn.execute("SELECT * FROM branches WHERE company_id = ? AND qr_code = ?", (cid, scanned)).fetchone()
    valid_personal_qr = f"ATTENDIFY-EMP-{emp_code}"

    if not branch and scanned not in [valid_personal_qr, emp_code]:
        conn.close()
        raise HTTPException(status_code=400, detail="Invalid QR Pass for this company/branch!")

    active_branch = branch or conn.execute("SELECT * FROM branches WHERE company_id = ? ORDER BY id ASC LIMIT 1", (cid,)).fetchone()
    measured_dist = 0
    if active_branch:
        lock_state = int(active_branch.get("geo_locked") or 0)
        is_geo_configured = (active_branch["geo_enabled"] == 1) and (lock_state in [1, 2])
        if not is_geo_configured:
            conn.close()
            raise HTTPException(
                status_code=403,
                detail="OFFICE GPS NOT LOCKED: Ask your Company Admin to capture & lock live office GPS location first."
            )
        if lock_state == 2:
            conn.close()
            raise HTTPException(
                status_code=403,
                detail="EMERGENCY REMAP PENDING: Super Admin unlocked office GPS for relocation. QR attendance is paused until Admin locks the new office location."
            )
        if payload.lat is None or payload.lng is None:
            conn.close()
            raise HTTPException(
                status_code=400,
                detail=f"GPS REQUIRED: Turn ON Location to verify you are within {STRICT_GEO_RADIUS_METERS}m of {active_branch['branch_name']}."
            )
        dist = haversine_meters(active_branch["office_lat"], active_branch["office_lng"], payload.lat, payload.lng)
        measured_dist = int(round(dist))
        if dist > STRICT_GEO_RADIUS_METERS:
            conn.close()
            raise HTTPException(
                status_code=403,
                detail=f"ANTI-PROXY BLOCKED: You are {measured_dist}m away from {active_branch['branch_name']}. QR check-in is strictly allowed only within {STRICT_GEO_RADIUS_METERS}m!"
            )

    b_name = active_branch["branch_name"] if active_branch else "Head Office"
    label = f"Camera QR + Selfie ({measured_dist}m)" if payload.selfie_data else f"Gate QR ({measured_dist}m)"
    return _record_checkin(conn, cid, emp_code, label, None, b_name, payload.selfie_data, measured_dist)

@app.post("/api/attendance/checkout/{record_id}")
def mark_checkout(record_id: int, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    out_time = now_ist().strftime("%I:%M %p")
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    record = conn.execute("SELECT * FROM attendance WHERE id = ? AND company_id = ?", (record_id, cid)).fetchone()
    if not record:
        conn.close()
        raise HTTPException(status_code=404, detail="Attendance record not found in your company")
    if record["check_out"] or record["is_locked"] == 1:
        conn.close()
        raise HTTPException(status_code=400, detail="LOCKED: Attendance is already completed.")

    off_day = conn.execute("SELECT * FROM company_offs WHERE company_id = ? AND off_date = ?", (cid, record["date"])).fetchone()
    new_status = record["status"]

    if off_day or record["is_company_off"] == 1:
        reg_hrs, ot_hrs = 0.0, 0.0
    else:
        total_hrs = calculate_hours(record["check_in"], out_time)
        if total_hrs < 4.0:
            new_status = "Half-Day"
        reg_hrs = min(total_hrs, 8.0)
        ot_hrs = round(max(total_hrs - 8.0, 0.0), 2)

    conn.execute(
        "UPDATE attendance SET check_out = ?, worked_hours = ?, overtime_hours = ?, status = ?, is_locked = 1 WHERE id = ? AND company_id = ?",
        (out_time, reg_hrs, ot_hrs, new_status, record_id, cid)
    )
    conn.commit()
    conn.close()
    return {"message": f"Goodbye {record['full_name']}, Checked out at {out_time} | Regular: {reg_hrs}h, OT: {ot_hrs}h"}

# --- Missed Punch & Attendance Regularization Endpoints ---

@app.get("/api/attendance/regularizations")
def list_regularizations(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    perms = get_live_user_permissions(conn, current_user)
    if current_user["role"] in ["SuperAdmin", "Admin"] or perms.get("mark_staff_attendance") or perms.get("approve_leaves"):
        rows = conn.execute("SELECT * FROM regularization_requests WHERE company_id = ? ORDER BY id DESC", (cid,)).fetchall()
    else:
        emp = conn.execute("SELECT emp_code FROM employees WHERE email = ? AND company_id = ?", (current_user["email"], cid)).fetchone()
        code = emp["emp_code"] if emp else ""
        rows = conn.execute("SELECT * FROM regularization_requests WHERE company_id = ? AND emp_code = ? ORDER BY id DESC", (cid, code)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/attendance/regularizations")
def submit_regularization(payload: RegularizationCreateRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE email = ? AND company_id = ?", (current_user["email"], cid)).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee profile not found")

    conn.execute(
        """INSERT INTO regularization_requests (company_id, emp_code, full_name, department, date, requested_check_in, requested_check_out, reason, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)""",
        (
            cid, emp["emp_code"], emp["full_name"], emp["department"],
            payload.date.strip(), payload.requested_check_in.strip(), payload.requested_check_out.strip(),
            payload.reason.strip(), now_ist().strftime("%Y-%m-%d %I:%M %p")
        )
    )
    conn.commit()
    conn.close()
    return {"message": f"Missed Punch Regularization submitted for {payload.date}"}

@app.patch("/api/attendance/regularizations/{req_id}")
def review_regularization(req_id: int, payload: RegularizationActionRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "mark_staff_attendance", "Unauthorized to approve attendance corrections")
    cid = resolve_company_id(conn, current_user, company_id)
    req_row = conn.execute("SELECT * FROM regularization_requests WHERE id = ? AND company_id = ?", (req_id, cid)).fetchone()
    if not req_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Request not found")

    conn.execute("UPDATE regularization_requests SET status = ? WHERE id = ?", (payload.status, req_id))

    if payload.status == "Approved":
        try:
            total_hrs = calculate_hours(req_row["requested_check_in"], req_row["requested_check_out"])
        except Exception:
            total_hrs = 8.0
        reg_hrs = min(total_hrs, 8.0)
        ot_hrs = round(max(total_hrs - 8.0, 0.0), 2)
        existing_att = conn.execute(
            "SELECT id FROM attendance WHERE company_id = ? AND emp_code = ? AND date = ?",
            (cid, req_row["emp_code"], req_row["date"])
        ).fetchone()
        if existing_att:
            conn.execute(
                """UPDATE attendance
                   SET check_in = ?, check_out = ?, worked_hours = ?, overtime_hours = ?, method = 'Regularized', status = 'Present', is_locked = 1
                   WHERE id = ?""",
                (req_row["requested_check_in"], req_row["requested_check_out"], reg_hrs, ot_hrs, existing_att["id"])
            )
        else:
            conn.execute(
                """INSERT INTO attendance (company_id, branch_name, emp_code, full_name, department, date, check_in, check_out, worked_hours, overtime_hours, is_company_off, is_locked, method, status)
                   VALUES (?, 'Regularized', ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 'Regularized', 'Present')""",
                (cid, req_row["emp_code"], req_row["full_name"], req_row["department"], req_row["date"], req_row["requested_check_in"], req_row["requested_check_out"], reg_hrs, ot_hrs)
            )

    conn.commit()
    conn.close()
    return {"message": f"Regularization request {payload.status}"}

# ============================================================================
# 12. ADVANCES, PAYROLL, MUSTER ROLL, LEAVES, ALERTS & MONTHLY ANALYTICS
# ============================================================================

@app.get("/api/advances")
def list_advances(month: Optional[str] = None, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    if month:
        rows = conn.execute("SELECT * FROM advances WHERE company_id = ? AND month = ? ORDER BY id DESC", (cid, month)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM advances WHERE company_id = ? ORDER BY id DESC", (cid,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/advances")
def add_advance(payload: AdvanceCreate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE company_id = ? AND emp_code = ?", (cid, payload.emp_code.strip().upper())).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee not found in your company")
    conn.execute(
        "INSERT INTO advances (company_id, emp_code, full_name, month, amount, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (cid, emp["emp_code"], emp["full_name"], payload.month, payload.amount, payload.note.strip(), now_ist().strftime("%Y-%m-%d"))
    )
    conn.commit()
    conn.close()
    return {"message": f"Recorded ₹{payload.amount} advance for {emp['full_name']}"}

@app.delete("/api/advances/{adv_id}")
def delete_advance(adv_id: int, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_payroll", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    conn.execute("DELETE FROM advances WHERE id = ? AND company_id = ?", (adv_id, cid))
    conn.commit()
    conn.close()
    return {"message": "Advance entry deleted"}

@app.get("/api/payroll/summary")
def get_payroll_summary(month: Optional[str] = None, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    target_month = month or now_ist().strftime("%Y-%m")
    year, mon = map(int, target_month.split("-"))
    total_days_in_month = calendar.monthrange(year, mon)[1]

    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    perms = get_live_user_permissions(conn, current_user)
    company = conn.execute("SELECT * FROM companies WHERE id = ?", (cid,)).fetchone()
    statutory_enabled = bool(company["statutory_enabled"]) if company else True
    ot_multiplier = float(company.get("ot_multiplier") or 1.0) if company else 1.0
    frozen_months = []
    if company and company.get("frozen_months_json"):
        try:
            frozen_months = json.loads(company["frozen_months_json"])
        except Exception:
            frozen_months = []

    offs = conn.execute("SELECT * FROM company_offs WHERE company_id = ? AND off_date LIKE ?", (cid, f"{target_month}-%")).fetchall()
    off_dates_set = {o["off_date"] for o in offs}
    company_off_count = len(off_dates_set)
    company_on_days = max(total_days_in_month - company_off_count, 1)

    if perms.get("manage_payroll") or perms.get("view_all_reports"):
        employees = conn.execute("SELECT * FROM employees WHERE company_id = ? ORDER BY id ASC", (cid,)).fetchall()
    else:
        employees = conn.execute("SELECT * FROM employees WHERE company_id = ? AND email = ?", (cid, current_user["email"])).fetchall()

    payroll_rows = []
    for emp in employees:
        att_rows = conn.execute(
            "SELECT * FROM attendance WHERE company_id = ? AND emp_code = ? AND date LIKE ?",
            (cid, emp["emp_code"], f"{target_month}-%")
        ).fetchall()

        valid_att = [r for r in att_rows if r["date"] not in off_dates_set]
        total_on_hours = round(sum(r["worked_hours"] for r in valid_att), 2)
        total_ot_hours = round(sum(r["overtime_hours"] for r in valid_att), 2)
        days_worked_on = len(valid_att)

        approved_leaves = conn.execute(
            "SELECT * FROM leaves WHERE company_id = ? AND applicant_email = ? AND status = 'Approved'",
            (cid, emp["email"])
        ).fetchall()
        paid_leave_days = sum(1 for lv in approved_leaves if lv["start_date"].startswith(target_month) and lv["start_date"] not in off_dates_set)

        adv_rows = conn.execute(
            "SELECT COALESCE(SUM(amount), 0) FROM advances WHERE company_id = ? AND emp_code = ? AND month = ?",
            (cid, emp["emp_code"], target_month)
        ).fetchone()
        advance_deduction = round(float(adv_rows[0] or 0.0), 2)

        monthly_salary = emp["monthly_salary"] or 30000.0
        expected_on_hours = company_on_days * 8.0
        hourly_rate = monthly_salary / expected_on_hours

        effective_payable_hours = total_on_hours + (paid_leave_days * 8.0)
        base_earned = round(effective_payable_hours * hourly_rate, 2)
        ot_pay = round(total_ot_hours * hourly_rate * ot_multiplier, 2)
        gross_earned = round(base_earned + ot_pay, 2)

        if statutory_enabled:
            basic_earned = round(base_earned * 0.50, 2)
            hra_earned = round(base_earned * 0.30, 2)
            special_allowance = round(max(base_earned - basic_earned - hra_earned, 0.0), 2)
            pf_wage = min(basic_earned, 15000.0)
            epf_employee = round(pf_wage * 0.12, 2) if base_earned > 0 else 0.0
            esic_employee = round(gross_earned * 0.0075, 2) if (monthly_salary <= 21000.0 and gross_earned > 0) else 0.0
            professional_tax = 200.0 if gross_earned > 15000.0 else 0.0
            total_statutory_deduction = round(epf_employee + esic_employee + professional_tax, 2)
        else:
            basic_earned, hra_earned, special_allowance = base_earned, 0.0, 0.0
            epf_employee, esic_employee, professional_tax, total_statutory_deduction = 0.0, 0.0, 0.0, 0.0

        net_payable = round(max(gross_earned - total_statutory_deduction - advance_deduction, 0.0), 2)

        payroll_rows.append({
            "emp_id": emp["id"],
            "emp_code": emp["emp_code"],
            "full_name": emp["full_name"],
            "email": emp["email"],
            "phone": emp["phone"] or "",
            "department": emp["department"],
            "designation": emp["designation"],
            "monthly_salary": monthly_salary,
            "company_on_days": company_on_days,
            "company_off_days": company_off_count,
            "days_present_on": days_worked_on,
            "paid_leave_days": paid_leave_days,
            "total_on_hours": total_on_hours,
            "total_ot_hours": total_ot_hours,
            "hourly_rate": round(hourly_rate, 2),
            "base_earned": base_earned,
            "basic_earned": basic_earned,
            "hra_earned": hra_earned,
            "special_allowance": special_allowance,
            "ot_pay": ot_pay,
            "gross_earned": gross_earned,
            "epf_employee": epf_employee,
            "esic_employee": esic_employee,
            "professional_tax": professional_tax,
            "total_statutory_deduction": total_statutory_deduction,
            "advance_deduction": advance_deduction,
            "net_payable_salary": net_payable
        })

    conn.close()
    return {
        "month": target_month,
        "is_frozen": target_month in frozen_months,
        "frozen_months": frozen_months,
        "ot_multiplier": ot_multiplier,
        "company": serialize_company(company) if company else None,
        "statutory_enabled": statutory_enabled,
        "total_days_in_month": total_days_in_month,
        "company_off_days": company_off_count,
        "company_on_days": company_on_days,
        "employees": payroll_rows
    }

@app.get("/api/reports/attendance-register")
def get_attendance_register(month: Optional[str] = None, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "view_all_reports", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    target_month = month or now_ist().strftime("%Y-%m")
    rows = conn.execute(
        """SELECT a.*, e.designation, e.shift
           FROM attendance a
           LEFT JOIN employees e ON a.emp_code = e.emp_code AND a.company_id = e.company_id
           WHERE a.company_id = ? AND a.date LIKE ?
           ORDER BY a.date DESC, a.id DESC""",
        (cid, f"{target_month}-%")
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.get("/api/reports/muster-roll")
def get_muster_roll_grid(month: Optional[str] = None, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "view_all_reports", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    target_month = month or now_ist().strftime("%Y-%m")
    year, mon = map(int, target_month.split("-"))
    total_days = calendar.monthrange(year, mon)[1]

    offs = conn.execute("SELECT off_date FROM company_offs WHERE company_id = ? AND off_date LIKE ?", (cid, f"{target_month}-%")).fetchall()
    off_set = {o["off_date"] for o in offs}

    employees = conn.execute("SELECT emp_code, full_name, department FROM employees WHERE company_id = ? ORDER BY id ASC", (cid,)).fetchall()
    att_rows = conn.execute("SELECT emp_code, date, status FROM attendance WHERE company_id = ? AND date LIKE ?", (cid, f"{target_month}-%")).fetchall()
    att_lookup = {(r["emp_code"], r["date"]): r["status"] for r in att_rows}

    grid = []
    for emp in employees:
        days_list = []
        p_cnt, a_cnt, l_cnt, wo_cnt = 0, 0, 0, 0
        for d in range(1, total_days + 1):
            d_str = f"{target_month}-{d:02d}"
            if d_str in off_set:
                code = "WO"
                wo_cnt += 1
            elif (emp["emp_code"], d_str) in att_lookup:
                st = att_lookup[(emp["emp_code"], d_str)]
                if st == "Late":
                    code = "LT"
                    p_cnt += 1
                    l_cnt += 1
                elif st == "Half-Day":
                    code = "HD"
                    p_cnt += 1
                else:
                    code = "P"
                    p_cnt += 1
            else:
                code = "A"
                a_cnt += 1
            days_list.append({"day": d, "code": code})
        grid.append({
            "emp_code": emp["emp_code"],
            "full_name": emp["full_name"],
            "department": emp["department"],
            "days": days_list,
            "present": p_cnt,
            "absent": a_cnt,
            "late": l_cnt,
            "weekly_off": wo_cnt
        })

    conn.close()
    return {"month": target_month, "total_days": total_days, "rows": grid}

@app.get("/api/leaves")
def list_leaves(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    perms = get_live_user_permissions(conn, current_user)
    if perms.get("approve_leaves"):
        rows = conn.execute("SELECT * FROM leaves WHERE company_id = ? ORDER BY id DESC", (cid,)).fetchall()
    else:
        rows = conn.execute("SELECT * FROM leaves WHERE company_id = ? AND applicant_email = ? ORDER BY id DESC", (cid, current_user["email"])).fetchall()
    conn.close()
    return [dict(row) for row in rows]

@app.post("/api/leaves")
def apply_leave(payload: LeaveCreate, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT full_name, department FROM employees WHERE email = ? AND company_id = ?", (current_user["email"], cid)).fetchone()
    conn.execute(
        """INSERT INTO leaves (company_id, applicant_name, applicant_email, department, leave_type, start_date, end_date, reason, status, applied_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)""",
        (
            cid, emp["full_name"] if emp else current_user["name"], current_user["email"],
            emp["department"] if emp else current_user["department"],
            payload.leave_type, payload.start_date, payload.end_date,
            payload.reason.strip(), now_ist().strftime("%Y-%m-%d %I:%M %p")
        )
    )
    conn.commit()
    conn.close()
    return {"message": "Leave / Gate Pass request submitted"}

@app.patch("/api/leaves/{leave_id}")
def update_leave_status(leave_id: int, payload: LeaveAction, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "approve_leaves", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    leave_row = conn.execute("SELECT * FROM leaves WHERE id = ? AND company_id = ?", (leave_id, cid)).fetchone()
    if not leave_row:
        conn.close()
        raise HTTPException(status_code=404, detail="Leave not found in your company")
    conn.execute("UPDATE leaves SET status = ? WHERE id = ? AND company_id = ?", (payload.status, leave_id, cid))
    conn.commit()
    conn.close()
    return {"message": f"Leave {payload.status}"}

@app.get("/api/alerts/logs")
def get_alert_logs(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_alerts", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    rows = conn.execute("SELECT * FROM alert_logs WHERE company_id = ? ORDER BY id DESC LIMIT 40", (cid,)).fetchall()
    conn.close()
    return [dict(r) for r in rows]

@app.post("/api/alerts/dispatch")
def dispatch_alert(payload: AlertDispatchRequest, company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_alerts", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    emp = conn.execute("SELECT * FROM employees WHERE company_id = ? AND emp_code = ?", (cid, payload.emp_code.strip().upper())).fetchone()
    if not emp:
        conn.close()
        raise HTTPException(status_code=404, detail="Employee not found in your company")
    log_system_alert(conn, cid, emp["emp_code"], emp["full_name"], emp["phone"] or emp["email"], payload.channel, payload.alert_type, payload.message.strip())
    conn.commit()
    conn.close()
    return {"message": f"{payload.channel} alert logged", "phone": emp["phone"] or "", "email": emp["email"]}

@app.get("/api/alerts/daily-summary")
def generate_daily_summary(company_id: Optional[int] = Query(None), current_user: dict = Depends(get_current_user)):
    conn = get_db_connection()
    require_permission(conn, current_user, "manage_alerts", "Unauthorized")
    cid = resolve_company_id(conn, current_user, company_id)
    company = conn.execute("SELECT company_name FROM companies WHERE id = ?", (cid,)).fetchone()
    today_str = now_ist().strftime("%Y-%m-%d")
    total_emp = conn.execute("SELECT COUNT(*) FROM employees WHERE company_id = ?", (cid,)).fetchone()[0]
    att_rows = conn.execute("SELECT * FROM attendance WHERE company_id = ? AND date = ?", (cid, today_str)).fetchall()
    present_codes = {r["emp_code"] for r in att_rows}
    late_names = [r["full_name"] for r in att_rows if r["status"] == "Late"]
    all_emps = conn.execute("SELECT emp_code, full_name FROM employees WHERE company_id = ?", (cid,)).fetchall()
    absent_names = [e["full_name"] for e in all_emps if e["emp_code"] not in present_codes]
    summary_text = (
        f"*{company['company_name'] if company else 'ATTENDIFY'} Daily Report ({today_str})*\n"
        f"• Total Staff: {total_emp}\n"
        f"• Present: {len(present_codes)}\n"
        f"• Late ({len(late_names)}): {', '.join(late_names) if late_names else 'None'}\n"
        f"• Absent ({len(absent_names)}): {', '.join(absent_names) if absent_names else 'None'}"
    )
    conn.close()
    return {"date": today_str, "summary_text": summary_text}

@app.get("/api/analytics/monthly-report")
def get_monthly_analytics_report(
    month: Optional[str] = None,
    company_id: Optional[int] = Query(None),
    current_user: dict = Depends(get_current_user)
):
    target_month = month or now_ist().strftime("%Y-%m")
    year, mon = map(int, target_month.split("-"))
    total_days_in_month = calendar.monthrange(year, mon)[1]

    conn = get_db_connection()
    cid = resolve_company_id(conn, current_user, company_id)
    if cid == 0:
        conn.close()
        return {"month": target_month, "company": None, "summary": {}, "daily_chart": [], "department_chart": [], "employee_matrix": []}

    perms = get_live_user_permissions(conn, current_user)
    is_manager_or_admin = (
        current_user["role"] in ["SuperAdmin", "Admin"]
        or perms.get("view_all_reports")
        or perms.get("manage_payroll")
    )

    company = conn.execute("SELECT * FROM companies WHERE id = ?", (cid,)).fetchone()
    offs = conn.execute("SELECT * FROM company_offs WHERE company_id = ? AND off_date LIKE ?", (cid, f"{target_month}-%")).fetchall()
    off_dates_set = {o["off_date"] for o in offs}
    working_days_count = max(total_days_in_month - len(off_dates_set), 1)

    if is_manager_or_admin:
        employees = conn.execute("SELECT * FROM employees WHERE company_id = ? ORDER BY id ASC", (cid,)).fetchall()
        att_rows = conn.execute(
            "SELECT * FROM attendance WHERE company_id = ? AND date LIKE ? ORDER BY date ASC",
            (cid, f"{target_month}-%")
        ).fetchall()
    else:
        employees = conn.execute("SELECT * FROM employees WHERE company_id = ? AND email = ?", (cid, current_user["email"])).fetchall()
        emp_code = employees[0]["emp_code"] if employees else ""
        att_rows = conn.execute(
            "SELECT * FROM attendance WHERE company_id = ? AND emp_code = ? AND date LIKE ? ORDER BY date ASC",
            (cid, emp_code, f"{target_month}-%")
        ).fetchall()

    daily_map: Dict[str, dict] = {}
    for d in range(1, total_days_in_month + 1):
        d_str = f"{target_month}-{d:02d}"
        daily_map[d_str] = {
            "date": d_str,
            "day": f"{d:02d}",
            "present": 0,
            "late": 0,
            "half_day": 0,
            "is_off": d_str in off_dates_set
        }

    for r in att_rows:
        d_str = r["date"]
        if d_str in daily_map:
            if r["status"] == "Late":
                daily_map[d_str]["late"] += 1
                daily_map[d_str]["present"] += 1
            elif r["status"] == "Half-Day":
                daily_map[d_str]["half_day"] += 1
                daily_map[d_str]["present"] += 1
            else:
                daily_map[d_str]["present"] += 1

    dept_stats: Dict[str, dict] = {}
    for emp in employees:
        dept = emp["department"] or "General"
        if dept not in dept_stats:
            dept_stats[dept] = {"department": dept, "headcount": 0, "present_days": 0, "late_days": 0, "ot_hours": 0.0}
        dept_stats[dept]["headcount"] += 1

    employee_matrix = []
    total_present_logs = 0
    total_late_logs = 0
    total_regular_hrs = 0.0
    total_ot_hrs = 0.0

    for emp in employees:
        emp_atts = [r for r in att_rows if r["emp_code"] == emp["emp_code"] and r["date"] not in off_dates_set]
        p_days = len(emp_atts)
        l_days = sum(1 for r in emp_atts if r["status"] == "Late")
        hd_days = sum(1 for r in emp_atts if r["status"] == "Half-Day")
        reg_h = round(sum(float(r["worked_hours"] or 0.0) for r in emp_atts), 2)
        ot_h = round(sum(float(r["overtime_hours"] or 0.0) for r in emp_atts), 2)
        absent_days = max(working_days_count - p_days, 0)
        attendance_pct = round((p_days / working_days_count) * 100, 1) if working_days_count > 0 else 0.0

        total_present_logs += p_days
        total_late_logs += l_days
        total_regular_hrs += reg_h
        total_ot_hrs += ot_h

        dept = emp["department"] or "General"
        if dept in dept_stats:
            dept_stats[dept]["present_days"] += p_days
            dept_stats[dept]["late_days"] += l_days
            dept_stats[dept]["ot_hours"] = round(dept_stats[dept]["ot_hours"] + ot_h, 2)

        employee_matrix.append({
            "emp_id": emp["id"],
            "emp_code": emp["emp_code"],
            "full_name": emp["full_name"],
            "department": dept,
            "designation": emp["designation"],
            "shift": emp["shift"],
            "working_days": working_days_count,
            "present_days": p_days,
            "absent_days": absent_days,
            "late_days": l_days,
            "half_days": hd_days,
            "regular_hours": reg_h,
            "overtime_hours": ot_h,
            "attendance_pct": attendance_pct
        })

    conn.close()

    total_possible_mandays = max(len(employees) * working_days_count, 1)
    overall_attendance_rate = round((total_present_logs / total_possible_mandays) * 100, 1)

    return {
        "month": target_month,
        "company": serialize_company(company) if company else None,
        "is_company_wide": is_manager_or_admin,
        "summary": {
            "total_staff": len(employees),
            "working_days": working_days_count,
            "company_offs": len(off_dates_set),
            "total_present_logs": total_present_logs,
            "total_late_logs": total_late_logs,
            "total_regular_hours": round(total_regular_hrs, 2),
            "total_overtime_hours": round(total_ot_hrs, 2),
            "overall_attendance_rate": overall_attendance_rate
        },
        "daily_chart": list(daily_map.values()),
        "department_chart": list(dept_stats.values()),
        "employee_matrix": employee_matrix,
        "personal_logs": [dict(r) for r in att_rows] if not is_manager_or_admin else []
    }