CREATE TABLE pending_suggestions (
  id INTEGER PRIMARY KEY,
  youtube_url TEXT NOT NULL,
  why TEXT NOT NULL CHECK (length(why) BETWEEN 1 AND 500),
  submitted_at INTEGER NOT NULL DEFAULT (unixepoch()),
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (review_state IN ('pending', 'accepted', 'rejected'))
);

CREATE INDEX pending_suggestions_by_time ON pending_suggestions (submitted_at);
CREATE INDEX pending_suggestions_by_url_time ON pending_suggestions (youtube_url, submitted_at);
