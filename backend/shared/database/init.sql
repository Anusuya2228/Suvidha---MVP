-- SUVIDHA Lite - PostgreSQL 15 Database Schema
-- Idempotent: safe to run multiple times

-- Enable pgcrypto for gen_random_uuid() if not already available
-- (gen_random_uuid() is built-in in PostgreSQL 13+, no extension needed)

-- ─────────────────────────────────────────────
-- Users table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    mobile      VARCHAR(10) NOT NULL UNIQUE,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- Bills table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS bills (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    consumer_number VARCHAR(50) NOT NULL,
    utility_type    VARCHAR(20) NOT NULL CHECK (utility_type IN ('electricity', 'water', 'gas')),
    provider_name   VARCHAR(100),
    bill_month      VARCHAR(7),          -- e.g. "2024-01"
    due_date        DATE,
    amount          DECIMAL(10,2) NOT NULL,
    status          VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'paid')),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (consumer_number, utility_type, bill_month)
);

-- ─────────────────────────────────────────────
-- Payments table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    bill_id         UUID NOT NULL REFERENCES bills(id),
    consumer_number VARCHAR(50) NOT NULL,
    utility_type    VARCHAR(20) NOT NULL,
    amount          DECIMAL(10,2) NOT NULL,
    payment_method  VARCHAR(50) DEFAULT 'online',
    transaction_id  VARCHAR(100) UNIQUE NOT NULL,
    paid_at         TIMESTAMPTZ DEFAULT NOW(),
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    updated_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- Grievances table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS grievances (
    id               SERIAL PRIMARY KEY,
    user_id          UUID NOT NULL REFERENCES users(id),
    reference_number VARCHAR(50) UNIQUE NOT NULL,
    type             VARCHAR(100) NOT NULL,
    description      TEXT NOT NULL,
    location         TEXT,
    photo_url        TEXT,
    status           VARCHAR(20) DEFAULT 'submitted' CHECK (status IN ('submitted', 'in-progress', 'resolved')),
    resolved_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ DEFAULT NOW(),
    updated_at       TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- Grievance comments table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS grievance_comments (
    id           SERIAL PRIMARY KEY,
    grievance_id INTEGER NOT NULL REFERENCES grievances(id),
    comment      TEXT NOT NULL,
    author       VARCHAR(100) DEFAULT 'staff',
    created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- ─────────────────────────────────────────────
-- updated_at trigger function
-- ─────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Attach triggers (drop first to stay idempotent)
DROP TRIGGER IF EXISTS trg_users_updated_at     ON users;
DROP TRIGGER IF EXISTS trg_bills_updated_at     ON bills;
DROP TRIGGER IF EXISTS trg_payments_updated_at  ON payments;
DROP TRIGGER IF EXISTS trg_grievances_updated_at ON grievances;

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_bills_updated_at
    BEFORE UPDATE ON bills
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_payments_updated_at
    BEFORE UPDATE ON payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trg_grievances_updated_at
    BEFORE UPDATE ON grievances
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ═════════════════════════════════════════════
-- SUVIDHA Full Platform — Schema Extensions
-- ═════════════════════════════════════════════

-- ─────────────────────────────────────────────
-- 1. pgvector extension (optional - requires pgvector image)
-- ─────────────────────────────────────────────
DO $$ BEGIN
  CREATE EXTENSION IF NOT EXISTS vector;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pgvector extension not available, skipping. AI embeddings will use fallback.';
END $$;

-- ─────────────────────────────────────────────
-- 2. Extend users table
-- ─────────────────────────────────────────────
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'citizen'
    CHECK (role IN ('citizen', 'staff', 'department-admin', 'super-admin'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(20) DEFAULT 'not_started'
    CHECK (kyc_status IN ('not_started', 'pending_review', 'approved', 'rejected'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_logout_at TIMESTAMPTZ;

-- ─────────────────────────────────────────────
-- 3. Refresh tokens table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    revoked_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);

-- ─────────────────────────────────────────────
-- 4. Service requests table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS service_requests (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES users(id),
    reference_number VARCHAR(50) UNIQUE NOT NULL,
    service_code     VARCHAR(30) NOT NULL,
    service_category VARCHAR(50) NOT NULL,
    payload          JSONB NOT NULL,
    status           VARCHAR(20) DEFAULT 'submitted'
                     CHECK (status IN ('submitted', 'in-progress', 'completed', 'failed')),
    sla_deadline     TIMESTAMPTZ NOT NULL,
    transaction_fee  DECIMAL(10,2) DEFAULT 0,
    receipt          JSONB,
    created_at       TIMESTAMPTZ DEFAULT NOW(),
    updated_at       TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_service_requests_user_id      ON service_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_service_requests_service_code ON service_requests(service_code);
CREATE INDEX IF NOT EXISTS idx_service_requests_sla_deadline ON service_requests(sla_deadline);

DROP TRIGGER IF EXISTS trg_service_requests_updated_at ON service_requests;
CREATE TRIGGER trg_service_requests_updated_at
    BEFORE UPDATE ON service_requests
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- 5. Extend grievances table
-- ─────────────────────────────────────────────
ALTER TABLE grievances ADD COLUMN IF NOT EXISTS department   VARCHAR(100);
ALTER TABLE grievances ADD COLUMN IF NOT EXISTS assigned_to  UUID REFERENCES users(id);
ALTER TABLE grievances ADD COLUMN IF NOT EXISTS ai_confidence DECIMAL(4,3);
ALTER TABLE grievances ADD COLUMN IF NOT EXISTS sla_deadline  TIMESTAMPTZ;

-- ─────────────────────────────────────────────
-- 6. KYC records table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS kyc_records (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kyc_reference_id   VARCHAR(50) UNIQUE NOT NULL,
    document_type      VARCHAR(10) NOT NULL CHECK (document_type IN ('aadhaar', 'pan')),
    document_image_url TEXT NOT NULL,
    liveness_result    VARCHAR(10) NOT NULL CHECK (liveness_result IN ('passed', 'failed')),
    status             VARCHAR(20) DEFAULT 'pending_review'
                       CHECK (status IN ('pending_review', 'approved', 'rejected')),
    reviewer_id        UUID REFERENCES users(id),
    reviewed_at        TIMESTAMPTZ,
    submitted_at       TIMESTAMPTZ DEFAULT NOW(),
    created_at         TIMESTAMPTZ DEFAULT NOW(),
    updated_at         TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_kyc_records_user_id ON kyc_records(user_id);

DROP TRIGGER IF EXISTS trg_kyc_records_updated_at ON kyc_records;
CREATE TRIGGER trg_kyc_records_updated_at
    BEFORE UPDATE ON kyc_records
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ─────────────────────────────────────────────
-- 7. Push subscriptions table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint    TEXT NOT NULL UNIQUE,
    p256dh_key  TEXT NOT NULL,
    auth_key    TEXT NOT NULL,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id ON push_subscriptions(user_id);

-- ─────────────────────────────────────────────
-- 8. Analytics events table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analytics_events (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID REFERENCES users(id),
    event_type   VARCHAR(50) NOT NULL,
    service_code VARCHAR(30),
    metadata     JSONB,
    created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id    ON analytics_events(user_id);
CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events(created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_events_event_type ON analytics_events(event_type);

-- ─────────────────────────────────────────────
-- 9. Audit logs table (append-only)
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS audit_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id    UUID NOT NULL REFERENCES users(id),
    actor_role  VARCHAR(20) NOT NULL,
    action_type VARCHAR(50) NOT NULL,
    target_type VARCHAR(30) NOT NULL,
    target_id   VARCHAR(50) NOT NULL,
    old_value   JSONB,
    new_value   JSONB,
    created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id   ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);

CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $
BEGIN
    RAISE EXCEPTION 'audit_logs is append-only: % operations are not permitted', TG_OP;
END;
$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_no_update ON audit_logs;
DROP TRIGGER IF EXISTS trg_audit_logs_no_delete ON audit_logs;
CREATE TRIGGER trg_audit_logs_no_update
    BEFORE UPDATE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
CREATE TRIGGER trg_audit_logs_no_delete
    BEFORE DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- ─────────────────────────────────────────────
-- 10. FAQ embeddings table (pgvector - optional)
-- ─────────────────────────────────────────────
DO $$ BEGIN
  CREATE TABLE IF NOT EXISTS faq_embeddings (
      id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      faq_id     VARCHAR(50) NOT NULL,
      question   TEXT NOT NULL,
      answer     TEXT NOT NULL,
      category   VARCHAR(50),
      embedding  vector(1536),
      created_at TIMESTAMPTZ DEFAULT NOW()
  );
  CREATE INDEX IF NOT EXISTS idx_faq_embeddings_vector
      ON faq_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
EXCEPTION WHEN OTHERS THEN
  -- Create table without vector column if pgvector not available
  CREATE TABLE IF NOT EXISTS faq_embeddings (
      id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      faq_id     VARCHAR(50) NOT NULL,
      question   TEXT NOT NULL,
      answer     TEXT NOT NULL,
      category   VARCHAR(50),
      created_at TIMESTAMPTZ DEFAULT NOW()
  );
END $$;

-- ─────────────────────────────────────────────
-- 11. Utility consumption table
-- ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS utility_consumption (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES users(id),
    consumer_number VARCHAR(50) NOT NULL,
    utility_type    VARCHAR(20) NOT NULL,
    bill_month      VARCHAR(7) NOT NULL,
    consumption     DECIMAL(10,2) NOT NULL,
    amount          DECIMAL(10,2) NOT NULL,
    created_at      TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(consumer_number, utility_type, bill_month)
);
CREATE INDEX IF NOT EXISTS idx_utility_consumption_user
    ON utility_consumption(user_id, utility_type);
