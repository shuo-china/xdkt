ALTER TABLE game_role_v2_state
  ADD COLUMN state_revision INT UNSIGNED NOT NULL DEFAULT 0 AFTER ordinal;
