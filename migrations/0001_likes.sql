-- 記事ごとのいいね数 (何回でも押せる)。id は記事のページ ID
CREATE TABLE likes (
  id TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0
);
