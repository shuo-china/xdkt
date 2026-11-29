from pathlib import Path
p=Path(__file__).with_name('monster-actions-preview.cjs');text=p.read_text('utf8')
text=text.replace("const bounds=[Infinity,Infinity,-Infinity,-Infinity];", "const bounds=[Infinity,Infinity,-Infinity,-Infinity];\nconst catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-catalog.json'),'utf8'));")
text=text.replace("].map(spec=>{\n const catalog=JSON.parse(fs.readFileSync(path.join(root,'assets/resources/data/monster-catalog.json'),'utf8'));", "].filter(spec=>catalog.monsters.some(m=>m.id===spec.id)).map(spec=>{")
start=text.index(' const activeColumns=');end=text.index('\n const clips=',start)
text=text[:start]+" const names={idle:'待机',walk:'移动',run:'移动',move:'移动',attack:'攻击',hurt:'受击',die:'死亡',loop:'循环动作',skill0:'特殊动作 1',skill1:'特殊动作 2',skill2:'特殊动作 3',stun:'眩晕',special:'特殊攻击',birth_summon:'出生 / 召唤'};\n const activeColumns=d.animations.filter(a=>!['run','walk','move'].includes(a.name)||a.name===config.MONSTER_MOVE[spec.id]).map(a=>[['run','walk','move'].includes(a.name)?'move':a.name,names[a.name]||a.name]);"+text[end:]
text=text.replace('待机 · 行走 · 奔跑 · 攻击 · 技能动作 · 眩晕 · 死亡','待机 · 移动 · 攻击 · 技能动作 · 眩晕 · 死亡').replace('普通战斗使用行走、攻击和死亡','普通战斗使用移动、攻击和死亡').replace('Approved seven-clip SRBB export','Approved SRBB export with one movement clip').replace('Built unified preview: five core actions per monster, one optional birth clip.','Built unified preview: active catalog, one movement clip per monster.')
p.write_text(text,'utf8')
