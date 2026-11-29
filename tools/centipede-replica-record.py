from pathlib import Path
R=Path(__file__).resolve().parents[1];p=R.parent/'AGENTS.md'
note='''Project 蜈蚣洞当前为 `centipede-cave-design-replica-20261115`：用户要求按本聊天1254²设计稿、参考当前祖玛贴片风格生成独立素材并做到游戏。内置image_gen23次全部产出，22透明物件母版+1地表，0备用API/CLI，原图/实际提示词/参考/SHA收据完整保留；设计RGB运行复用0。96²世界/64源px每世界/6144²坐标，36地表/43新PNG/1338独立摆放；18岩带、双池、双拱三柱断墙、左矿洞弯轨矿车、木支撑绿矿脉、右下凹巢虫骨卵与蘑菇对应原稿语义位置。人物/镜头/场景显示.769230769原代码保持；出生坐标×.5后就近安全点，3配置/2当前批准显示及ID数值掉落经济链保持。新形态/材质为重绘，有细节差异，不冒称像素逐点一致。

自身仅1既有运行地图JSON改，43PNG/meta/目录共87运行增，0删/TS改/旧PNG改，4225旧PNG保持；同期世界图和11TS共12运行改留证保留，不回退、不认证其完整流程。typecheck/完整npm、独立及主Creator36+finish、78完整TS/31完整JSON/43新PNG编译及9617/9400各47HTTP身份通过；原生.54身体95795站位全连通，23路5189tick/544.845距离，标准bundle/nav最终pass/0孤立0薄缝，安装Chrome便携23/23 walker通过。独立Chrome1280/390/320各1338几何与23区、前后遮挡、编译实际移动、键盘/CDP触摸、暂停刷新全存储/回城重进error warn0；9400扩展390及普通390八实景、祖玛/独立沃玛/沙漠/蜈蚣洞四入口身份与全存储再核对。未操作正式浏览器/真实存档，未测实体手机或原生设备触摸；水静态。

权威centipede-cave-active继承旧rosterRevision/rosterSource并指本登记；before/旧未完成centipede-natural-20261114/原稿不覆盖。源/docs/reports与E:/game/outputs同名，map-overview.png、reference-comparison.jpg、normal-390-mine-front.png及normal-390-nest-inside.png可查。tools/centipede-replica.py verify/compiled/http_verify、同名-navigation/browser/primary与finish复核；旧centipede-cave.py只读转当前/旧写入拒覆盖。qa-history-notices保留早期标准WARN id=unreachable_walkable_area,value={pockets:1,cells:1},threshold=reported及修复、首次预览html-size17027010未发布、默认验证SKIPPED（安装Chrome补验）、生成收据并发JSON错误顺序恢复、9601已占用误指旧快照后换9617、测试命令/断言修正和Creator原debug提示。最终候选与主已重新独立核对，不冒称初轮全部通过。后续勿恢复旧192洞穴、整图贴底或通过改人物镜头补偿比例；其他地图和当前UI保持。


'''
raw=p.read_bytes();prefix='Project 蜈蚣洞当前为 `centipede-cave-design-replica-20261115`'.encode('utf8')
if not raw.startswith(prefix):p.write_bytes(note.encode('utf8')+raw)
print('Recorded current cave without replacing history')
