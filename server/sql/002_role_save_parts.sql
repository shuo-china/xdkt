CREATE TABLE IF NOT EXISTS `game_role_save_part` (
  `role_id` int(10) unsigned NOT NULL,
  `part_key` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `part_value` mediumtext NOT NULL,
  PRIMARY KEY (`role_id`, `part_key`),
  CONSTRAINT `fk_save_part_role` FOREIGN KEY (`role_id`) REFERENCES `game_role` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
