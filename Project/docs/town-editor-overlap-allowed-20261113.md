# 城镇编辑器允许重叠摆放

当前入口仍为 http://127.0.0.1:18768/ ，刷新后生效。人物、建筑、家具可摆到已占用格，也允许放到固定树木、装饰和水面格；前端拖动、坐标输入、显示隐藏、导入和后端保存均使用同一规则。整格移动、完整占地留在城内、固定显示比例与正交朝向仍校验。PNG、初始摆放、地图底图和正式游戏地图无改动。

沿用当前场景 grid ID、缓存键和保存目录，已有布局按原坐标读取。使用 scene.grid.allowOccupiedPlacement 控制当前场景，旧场景未启用该字段时保持原规则。新保存后端 18774，原18768和18771进程均未停止；启动脚本已同步。新旧场景端点已适配，无需用户处理端口。

独立Chrome1280/390/320：建筑格内同时放入武器架、铁匠和会员使者，通过保存重载；桌面实际鼠标拖入建筑、JSON导出导入通过。固定树/水格后端接受；半格、自由x/y、自由旋转与城外坐标仍拒绝。正式入口跨端口OPTIONS/只读重叠校验200，页面异常0。未操作正式浏览器，也未向用户保存目录写测试数据。所有已引用PNG和正式mengzhong地图SHA保持。此次为编辑器校验变更，未运行Creator或游戏构建。

证据与不可覆盖before：art-source/maps/town-editor-overlap-allowed-20261113/、reports/town-editor-overlap-allowed-20261113/；tools/town-editor-overlap.py verify 可复核，独立浏览器测试 tools/town-editor-overlap-test.cjs。
