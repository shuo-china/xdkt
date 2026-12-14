-- 小刀开天联机版数据库初始化脚本（库: xdkt）
-- 严格对齐 xdkt 现有表规范：无符号自增 id + 10位秒级 int(11) create_time / update_time / delete_time
-- 不修改任何既有后台管理表（user / manager / config_* / dict_* / role / menu 等）

CREATE TABLE IF NOT EXISTS game_monster_reward_receipt (
  kill_id char(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  reward mediumtext NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS `game_user` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT '玩家UID',
  `nickname` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '玩家昵称',
  `avatar` varchar(512) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '头像URL',
  `status` tinyint(3) unsigned NOT NULL DEFAULT '1' COMMENT '状态 1：正常 0：封禁',
  `register_platform` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '注册端 taptap_mini/wechat_mini/douyin_mini/dev',
  `active_session_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '当前在线会话ID（单设备互踢锁）',
  `last_login_platform` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '最后登录端',
  `last_login_version` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '最后登录客户端版本',
  `last_login_ip` varchar(45) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '最后登录IP',
  `last_login_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '最后登录时间',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  `delete_time` int(11) unsigned DEFAULT NULL COMMENT '删除时间',
  PRIMARY KEY (`id`),
  KEY `idx_status` (`status`),
  KEY `idx_last_login_time` (`last_login_time`)
) ENGINE=InnoDB AUTO_INCREMENT=100001 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游戏玩家主账号表';

CREATE TABLE IF NOT EXISTS `game_user_auth` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL COMMENT '关联 game_user.id',
  `platform` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '平台: taptap_mini/wechat_mini/douyin_mini/dev',
  `appid` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '平台 AppID / ClientID',
  `openid` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '平台应用内唯一标识',
  `unionid` varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '同主体跨应用统一标识',
  `session_key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '平台会话密钥（仅服务端保存）',
  `platform_nickname` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '平台昵称',
  `platform_avatar` varchar(512) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '平台头像',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_platform_openid` (`platform`, `openid`),
  KEY `idx_platform_unionid` (`platform`, `unionid`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游戏多端平台绑定表';

CREATE TABLE IF NOT EXISTS `game_role` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT COMMENT '角色ID',
  `user_id` int(10) unsigned NOT NULL COMMENT '关联 game_user.id',
  `server_id` int(10) unsigned NOT NULL DEFAULT '1' COMMENT '区服ID（默认1服）',
  `role_name` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '角色名称',
  `name_set` tinyint(3) unsigned NOT NULL DEFAULT '0' COMMENT '是否已完成角色取名 1：已取名 0：待取名',
  `role_name_key` varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '全服唯一角色名索引键（未取名或已删除为NULL）',
  `level` int(10) unsigned NOT NULL DEFAULT '1' COMMENT '角色等级',
  `vip` int(10) unsigned NOT NULL DEFAULT '0' COMMENT 'VIP等级',
  `gold` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '金币',
  `yuanbao` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '钻石',
  `experience_milli` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '累计经验(千分位)',
  `weapon_id` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '穿戴武器外观ID',
  `outfit_id` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '穿戴衣服外观ID',
  `map_id` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'mengzhong' COMMENT '所在地图ID',
  `pos_x` decimal(10,3) NOT NULL DEFAULT '0.000' COMMENT '当前地图X坐标',
  `pos_y` decimal(10,3) NOT NULL DEFAULT '0.000' COMMENT '当前地图Y坐标',
  `save_version` int(10) unsigned NOT NULL DEFAULT '1' COMMENT '存档格式版本',
  `save_revision` bigint(20) unsigned NOT NULL DEFAULT '1' COMMENT '服务端单调递增存档修订号（乐观锁）',
  `save_checksum` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '存档校验和',
  `save_payload` mediumtext COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '完整角色存档JSON',
  `last_save_ip` varchar(45) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '最后存档IP',
  `last_save_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '最后存档时间',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  `delete_time` int(11) unsigned DEFAULT NULL COMMENT '删除时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_server` (`user_id`, `server_id`),
  UNIQUE KEY `uk_server_role_name_key` (`server_id`, `role_name_key`),
  KEY `idx_server_map` (`server_id`, `map_id`),
  KEY `idx_server_level` (`server_id`, `level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游戏角色与实时存档表';

CREATE TABLE IF NOT EXISTS `game_role_save_history` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `role_id` int(10) unsigned NOT NULL COMMENT '关联 game_role.id',
  `user_id` int(10) unsigned NOT NULL COMMENT '关联 game_user.id',
  `save_revision` bigint(20) unsigned NOT NULL COMMENT '存档修订号',
  `reason` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'checkpoint' COMMENT '原因: create/level_up/vip_up/periodic',
  `level` int(10) unsigned NOT NULL DEFAULT '1' COMMENT '等级',
  `vip` int(10) unsigned NOT NULL DEFAULT '0' COMMENT 'VIP',
  `gold` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '金币',
  `yuanbao` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '钻石',
  `client_version` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '客户端版本',
  `save_payload` mediumtext COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '存档快照JSON',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  PRIMARY KEY (`id`),
  KEY `idx_role_revision` (`role_id`, `save_revision`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色存档历史快照表';

CREATE TABLE IF NOT EXISTS `game_version` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `platform` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '端标识: all/taptap_mini/wechat_mini/douyin_mini/dev',
  `latest_version` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '2.0.1' COMMENT '最新客户端版本号',
  `min_version` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '2.0.1' COMMENT '最低兼容版本号（低于此值强制拦截更新）',
  `build_hash` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '可选构建哈希',
  `update_title` varchar(128) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '版本更新提示' COMMENT '更新弹窗标题',
  `update_content` varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '游戏已更新版本，请重启游戏完成更新。' COMMENT '更新说明',
  `maintenance_status` tinyint(3) unsigned NOT NULL DEFAULT '0' COMMENT '停服维护 0：正常 1：维护中',
  `maintenance_msg` varchar(512) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '服务器正在维护升级，请稍后进入。' COMMENT '维护提示语',
  `status` tinyint(3) unsigned NOT NULL DEFAULT '1' COMMENT '状态 1：启用 0：禁用',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_platform` (`platform`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游戏多端版本控制表';

CREATE TABLE IF NOT EXISTS `game_gift_code` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `code` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '小写礼包兑换码',
  `gold` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '奖励金币',
  `yuanbao` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '奖励钻石',
  `max_uses` int(10) unsigned NOT NULL DEFAULT '0' COMMENT '全服最大兑换次数(0不限)',
  `used_count` int(10) unsigned NOT NULL DEFAULT '0' COMMENT '全服已兑换次数',
  `expire_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '过期秒级时间戳(0永不过期)',
  `status` tinyint(3) unsigned NOT NULL DEFAULT '1' COMMENT '状态 1：启用 0：禁用',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游戏服务端礼包码配置表';

CREATE TABLE IF NOT EXISTS `game_gift_redemption` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `user_id` int(10) unsigned NOT NULL COMMENT '关联 game_user.id',
  `role_id` int(10) unsigned NOT NULL COMMENT '关联 game_role.id',
  `code` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '已兑换礼包码',
  `gold` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '发放金币',
  `yuanbao` bigint(20) unsigned NOT NULL DEFAULT '0' COMMENT '发放钻石',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_user_code` (`user_id`, `code`),
  KEY `idx_role_id` (`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='玩家礼包码核销记录表';

CREATE TABLE IF NOT EXISTS `game_announcement` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `date_label` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '展示日期',
  `title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '公告标题',
  `body` text COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '公告正文',
  `qq_group` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '' COMMENT '官方QQ群号',
  `status` tinyint(3) unsigned NOT NULL DEFAULT '1' COMMENT '状态 1：当前展示 0：停用',
  `create_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '创建时间',
  `update_time` int(11) unsigned NOT NULL DEFAULT '0' COMMENT '修改时间',
  PRIMARY KEY (`id`),
  KEY `idx_status_id` (`status`, `id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='游戏动态公告配置表';
