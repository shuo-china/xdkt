CREATE TABLE IF NOT EXISTS game_storage_migration (
  migration_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  last_id INT UNSIGNED NOT NULL
) ENGINE=InnoDB;
