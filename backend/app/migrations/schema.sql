CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(160) NOT NULL,
  email_verified_at DATETIME NULL,
  policy_version VARCHAR(80) NULL,
  policy_accepted_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS workspaces (
  id CHAR(36) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  organization_type VARCHAR(32) NULL,
  website VARCHAR(2048) NOT NULL DEFAULT '',
  country CHAR(2) NULL,
  timezone VARCHAR(80) NULL,
  currency CHAR(3) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS members (
  workspace_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  role ENUM('Admin', 'Editor', 'Viewer') NOT NULL,
  PRIMARY KEY (workspace_id, user_id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS platform_admins (
  user_id CHAR(36) PRIMARY KEY,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS platform_organization_audit (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX (workspace_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS organization_policies (
  workspace_id CHAR(36) PRIMARY KEY,
  seo_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_shared_credentials BOOLEAN NOT NULL DEFAULT TRUE,
  monthly_engine_limit INT UNSIGNED NULL,
  platform_seo_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  platform_ai_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  platform_engine_limit INT UNSIGNED NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS organization_credentials (
  workspace_id CHAR(36) NOT NULL,
  provider ENUM('Anthropic', 'OpenAI', 'PageSpeed', 'Search Console') NOT NULL,
  secret VARBINARY(4096) NOT NULL,
  PRIMARY KEY (workspace_id, provider),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS organization_usage (
  workspace_id CHAR(36) NOT NULL,
  month_key CHAR(7) NOT NULL,
  requests INT UNSIGNED NOT NULL,
  PRIMARY KEY (workspace_id, month_key),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash BINARY(32) PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX (expires_at),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS workspace_engines (
  workspace_id CHAR(36) PRIMARY KEY,
  ai_provider ENUM('Anthropic', 'OpenAI') NULL,
  ai_model VARCHAR(120) NOT NULL DEFAULT '',
  seo_strategy ENUM('mobile', 'desktop') NULL,
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS sign_in_attempts (
  scope BINARY(32) PRIMARY KEY,
  attempts INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  INDEX (expires_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_tokens (
  user_id CHAR(36) NOT NULL,
  purpose ENUM('verify', 'reset') NOT NULL,
  token_hash BINARY(32) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (user_id, purpose),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS organization_invitations (
  workspace_id CHAR(36) NOT NULL,
  email VARCHAR(254) NOT NULL,
  role ENUM('Editor', 'Viewer') NOT NULL,
  token_hash BINARY(32) NOT NULL UNIQUE,
  expires_at DATETIME NOT NULL,
  PRIMARY KEY (workspace_id, email),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS clients (
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  website VARCHAR(2048) NOT NULL DEFAULT '',
  status ENUM('Active', 'Inactive', 'Onboarding', 'Archived') NOT NULL,
  industry VARCHAR(120) NOT NULL DEFAULT '',
  account_manager_id CHAR(36) NULL,
  services JSON NULL,
  knowledge JSON NULL,
  country CHAR(2) NULL,
  currency CHAR(3) NULL,
  timezone VARCHAR(80) NULL,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS client_contacts (
  workspace_id CHAR(36) NOT NULL,
  client_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(254) NOT NULL DEFAULT '',
  phone VARCHAR(50) NOT NULL DEFAULT '',
  title VARCHAR(120) NOT NULL DEFAULT '',
  PRIMARY KEY (workspace_id, client_id, id),
  FOREIGN KEY (workspace_id, client_id) REFERENCES clients(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS client_links (
  workspace_id CHAR(36) NOT NULL,
  client_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  kind ENUM('asset', 'integration') NOT NULL,
  name VARCHAR(120) NOT NULL,
  url VARCHAR(2048) NOT NULL,
  PRIMARY KEY (workspace_id, client_id, id),
  FOREIGN KEY (workspace_id, client_id) REFERENCES clients(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS client_activity (
  workspace_id CHAR(36) NOT NULL,
  client_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  actor_id CHAR(36) NOT NULL,
  description VARCHAR(255) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (workspace_id, client_id, id),
  INDEX (workspace_id, client_id, created_at),
  FOREIGN KEY (workspace_id, client_id) REFERENCES clients(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS projects (
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  client_id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  url VARCHAR(2048) NOT NULL DEFAULT '',
  status ENUM('Active', 'On hold', 'Completed') NOT NULL,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, client_id) REFERENCES clients(workspace_id, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS service_packages (
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  name VARCHAR(120) NOT NULL,
  modules JSON NOT NULL,
  fee_minor INT UNSIGNED NOT NULL DEFAULT 0,
  currency CHAR(3) NOT NULL,
  cycle ENUM('Monthly', 'Quarterly', 'Yearly', 'One-time') NOT NULL,
  PRIMARY KEY (workspace_id, id),
  UNIQUE KEY (workspace_id, name),
  FOREIGN KEY (workspace_id) REFERENCES workspaces(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS user_workspace_preferences (
  user_id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  client_id CHAR(36) NULL,
  project_id CHAR(36) NULL,
  FOREIGN KEY (workspace_id, user_id) REFERENCES members(workspace_id, user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS seo_audit_runs (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  project_id CHAR(36) NOT NULL,
  project_name VARCHAR(120) NOT NULL,
  url VARCHAR(2048) NOT NULL,
  strategy ENUM('mobile', 'desktop') NOT NULL,
  status ENUM('Completed', 'Failed', 'Queued', 'Running') NOT NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  available_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  lease_until DATETIME(3) NULL,
  claude_model VARCHAR(120) NULL,
  source_audit_id CHAR(36) NULL,
  verification_source_id CHAR(36) NULL,
  verification_task_id CHAR(36) NULL,
  verification_check VARCHAR(100) NULL,
  verification_result VARCHAR(24) NULL,
  scheduled_for DATETIME(3) NULL,
  recommendations JSON NULL,
  report MEDIUMTEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  score TINYINT UNSIGNED NULL,
  findings JSON NOT NULL,
  error VARCHAR(512) NULL,
  finished_at DATETIME(3) NULL,
  INDEX (workspace_id, finished_at, id),
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS tasks (
  workspace_id CHAR(36) NOT NULL,
  id CHAR(36) NOT NULL,
  project_id CHAR(36) NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  assignee_id CHAR(36) NULL,
  due DATE NULL,
  priority ENUM('Low', 'Medium', 'High') NOT NULL,
  status ENUM('To do', 'In progress', 'In review', 'Done') NOT NULL,
  category VARCHAR(20) NOT NULL DEFAULT 'Task',
  content_type VARCHAR(20) NULL,
  PRIMARY KEY (workspace_id, id),
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id),
  FOREIGN KEY (workspace_id, assignee_id) REFERENCES members(workspace_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS seo_audit_schedules (
  workspace_id CHAR(36) NOT NULL,
  project_id CHAR(36) NOT NULL,
  strategy ENUM('desktop','mobile') NOT NULL,
  weekday TINYINT UNSIGNED NOT NULL,
  run_time TIME NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  next_run_at DATETIME(3) NOT NULL,
  PRIMARY KEY (workspace_id, project_id),
  INDEX seo_schedule_due (enabled, next_run_at),
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS content_brief_jobs (
  id CHAR(36) PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  project_id CHAR(36) NOT NULL,
  user_id CHAR(36) NOT NULL,
  topic VARCHAR(100) NOT NULL,
  status ENUM('Queued', 'Running', 'Completed', 'Failed') NOT NULL DEFAULT 'Queued',
  error VARCHAR(300) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  lease_until DATETIME(3) NULL,
  INDEX content_brief_queue (status, created_at),
  FOREIGN KEY (workspace_id, project_id) REFERENCES projects(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS content_articles (
  workspace_id CHAR(36) NOT NULL,
  task_id CHAR(36) NOT NULL,
  author_id CHAR(36) NOT NULL,
  reviewer_id CHAR(36) NULL,
  status ENUM('Queued','Generating','Failed','Draft','In review','Changes requested','Approved') NOT NULL,
  body MEDIUMTEXT NOT NULL,
  review_note VARCHAR(2000) NOT NULL DEFAULT '',
  submitted_at DATETIME(3) NULL,
  planned_publish_date DATE NULL,
  wordpress_post_id BIGINT UNSIGNED NULL,
  wordpress_site VARCHAR(512) NULL,
  meta_title VARCHAR(60) NOT NULL DEFAULT '',
  meta_description VARCHAR(160) NOT NULL DEFAULT '',
  url_slug VARCHAR(120) NOT NULL DEFAULT '',
  error VARCHAR(300) NOT NULL DEFAULT '',
  version INT UNSIGNED NOT NULL DEFAULT 0,
  lease_until DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (workspace_id, task_id),
  INDEX content_article_queue (status, created_at),
  FOREIGN KEY (workspace_id, task_id) REFERENCES tasks(workspace_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;

CREATE TABLE IF NOT EXISTS article_review_notifications (
  id CHAR(36) NOT NULL PRIMARY KEY,
  workspace_id CHAR(36) NOT NULL,
  task_id CHAR(36) NOT NULL,
  recipient_id CHAR(36) NOT NULL,
  event ENUM('review_requested','review_resubmitted','changes_requested','approved') NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at DATETIME(3) NULL,
  INDEX article_review_inbox (workspace_id, recipient_id, read_at, created_at),
  FOREIGN KEY (workspace_id, task_id) REFERENCES content_articles(workspace_id, task_id) ON DELETE CASCADE,
  FOREIGN KEY (workspace_id, recipient_id) REFERENCES members(workspace_id, user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_as_ci;
