-- Invitation-only access and GPS attendance requests.
-- Additive only: workspace JSON, attendance history and attachments stay where they are.
CREATE TABLE IF NOT EXISTS invitations (
  id CHAR(36) NOT NULL PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  person_id VARCHAR(64) NOT NULL,
  email VARCHAR(255) NOT NULL,
  role VARCHAR(32) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  invited_by VARCHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  accepted_at DATETIME(3) NULL,
  accepted_user_id VARCHAR(36) NULL,
  revoked_at DATETIME(3) NULL,
  UNIQUE KEY invitations_token_uq (token_hash),
  KEY invitations_person_idx (project_name, person_id),
  CONSTRAINT invitations_project_fk FOREIGN KEY (project_name) REFERENCES projects(name) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- One row per attendance tap (keyed by the client request id), so a repeated tap
-- or a network retry returns the original outcome instead of punching twice.
-- Precise coordinates live only here and in manager-only exception records.
CREATE TABLE IF NOT EXISTS attendance_requests (
  request_id CHAR(36) NOT NULL PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  person_id VARCHAR(64) NOT NULL,
  action VARCHAR(16) NOT NULL,
  outcome VARCHAR(24) NOT NULL,
  record_id VARCHAR(32) NULL,
  latitude DECIMAL(9,6) NULL,
  longitude DECIMAL(9,6) NULL,
  accuracy_m DECIMAL(8,1) NULL,
  distance_m DECIMAL(10,1) NULL,
  fix_age_s INT NULL,
  server_time DATETIME(3) NOT NULL,
  response JSON NOT NULL,
  KEY attendance_requests_person_idx (project_name, person_id, server_time),
  CONSTRAINT attendance_requests_project_fk FOREIGN KEY (project_name) REFERENCES projects(name) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
