CREATE TABLE IF NOT EXISTS customers(id serial PRIMARY KEY,phone text UNIQUE NOT NULL,name text NOT NULL,email text,location text,language text DEFAULT 'English');
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY,customer_id integer REFERENCES customers(id),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS wishlist(customer_id integer REFERENCES customers(id),vendor text,PRIMARY KEY(customer_id,vendor));
CREATE TABLE IF NOT EXISTS bookings(id serial PRIMARY KEY,customer_id integer REFERENCES customers(id),vendor text NOT NULL,package text NOT NULL,event_date date NOT NULL,event_time time NOT NULL,address text NOT NULL,total integer NOT NULL,created_at timestamptz DEFAULT now(),UNIQUE(vendor,event_date));

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS event_type text;

CREATE TABLE IF NOT EXISTS staff_accounts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  role text NOT NULL CHECK (role IN ('vendor', 'admin')),
  email text NOT NULL CHECK (email = lower(email)),
  password_hash text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (role, email)
);

CREATE TABLE IF NOT EXISTS staff_sessions (
  token text PRIMARY KEY,
  account_id integer NOT NULL REFERENCES staff_accounts(id),
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS staff_login_limits (
  scope text PRIMARY KEY,
  attempts integer NOT NULL,
  reset_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS vendor_applications (
  account_id integer PRIMARY KEY REFERENCES staff_accounts(id),
  listing_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  profile jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'submitted', 'under_review', 'needs_info', 'approved', 'rejected', 'suspended'
  )),
  version integer NOT NULL DEFAULT 1,
  review_note text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vendor_applications_status_account_idx
  ON vendor_applications (status, account_id);

CREATE TABLE IF NOT EXISTS vendor_review_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  account_id integer NOT NULL REFERENCES vendor_applications(account_id),
  actor_id integer NOT NULL REFERENCES staff_accounts(id),
  from_status text NOT NULL,
  to_status text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS vendor_review_events_account_idx
  ON vendor_review_events (account_id, id DESC);

ALTER TABLE vendor_applications ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE vendor_review_events ADD COLUMN IF NOT EXISTS action text NOT NULL DEFAULT 'status_changed';

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS vendor_name text;

CREATE TABLE IF NOT EXISTS vendor_blocked_dates (
  account_id integer NOT NULL REFERENCES vendor_applications(account_id),
  event_date date NOT NULL,
  PRIMARY KEY (account_id, event_date)
);

ALTER TABLE customers ADD COLUMN IF NOT EXISTS photo bytea;
ALTER TABLE staff_accounts ADD COLUMN IF NOT EXISTS photo bytea;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS collected_platform_fee integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS bookings_vendor_created_at_idx ON bookings (vendor, created_at);

CREATE TABLE IF NOT EXISTS vendor_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id integer NOT NULL REFERENCES staff_accounts(id),
  image bytea NOT NULL CHECK (octet_length(image) <= 524288),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vendor_media_account_idx ON vendor_media (account_id);
