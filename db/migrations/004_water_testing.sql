-- TATA Pilot Plant Water Testing module tables (additive, preserves legacy records)

CREATE TABLE IF NOT EXISTS testing_plans (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  version INT UNSIGNED NOT NULL,
  status VARCHAR(24) NOT NULL,
  pilot_start DATE NOT NULL,
  core_mapping_confirmed TINYINT(1) NOT NULL DEFAULT 0,
  core_mapping_label VARCHAR(64) NOT NULL DEFAULT 'Core Parameters',
  optional_tests_json JSON NOT NULL,
  units_json JSON NOT NULL,
  created_by VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  confirmed_by VARCHAR(64) COLLATE utf8mb4_bin NULL,
  confirmed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_testing_plan_version (project_name, version),
  CONSTRAINT fk_testing_plans_project FOREIGN KEY (project_name) REFERENCES projects(name) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testing_schedule_items (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  plan_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  plan_version INT UNSIGNED NOT NULL,
  panel_key VARCHAR(48) NOT NULL,
  project_month TINYINT UNSIGNED NOT NULL,
  slot_index INT UNSIGNED NOT NULL,
  scheduled_date DATE NOT NULL,
  due_start DATE NOT NULL,
  due_end DATE NOT NULL,
  is_optional TINYINT(1) NOT NULL DEFAULT 0,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  confirmed_by VARCHAR(64) COLLATE utf8mb4_bin NULL,
  confirmed_at DATETIME(3) NULL,
  KEY idx_schedule_lookup (project_name, plan_version, panel_key, project_month),
  CONSTRAINT fk_schedule_plan FOREIGN KEY (plan_id) REFERENCES testing_plans(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testing_samples (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  plan_version INT UNSIGNED NOT NULL,
  sample_code VARCHAR(120) COLLATE utf8mb4_bin NOT NULL,
  collected_date DATE NOT NULL,
  collected_time VARCHAR(16) NOT NULL,
  sampling_point VARCHAR(160) NOT NULL,
  water_stream VARCHAR(64) NOT NULL,
  collector_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  is_unscheduled TINYINT(1) NOT NULL DEFAULT 0,
  notes TEXT NULL,
  client_request_id VARCHAR(64) COLLATE utf8mb4_bin NULL,
  created_by VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  created_at DATETIME(3) NOT NULL,
  UNIQUE KEY uq_sample_code (project_name, sample_code),
  UNIQUE KEY uq_sample_request (project_name, client_request_id),
  CONSTRAINT fk_testing_samples_project FOREIGN KEY (project_name) REFERENCES projects(name) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testing_panel_results (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  sample_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  schedule_item_id VARCHAR(64) COLLATE utf8mb4_bin NULL,
  plan_version INT UNSIGNED NOT NULL,
  panel_key VARCHAR(48) NOT NULL,
  status VARCHAR(24) NOT NULL,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  is_lab_panel TINYINT(1) NOT NULL DEFAULT 0,
  lab_name VARCHAR(160) NULL,
  report_ref VARCHAR(160) NULL,
  dispatched_at DATETIME(3) NULL,
  received_at DATETIME(3) NULL,
  transport_conditions TEXT NULL,
  transport_deviations TEXT NULL,
  linked_sample_ids_json JSON NULL,
  summary_note TEXT NULL,
  submitted_by VARCHAR(64) COLLATE utf8mb4_bin NULL,
  submitted_at DATETIME(3) NULL,
  reviewed_by VARCHAR(64) COLLATE utf8mb4_bin NULL,
  reviewed_at DATETIME(3) NULL,
  review_notes TEXT NULL,
  client_request_id VARCHAR(64) COLLATE utf8mb4_bin NULL,
  created_by VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  KEY idx_panel_sample (sample_id),
  KEY idx_panel_schedule (schedule_item_id),
  UNIQUE KEY uq_panel_request (project_name, client_request_id),
  CONSTRAINT fk_panel_sample FOREIGN KEY (sample_id) REFERENCES testing_samples(id) ON DELETE CASCADE,
  CONSTRAINT fk_panel_schedule FOREIGN KEY (schedule_item_id) REFERENCES testing_schedule_items(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testing_parameter_readings (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  panel_result_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  parameter_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  parameter_label VARCHAR(120) NOT NULL,
  value_state VARCHAR(24) NOT NULL,
  value_type VARCHAR(24) NOT NULL,
  reported_value VARCHAR(255) NULL,
  numeric_value DOUBLE NULL,
  unit VARCHAR(48) NULL,
  qualifier VARCHAR(32) NULL,
  method VARCHAR(160) NULL,
  detection_limit VARCHAR(80) NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  UNIQUE KEY uq_reading_param_rev (panel_result_id, revision, parameter_id),
  CONSTRAINT fk_reading_panel FOREIGN KEY (panel_result_id) REFERENCES testing_panel_results(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testing_evidence (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  panel_result_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  storage_key VARCHAR(96) COLLATE utf8mb4_bin NOT NULL,
  filename VARCHAR(160) NOT NULL,
  mime_type VARCHAR(80) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  uploaded_by VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  uploaded_at DATETIME(3) NOT NULL,
  KEY idx_evidence_panel (panel_result_id, revision),
  CONSTRAINT fk_evidence_panel FOREIGN KEY (panel_result_id) REFERENCES testing_panel_results(id) ON DELETE CASCADE,
  CONSTRAINT fk_evidence_attachment FOREIGN KEY (storage_key) REFERENCES attachments(storage_key) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS testing_review_history (
  id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  project_name VARCHAR(32) COLLATE utf8mb4_bin NOT NULL,
  panel_result_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  revision INT UNSIGNED NOT NULL,
  action VARCHAR(32) NOT NULL,
  actor_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  actor_at DATETIME(3) NOT NULL,
  notes TEXT NULL,
  snapshot_json JSON NOT NULL,
  KEY idx_history_panel (panel_result_id, revision),
  CONSTRAINT fk_history_panel FOREIGN KEY (panel_result_id) REFERENCES testing_panel_results(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
