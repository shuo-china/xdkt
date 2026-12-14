# 城镇建筑朝向修复

`town-building-axis-fix-20261113`，原编辑器 http://127.0.0.1:18768/ 与18774保存后台沿用，用户自行刷新查看。正式游戏地图不变。

上版确有检查遗漏：台基贴合格子不能证明屋身也贴合；部分门面接近正视角，墙脚与地面轴不平行。此次六座房屋全部内置imagegen重画，使用统一的平行投影结构参考，保留红瓦木梁、各店标识和独立人物。六张原始透明PNG、原提示词、参考图及逐项处理收据全部保留，没有备用API或CLI。

新的相机校准以真实屋身不透明墙基轮廓为准，分别拟合左右两面，目标为±31.444612°；不再从台基或任意屋顶线代替判断。最终PNG重新拟合墙基最大角误差0.410176°，窗台、门槛等可见墙面直线族另列于asset-receipts；手绘圆角和装饰线不冒称逐像素数学直线。原始图仅清理极低alpha与游离淡像素，再以预乘插值校准平行投影并统一等比包装，竖柱仍竖直。

17主体全部逻辑坐标、x/y、翻面和隐藏初始值、六块台基、院落、人物PNG、显示层级规则、道路池塘底图、20墙PNG/摆放、碰撞、整格允许重叠规则、缓存命名空间和保存目录均不变。更新不触发旧布局再次归格，人物及组合道具没有合入建筑。屋身注册点为前墙角，12次翻面实测前角不跳动。导出补充buildingArtRevision，不修改buildingStyleRevision布局协议。

独立Chrome1440/390/320检查当前旧缓存精确恢复、六屋双向翻面、整格移动、保存两次重载、JSON往返；7NPC可见率记录在npc-visibility。正式原地址1280/390/320加载、6PNG HTTP SHA、后台只读验证200通过，页面异常0；没有写用户布局目录。原碰撞保留，11路线三尺寸每组3081步身体检查通过。6144实际前后导出城内完整格外29954792像素RGBA差0。Python/JS/PowerShell语法与旧installed转发核对通过；编辑器改动未运行Creator构建，未测实体手机，也未操作用户正式浏览器或游戏存档。

## 交付文件

- 实际总览 E:/game/outputs/town-building-axis-fix-20261113/town-overview.jpg，6144 PNG及JSON同目录。
- 六个最终透明PNG E:/game/outputs/town-building-axis-fix-20261113/sprites/。
- 同名Project/reports目录含weapons-before-after.jpg、shops-before-after.jpg、weapon-grid-detail.jpg和六屋墙基测量图。
- 同名Project/art-source/maps目录creation含6个原稿和prompts.json，generation-receipts.json记内置工具原路径和SHA，asset-receipts.json记处理与测量。
- 复核 python tools/town-building-axis-fix.py installed。所有before不可覆盖，旧installed入口转发本次。
