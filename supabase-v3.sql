-- Run this in Supabase SQL Editor

-- Weekly focus list — pinned/suggested contacts for the week
CREATE TABLE IF NOT EXISTS focus_list (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  contact_id uuid REFERENCES contacts(id) ON DELETE CASCADE,
  week_start date NOT NULL, -- Monday of the week this entry belongs to
  pinned_by_user boolean DEFAULT false, -- true = manually added, false = AI suggested
  completed boolean DEFAULT false,
  completed_at timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(contact_id, week_start)
);

-- Daily activity tracking — new contacts added + outreach actions
CREATE TABLE IF NOT EXISTS daily_activity (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  activity_date date NOT NULL DEFAULT CURRENT_DATE,
  contacts_added int DEFAULT 0,
  outreach_actions int DEFAULT 0,
  updated_at timestamptz DEFAULT now(),
  UNIQUE(activity_date)
);

-- Add phone/social fields to contacts (phone already exists, add socials)
ALTER TABLE contacts ADD COLUMN IF NOT EXISTS facebook text;
-- linkedin already exists as a column
