公共弹窗底色直接写入原素材 `assets/resources/art/scene-modal-template-topheroes-20261113/panel.png`，纸面为精确不透明 #f7dfce。保留原1024×1536尺寸、meta/UUID、边框与独立关闭图。已删除先前 native ModalPaper Graphics 和 HTML ::before 覆盖层；HTML背景透明，仅使用同一PNG。

权威来源为 `art-source/ui/modal-template-active.json` 的 paperColorSource，指向 `art-source/ui/public-modal-paper-direct-20261113/registration.json`。原始图、被纠正覆盖方案、内置image_gen一次输出/提示词、精确纸面蒙版与最终PNG均留档；无CLI/API生图。1,363,555纸面像素精确RGBA，209,309边框/外部像素原值保持。0自身运行增删，3既有运行改（1PNG+2TS），无其他PNG修改。

typecheck/完整npm/Creator36+finish、当前全部73TS/29JSON/718并发PNG构建一致性与两origin 158 HTTP身份检查通过。独立IAB9539实测390/320/1280、原生装备详情/HTML地图选择、关闭与全存储保持，error warn0。未操作正式浏览器/真实存档或实体手机。完整截图、scope与design-qa在同名reports和outputs。

复核：`python tools/public-modal-paper-direct.py verify`；原详情 `python tools/equipment-detail-exact.py verify` / `compiled` / `http_verify`。旧颜色核验转发当前，不得恢复覆盖层或旧黄金纸面。全游戏其他框尺寸、城镇、地图和布局规则维持各自现行来源。
