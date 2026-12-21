CREATE TABLE IF NOT EXISTS host_reviews (
  id text PRIMARY KEY,
  organization_id text NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  reservation_id text NOT NULL UNIQUE,
  guest_name text NOT NULL,
  rating integer NOT NULL,
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT host_reviews_rating_check CHECK (
    rating >= 1 AND rating <= 5
  )
);

CREATE INDEX IF NOT EXISTS host_reviews_organization_id_idx
  ON host_reviews (organization_id);