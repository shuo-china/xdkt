from pathlib import Path
import shutil
R=Path(__file__).resolve().parents[1];p=R.parent/'AGENTS.md';A=R/'art-source/maps/centipede-cave-natural-integration-20261115'
if not (A/'before/AGENTS.md').exists():shutil.copy2(p,A/'before/AGENTS.md')
note='''Project 蜈蚣洞自然衔接当前为 `centipede-cave-natural-integration-20261115`：用户指出双拱突兀，要求参考本地Top Heroes源码地图设计并逐处检查。已读4份装饰/图块代码、area3_1预制件43个SpriteRenderer及12原生墙石路水样本，只研究形态脚边/过渡/组织，0原版RGB接入。内置image_gen11次均产出、最终9母版（旧化斜向双拱/短柱断墙/旧铺地/细碎石/接触影/湿土/洞壁变化/柔和地表），首版正面拱与白边湿土不用，原图/实际Prompt/参考SHA收据全保留。337地面衔接印花含渐稀相连铺地烘入36全球对齐地表块；1334独立物件，41新PNG。96²/6144²/64px-world、正常人物镜头和场景.769230769、完整碰撞/出生数组逐字段保持，3配置/2批准显示及经济规则保持。

自身仅地图JSON和catalog两既有运行改，后者仅centipedeCave.background=[54,37,27]消除全图复查发现的上下绿色外带；其他地图定义精确不变。41PNG/meta/目录83运行增，0删/运行TS或旧PNG改，4280既有PNG保持；同期其他UI/source变化留证保留不回退、不认证完整流程。typecheck/完整npm、最终独立及主Creator36+finish、78完整TS/31完整JSON/41PNG编译与9631/9400各45HTTP身份通过；原生.54身体95795站位全连通、23路5189tick/544.845距离，标准bundle/nav pass/0孤立0薄缝，安装Chrome便携23/23 walker通过。独立Chrome1280/390/320各1334几何和23区共69访问、遮挡/编译实际移动/键盘与CDP模拟触摸/暂停刷新全存储/回城重进error warn0。35连续正常游戏镜头覆盖全图、最终六联系页逐张复查，初轮绿色外带单独修复后35帧全重拍；9400普通390八实景与祖玛/新沃玛/沙漠/蜈蚣四入口身份存储再核对。未操作正式浏览器/真实存档，未测实体手机或原生设备触摸，水静态。观感为已查范围修正突兀脚边/硬铺地/白边与绿色边带，不保证审美绝对无异议。

权威centipede-cave-active指本登记并继承旧roster链；源/docs/reports与E:/game/outputs同名，before/上版/未采用稿/用户截图不覆盖。before-after-game.jpg、arch-detail-before-after.jpg、normal-390-ruin-court.png及full-map-review六联系页可查；独立同镜头旧地图对照仅在隔离Chrome临时拦截旧JSON，未写回旧图或真实存档。tools/centipede-natural2.py verify/compiled/http_verify与同名navigation/browser/primary/sweep复核，旧replica/cave工具只读转当前、旧写入拒覆盖。qa-history-notices保留两次质量迭代、初轮绿色边带、同期PickupFeed较后变化引起首构建全TS拒验（最终重建通过）、默认便携验证SKIPPED（安装Chrome补验）、组合服务命令策略拒绝后独立Node会话及Creator既有debug提示；不冒称初轮全部通过。后续勿恢复干净方块拱、孤立铺地垫片、白色湿土边或默认绿色外部底色；勿改人物尺度补偿，也不回退同期UI。


'''
raw=p.read_bytes()
if not raw.startswith('Project 蜈蚣洞自然衔接当前为 `centipede-cave-natural-integration-20261115`'.encode('utf8')):p.write_bytes(note.encode('utf8')+raw)
print('Recorded current natural cave and preserved previous history')
