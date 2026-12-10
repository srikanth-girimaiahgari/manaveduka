CREATE TABLE IF NOT EXISTS customers(id serial PRIMARY KEY,phone text UNIQUE NOT NULL,name text NOT NULL,email text,location text,language text DEFAULT 'English');
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY,customer_id integer REFERENCES customers(id),created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS wishlist(customer_id integer REFERENCES customers(id),vendor text,PRIMARY KEY(customer_id,vendor));
CREATE TABLE IF NOT EXISTS bookings(id serial PRIMARY KEY,customer_id integer REFERENCES customers(id),vendor text NOT NULL,package text NOT NULL,event_date date NOT NULL,event_time time NOT NULL,address text NOT NULL,total integer NOT NULL,created_at timestamptz DEFAULT now(),UNIQUE(vendor,event_date));

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS customer_name text,
  ADD COLUMN IF NOT EXISTS contact_phone text,
  ADD COLUMN IF NOT EXISTS event_type text;
