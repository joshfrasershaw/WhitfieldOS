CREATE TABLE IF NOT EXISTS customer_heating (
  customer_uuid TEXT PRIMARY KEY NOT NULL,
  details_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version TEXT NOT NULL
);
