CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  employee_code TEXT NOT NULL UNIQUE,
  username TEXT,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role_code TEXT NOT NULL CHECK (role_code IN ('sys_custodian', 'web_admin', 'fld_office', 'fld_coord', 'fld_member')),
  is_first_login INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  deleted_at TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS team_members (
  member_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  coordinator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_team_coord ON team_members(coordinator_id);

CREATE TABLE IF NOT EXISTS attendance_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  attendance_date TEXT NOT NULL,
  check_in_at TEXT,
  check_in_lat REAL,
  check_in_lng REAL,
  check_in_address TEXT,
  check_in_tg_file_id TEXT,
  check_out_at TEXT,
  check_out_lat REAL,
  check_out_lng REAL,
  check_out_address TEXT,
  check_out_tg_file_id TEXT,
  UNIQUE(user_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_logs(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance_logs(user_id, attendance_date);

CREATE TABLE IF NOT EXISTS deleted_attendance_logs (
  id TEXT PRIMARY KEY,
  original_log_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id),
  attendance_date TEXT NOT NULL,
  check_in_at TEXT,
  check_in_lat REAL,
  check_in_lng REAL,
  check_in_address TEXT,
  check_in_tg_file_id TEXT,
  check_out_at TEXT,
  check_out_lat REAL,
  check_out_lng REAL,
  check_out_address TEXT,
  check_out_tg_file_id TEXT,
  deleted_by TEXT NOT NULL,
  deleted_reason TEXT,
  deleted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_deleted_attendance_date ON deleted_attendance_logs(deleted_at);
CREATE INDEX IF NOT EXISTS idx_deleted_attendance_user ON deleted_attendance_logs(user_id, attendance_date);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS name_change_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  old_name TEXT NOT NULL,
  requested_name TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
  admin_note TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_name_req_user ON name_change_requests(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_name_req_status ON name_change_requests(status, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'INFO' CHECK (category IN ('INFO', 'REMINDER', 'IMPORTANT', 'NAME_CHANGE')),
  target_type TEXT NOT NULL CHECK (target_type IN ('ALL', 'SELECTED')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);

CREATE TABLE IF NOT EXISTS notification_targets (
  notification_id TEXT NOT NULL REFERENCES notifications(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (notification_id, user_id)
);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL REFERENCES notifications(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  read_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  ,PRIMARY KEY (notification_id, user_id)
);

CREATE TABLE IF NOT EXISTS attendance_sync (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL,
  day TEXT NOT NULL,
  captured TEXT NOT NULL,
  received TEXT NOT NULL,
  lat REAL NOT NULL, lng REAL NOT NULL, address TEXT NOT NULL,
  photo TEXT, state TEXT NOT NULL, reason TEXT,
  lease TEXT, expires INTEGER, reviewer TEXT, reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_sync_user ON attendance_sync(user_id,received);
CREATE INDEX IF NOT EXISTS idx_sync_state ON attendance_sync(state,received);

CREATE TABLE IF NOT EXISTS shifts (
  user_id TEXT NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  name TEXT NOT NULL, start TEXT NOT NULL, finish TEXT NOT NULL,
  site TEXT NOT NULL, grace INTEGER NOT NULL, author TEXT NOT NULL,
  PRIMARY KEY(user_id,day)
);
CREATE INDEX IF NOT EXISTS idx_shifts_day ON shifts(day);
CREATE TABLE IF NOT EXISTS staff_requests (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('Izin','Cuti','Koreksi')),
  first_day TEXT NOT NULL, last_day TEXT NOT NULL, reason TEXT NOT NULL,
  proposed_in TEXT, proposed_out TEXT, original_id TEXT, original_in TEXT, original_out TEXT,
  status TEXT NOT NULL DEFAULT 'Menunggu' CHECK(status IN ('Menunggu','Disetujui','Ditolak')),
  note TEXT, reviewer TEXT, reviewed_at TEXT, created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_requests_owner ON staff_requests(user_id,first_day,last_day);
CREATE INDEX IF NOT EXISTS idx_requests_status ON staff_requests(status,created_at);

CREATE TABLE IF NOT EXISTS organization_units (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('branch','division','team','position')),
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES organization_units(id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX IF NOT EXISTS organization_unit_name
  ON organization_units(kind, coalesce(parent_id,''), lower(name));
CREATE TABLE IF NOT EXISTS employee_organization (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  unit_id TEXT REFERENCES organization_units(id) ON DELETE RESTRICT,
  position_id TEXT REFERENCES organization_units(id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS mobile_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  permissions TEXT NOT NULL,
  team_scope TEXT NOT NULL DEFAULT 'team',
  archived INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS employee_mobile_roles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  primary_role_id TEXT NOT NULL REFERENCES mobile_roles(id) ON DELETE RESTRICT,
  additional_role_ids TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS mobile_permission_overrides (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  allowed INTEGER NOT NULL CHECK (allowed IN (0,1)),
  expires_at TEXT,
  reason TEXT NOT NULL DEFAULT '',
  PRIMARY KEY(user_id, permission)
);

CREATE TABLE IF NOT EXISTS mobile_attendance_policy (
  target_type TEXT NOT NULL CHECK(target_type IN ('role','account')),
  target_id TEXT NOT NULL,
  radius INTEGER CHECK(radius BETWEEN 25 AND 50000),
  offline_hours INTEGER CHECK(offline_hours BETWEEN 1 AND 168),
  PRIMARY KEY(target_type,target_id)
);

CREATE TABLE IF NOT EXISTS mobile_access_audit (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);

ALTER TABLE organization_units ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '';
ALTER TABLE organization_units ADD COLUMN IF NOT EXISTS code TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS team_coordinators (
  team_id TEXT PRIMARY KEY REFERENCES organization_units(id) ON DELETE CASCADE,
  coordinator_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS team_lead_idx ON team_coordinators(coordinator_id);
CREATE INDEX IF NOT EXISTS placement_unit_idx ON employee_organization(unit_id);
CREATE TABLE IF NOT EXISTS organization_history (
  id TEXT PRIMARY KEY, actor_id TEXT NOT NULL, action TEXT NOT NULL,
  entity_id TEXT NOT NULL, prior JSONB, updated JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS absen_schema_versions (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
