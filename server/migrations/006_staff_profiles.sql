CREATE TABLE IF NOT EXISTS staff_profiles (
  user_id text PRIMARY KEY,
  payload jsonb NOT NULL
);