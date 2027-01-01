CREATE TABLE IF NOT EXISTS books (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  author VARCHAR(255) NOT NULL,
  genres JSON NOT NULL,
  is_read TINYINT(1) DEFAULT 0,
  year INT DEFAULT NULL,
  is_gift TINYINT(1) NOT NULL DEFAULT 0,
  is_wishlist TINYINT(1) NOT NULL DEFAULT 0,
  rating TINYINT UNSIGNED DEFAULT NULL,
  audio_duration_minutes INT UNSIGNED DEFAULT NULL,
  page_count INT UNSIGNED DEFAULT NULL,
  color VARCHAR(7) DEFAULT NULL,
  size TINYINT UNSIGNED DEFAULT NULL,
  isbn VARCHAR(13) DEFAULT NULL,
  publisher VARCHAR(255) DEFAULT NULL,
  published_date VARCHAR(100) DEFAULT NULL,
  cover_url VARCHAR(255) DEFAULT NULL,
  metadata_source VARCHAR(30) DEFAULT NULL,
  metadata_source_id VARCHAR(50) DEFAULT NULL,
  metadata_snapshot JSON DEFAULT NULL,
  metadata_linked_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY books_isbn_unique (isbn),
  UNIQUE KEY books_metadata_source_unique (metadata_source, metadata_source_id)
);

CREATE TABLE IF NOT EXISTS challenge (
  id INT AUTO_INCREMENT PRIMARY KEY,
  goal INT NOT NULL,
  year INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS challenge_books (
  challenge_id INT NOT NULL,
  book_id INT NOT NULL,
  PRIMARY KEY (challenge_id, book_id),
  FOREIGN KEY (challenge_id) REFERENCES challenge(id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

-- Livres lus d’un challenge archivé, figés à l’ouverture de l’année suivante.
CREATE TABLE IF NOT EXISTS challenge_results (
  challenge_id INT NOT NULL,
  book_id INT NOT NULL,
  PRIMARY KEY (challenge_id, book_id),
  FOREIGN KEY (challenge_id) REFERENCES challenge(id) ON DELETE CASCADE,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS currently_reading (
  id INT AUTO_INCREMENT PRIMARY KEY,
  book_id INT NOT NULL UNIQUE,
  current_page INT NOT NULL DEFAULT 0,
  started_at DATE NOT NULL DEFAULT (CURRENT_DATE),
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reading_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  book_id INT NOT NULL,
  pages_read INT NOT NULL,
  log_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reading_plan (
  id TINYINT UNSIGNED PRIMARY KEY,
  start_date DATE NOT NULL,
  pages_per_day INT UNSIGNED NOT NULL
);

CREATE TABLE IF NOT EXISTS reading_plan_books (
  book_id INT NOT NULL PRIMARY KEY,
  period_key CHAR(7) NOT NULL,
  position INT NOT NULL DEFAULT 0,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX reading_plan_books_period (period_key, position),
  FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reading_plan_rows (
  period_key CHAR(7) NOT NULL PRIMARY KEY,
  extra_rows TINYINT UNSIGNED NOT NULL DEFAULT 0
);
