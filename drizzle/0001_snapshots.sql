CREATE TABLE IF NOT EXISTS snapshots (market TEXT NOT NULL, ticker TEXT NOT NULL, kind TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL, PRIMARY KEY (market,ticker,kind,date));
