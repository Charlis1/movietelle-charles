CREATE TABLE IF NOT EXISTS sign_in_rate_limits (
  email_hash text PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  in_flight_token text,
  in_flight_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sign_in_rate_limits_updated_at_idx
  ON sign_in_rate_limits (updated_at);
