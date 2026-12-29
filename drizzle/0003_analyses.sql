CREATE TABLE IF NOT EXISTS analyses (
  market TEXT NOT NULL,
  ticker TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unanalyzed',
  analysis_date TEXT NOT NULL DEFAULT '',
  basis_quarter TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL,
  rev INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (market, ticker)
);
