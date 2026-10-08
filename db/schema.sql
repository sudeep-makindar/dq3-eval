-- DQ 3.0 Round 2 · Postgres (Neon) schema. Safe to run again: only creates what is missing.

CREATE TABLE IF NOT EXISTS teams (
  id     text PRIMARY KEY,              -- DQ3-001
  name   text NOT NULL,
  track  text NOT NULL,                 -- DQCL / DQBH / DQPS / DQNM / DQWL
  venue  text NOT NULL,                 -- seat room from Round 1, e.g. "AB3 201"
  size   int  NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS members (
  id      serial PRIMARY KEY,
  team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name    text NOT NULL,
  role    text NOT NULL DEFAULT '',
  reg     text NOT NULL DEFAULT '',
  email   text NOT NULL DEFAULT '',
  phone   text NOT NULL DEFAULT '',
  college text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS members_team ON members(team_id);

CREATE TABLE IF NOT EXISTS round1 (
  team_id text PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  c1 int, c2 int, c3 int, c4 int, c5 int, c6 int,
  total int,
  ppt text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS tracks (
  code  text PRIMARY KEY,
  title text NOT NULL,
  pdf   text NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS criteria (
  track       text NOT NULL,
  no          int  NOT NULL CHECK (no BETWEEN 1 AND 6),
  title       text NOT NULL,
  description text NOT NULL DEFAULT '',
  weight      int  NOT NULL DEFAULT 0,   -- % of the 100-point Round 2 total
  kind        text NOT NULL DEFAULT '',  -- 'Mandatory' / 'Bonus' / ''
  PRIMARY KEY (track, no)
);
ALTER TABLE criteria ADD COLUMN IF NOT EXISTS weight int NOT NULL DEFAULT 0;
ALTER TABLE criteria ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT '';

-- A panel sits in one room; admins can open/close, rename, re-room or delete it.
CREATE TABLE IF NOT EXISTS panels (
  id       text PRIMARY KEY,            -- P1, P2 …
  name     text NOT NULL,               -- shown on boards and login
  room     text NOT NULL,               -- "AB3 201"
  password text NOT NULL,
  is_open  boolean NOT NULL DEFAULT true,
  sort     int NOT NULL DEFAULT 0,
  paused   boolean NOT NULL DEFAULT false,  -- break: board shows "Paused", queue kept
  hidden   boolean NOT NULL DEFAULT false,  -- not on the board or Live stats
  note     text NOT NULL DEFAULT ''         -- short message on the panel's board tile
);
ALTER TABLE panels ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false;
ALTER TABLE panels ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false;
ALTER TABLE panels ADD COLUMN IF NOT EXISTS note text NOT NULL DEFAULT '';

-- A message across one room's board ("Lunch till 2:30", …). room = the panel room text, e.g. "AB3 101".
CREATE TABLE IF NOT EXISTS room_notes (
  room text PRIMARY KEY,
  note text NOT NULL DEFAULT ''
);

-- Queue: a team belongs to at most one panel (any room); position = presenting order.
CREATE TABLE IF NOT EXISTS panel_teams (
  team_id  text PRIMARY KEY REFERENCES teams(id) ON DELETE CASCADE,
  panel_id text NOT NULL REFERENCES panels(id) ON DELETE CASCADE,
  position int  NOT NULL
);
CREATE INDEX IF NOT EXISTS panel_teams_panel ON panel_teams(panel_id, position);

CREATE TABLE IF NOT EXISTS links (
  team_id text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  label   text NOT NULL,
  url     text NOT NULL,
  PRIMARY KEY (team_id, label)
);

-- Every submission is kept; the newest per team counts.
CREATE TABLE IF NOT EXISTS scores (
  id        serial PRIMARY KEY,
  ts        timestamptz NOT NULL DEFAULT now(),
  panel_id  text NOT NULL,
  evaluator text NOT NULL,
  team_id   text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  c1 int NOT NULL, c2 int NOT NULL, c3 int NOT NULL, c4 int NOT NULL, c5 int NOT NULL, c6 int NOT NULL,
  total     numeric(5,1) NOT NULL,  -- weighted, out of 100
  remarks   text NOT NULL DEFAULT '',
  CHECK (c1 BETWEEN 0 AND 10 AND c2 BETWEEN 0 AND 10 AND c3 BETWEEN 0 AND 10
     AND c4 BETWEEN 0 AND 10 AND c5 BETWEEN 0 AND 10 AND c6 BETWEEN 0 AND 10)
);
CREATE INDEX IF NOT EXISTS scores_team ON scores(team_id, ts DESC);
ALTER TABLE scores ALTER COLUMN total TYPE numeric(5,1);

CREATE TABLE IF NOT EXISTS queue_events (
  id       serial PRIMARY KEY,
  ts       timestamptz NOT NULL DEFAULT now(),
  panel_id text NOT NULL,
  team_id  text NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  action   text NOT NULL CHECK (action IN ('ABSENT', 'RETURN')),
  by_name  text NOT NULL DEFAULT ''
);
