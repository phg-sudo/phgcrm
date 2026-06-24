-- Run this in Supabase SQL Editor

-- Users table (for CRM login)
CREATE TABLE IF NOT EXISTS crm_users (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  email text UNIQUE NOT NULL,
  name text NOT NULL,
  password_hash text NOT NULL,
  role text DEFAULT 'user', -- 'admin' or 'user'
  created_at timestamptz DEFAULT now(),
  last_login timestamptz
);

-- Sessions table
CREATE TABLE IF NOT EXISTS crm_sessions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES crm_users(id) ON DELETE CASCADE,
  token text UNIQUE NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz DEFAULT now()
);

-- App settings (stores API keys, integration tokens per user)
CREATE TABLE IF NOT EXISTS crm_settings (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES crm_users(id) ON DELETE CASCADE,
  key text NOT NULL,
  value text NOT NULL,
  updated_at timestamptz DEFAULT now(),
  UNIQUE(user_id, key)
);

-- Insert default admin user (password: phgadmin2026 — CHANGE THIS AFTER FIRST LOGIN)
-- Password hash for "phgadmin2026"
INSERT INTO crm_users (email, name, password_hash, role)
VALUES (
  'paul@investorsguidetojoy.com',
  'Paul H. Graham',
  '$2b$10$rQnX8zRJCIlp8VqFnVv4/.5.X9WjFdPk3hkOJHJvfBBqSzqF5tGZK',
  'admin'
) ON CONFLICT (email) DO NOTHING;
