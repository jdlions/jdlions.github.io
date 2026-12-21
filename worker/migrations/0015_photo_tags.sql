-- Free-form tags for photos. Replaces the school/feature choice at upload.
-- Existing photos are not rewritten: their old school/feature type is shown
-- as a tag at read time (see worker/src/photo-tags.js).
CREATE TABLE photo_tags (
  photo_id TEXT NOT NULL,
  tag TEXT NOT NULL CHECK (length(tag) BETWEEN 1 AND 20),
  created_at TEXT NOT NULL,
  PRIMARY KEY (photo_id, tag),
  UNIQUE (tag, photo_id)
);
