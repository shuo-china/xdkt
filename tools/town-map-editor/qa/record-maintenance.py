from pathlib import Path
import hashlib,json
r=Path(__file__).resolve().parents[1];project=r.parents[1];p=project.parent/'AGENTS.md'
note='''城镇编辑器最新为 `town-editor-strict-grid-20261112`：用户要求以后必须按整贴片移动，建筑贴边、人物格心。稳定工具Project/tools/town-map-editor，18765及旧18764入口同一整格实现，旧server脚本另存legacy-backups，所有旧布局JSON不覆盖。菱形贴片延续tileStep .0425；内部/导出col,row为整数，人物可见脚下在格心，建筑保留原比例、底座前沿角贴格点，当前预留2×2占地（不是声称素材四条视觉边逐像素等于占地框）。拖动/键盘/按钮/整数输入统一模型，1格移动、Shift5格，无像素/半格/自由开关；隐藏网格也强制规则。地面落点排除透明留白，翻转后仍对齐；占地重叠、越界、水面/固定树干岩石拒绝落位。旧JSON/旧缓存自动最近可用格归位，原键与备份保留；新格式导入强校验，后端独立拒绝半格、自由x/y、缩放与重叠。保存布局仅写本工具layouts并留每次历史，导出兼容原schema v1且含gridPolicy与游戏x/y；JSON可往返、PNG6144不含格线/占地框。编辑器使用最新town-native-terrain-edges地形装饰，初始布局归格仅在工具中，未改Project游戏地图/运行资源或正式浏览器。独立无界面Chrome真实鼠标整格/小拖不半格/键盘1与5/小数拒绝/隐藏格线/翻转/撤销重做/旧导入缓存/保存冷恢复/新JSON往返/PNG及后端400通过，原用户布局和游戏地图SHA保持，页面error0；小屏仅加载验证，未测实体触摸。docs/town-editor-grid-20261112.md及工具qa/verification.json、editor-final.png可查。后续不要把自由拖动/8px/半格/旧沿路整理重新加回默认入口；用户主体仍各自独立。\n\n'''
before=p.read_bytes();assert not before.decode('utf-8-sig').startswith('城镇编辑器最新为 `town-editor-strict-grid-20261112`')
backup=r/'qa/AGENTS-before-grid-note.md';assert not backup.exists();backup.write_bytes(before)
assert p.read_bytes()==before,'Concurrent AGENTS update; do not overwrite'
p.write_bytes(note.encode('utf8')+before)
registration=json.loads((r/'registration.json').read_text(encoding='utf8'));registration['maintenanceBeforeSha256']=hashlib.sha256(before).hexdigest();(r/'registration.json').write_text(json.dumps(registration,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
print('Recorded grid editor while preserving earlier project history.')
