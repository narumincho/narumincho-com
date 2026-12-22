-- ページへのアクセスの記録 (あとで分析するため)。IP アドレスは保存しない
CREATE TABLE access_logs (
  id INTEGER PRIMARY KEY,
  -- アクセスした時刻 (UTC, ISO 8601)
  time TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  -- ? から始まるクエリ文字列 (無ければ空文字)
  query TEXT NOT NULL,
  status INTEGER NOT NULL,
  -- 転送したときの転送先
  location TEXT,
  referrer TEXT,
  user_agent TEXT,
  -- Cloudflare が判定した国 (ISO 3166-1 alpha-2)
  country TEXT
);

CREATE INDEX access_logs_time ON access_logs (time);
CREATE INDEX access_logs_path ON access_logs (path);
