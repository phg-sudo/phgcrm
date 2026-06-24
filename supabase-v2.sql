-- Run this in Supabase SQL Editor

-- Tags/Groups table
CREATE TABLE IF NOT EXISTS contact_tags (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL UNIQUE,
  color text DEFAULT 'gold',
  created_at timestamptz DEFAULT now()
);

-- Contact <-> Tag junction
CREATE TABLE IF NOT EXISTS contact_tag_map (
  contact_id uuid REFERENCES contacts(id) ON DELETE CASCADE,
  tag_id uuid REFERENCES contact_tags(id) ON DELETE CASCADE,
  PRIMARY KEY (contact_id, tag_id)
);

-- Follow-up tasks
CREATE TABLE IF NOT EXISTS contact_tasks (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id uuid REFERENCES contacts(id) ON DELETE CASCADE,
  title text NOT NULL,
  due_date date,
  completed boolean DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Interaction timeline
CREATE TABLE IF NOT EXISTS contact_interactions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id uuid REFERENCES contacts(id) ON DELETE CASCADE,
  type text NOT NULL, -- 'note', 'email', 'call', 'meeting', 'text', 'linkedin', 'task_completed'
  summary text,
  occurred_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

-- Add new columns to contacts table
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS business_size text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS accreditation_status text;
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS tags text[]; -- cached tag names for quick display

-- Default tags
INSERT INTO contact_tags (name, color) VALUES
  ('Investor', 'gold'),
  ('Podcast Guest', 'purple'),
  ('Warm Lead', 'green'),
  ('Client', 'green'),
  ('Referral Partner', 'blue'),
  ('GoBundance', 'gold'),
  ('Mastermind', 'amber'),
  ('Cold Lead', 'red'),
  ('VIP', 'gold'),
  ('Follow Up', 'amber')
ON CONFLICT (name) DO NOTHING;
