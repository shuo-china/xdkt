from pathlib import Path
import json, shutil
R=Path(__file__).resolve().parents[1]; D=R/'assets/resources/data'; B=R/'reports/equipment-attributes-20261116/before'
assert not B.exists(),'Baseline already exists; installation cannot be repeated'
paths=[D/'backpack-catalog.json',D/'economy-config.json',R/'assets/scripts/CharacterAttributes.ts',R/'assets/scripts/Battle.ts',R/'tools/inventory-redesign.py',R/'tools/test.cjs']
for p in paths:
 dest=B/p.relative_to(R);dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(p,dest)
p=D/'backpack-catalog.json';d=json.loads(p.read_text('utf-8-sig'));items=d['items'];assert len(items)==63
attack={'天龙圣剑':[10,62],'战神项链':[4,9],'赤血魔剑':[10,15],'魔鬼项链':[0,2],'铁手镯':[1,1],'传统项链':[1,1],'强化雷霆项链':[3,8]}
defense={'天龙圣衣':[18,25],'天龙护腕':[3,5],'天龙战戒':[3,5],'王者战甲':[10,15],'战神手镯':[0,1],'凤天魔甲':[8,12],'强化雷霆护腕':[0,2],'雷霆战甲':[5,12],'雷霆护腕':[0,2],'战神盔甲':[5,9],'圣战手镯':[0,1],'天魔神甲':[5,12],'幽灵手套':[0,3],'阎罗手套':[0,4],'布衣':[2,2],'轻型盔甲':[3,3],'大手镯':[1,1],'金项链':[1,1]}
names={x['name'] for x in items};assert set(attack)|set(defense)<=names
for item in items:
 name=item['name'];item['attack']=attack.get(name,item.get('attack'))
 if item['attack']==[0,0]:item['attack']=None
 if name in defense:item['attributes']={**item.get('attributes',{}),'defense':defense[name]}
p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=D/'economy-config.json';d=json.loads(p.read_text('utf-8-sig'));row=next(x for x in d['recycle'] if x['name']=='强化雷霆项链');assert row['randomDropEligible'] is False;row['attributePending']=False
p.write_text(json.dumps(d,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
p=R/'assets/scripts/CharacterAttributes.ts';s=p.read_text('utf-8-sig');a="if(profile==='legacy'&&!item.economyItem)return {attack:item.attack||undefined};";b="if(profile==='legacy'&&!item.economyItem)return {attack:item.attack||undefined,defense:item.attributes?.defense};";assert s.count(a)==1;s=s.replace(a,b);p.write_text(s,encoding='utf-8')
p=R/'assets/scripts/Battle.ts';s=p.read_text('utf-8-sig');s=s.replace('WarriorProgression, ProgressionSave, rollWarriorAttack, randomInt','WarriorProgression, ProgressionSave, rollWarriorAttack, rollPhysicalDefense, randomInt')
a="defenseRange:this.attributeProfile==='classic'?this.attributes.defenseRange:[a[22]||0,a[22]||0],";b="defenseRange:this.attributeProfile==='classic'||this.economy?[...this.attributes.defenseRange]:[a[22]||0,a[22]||0],";assert s.count(a)==1;s=s.replace(a,b)
a="""        const hit=this.attributeProfile==='classic'
            ?physicalDamage(source.attrs[3],target.defenseRange||[0,0],meta.dmg,this.random)
            :damage(source,target,meta,this.data.fightsettings,this.random);"""
b="""        // The legacy damage formula consumes one defense number. For equipped heroes,
        // sample the configured range per hit; do not alter the target's stored attributes.
        let damageTarget=target;
        if(this.attributeProfile==='legacy'&&this.economy&&target.kind==='hero'&&target.defenseRange){
            const range=target.defenseRange;
            const defense=range[0]===range[1]?range[0]:rollPhysicalDefense(range,this.random);
            damageTarget={...target,attrs:{...target.attrs,22:defense}};
        }
        const hit=this.attributeProfile==='classic'
            ?physicalDamage(source.attrs[3],target.defenseRange||[0,0],meta.dmg,this.random)
            :damage(source,damageTarget,meta,this.data.fightsettings,this.random);""";assert s.count(a)==1;s=s.replace(a,b);p.write_text(s,encoding='utf-8')
p=R/'tools/inventory-redesign.py';s=p.read_text('utf-8-sig');old="'iconCanvasSize','dropIconScale'}";new="'iconCanvasSize','dropIconScale','attack','attributes'}";assert s.count(old)==1;s=s.replace(old,new).replace('equipmentAttributesUnchanged=True','equipmentAttributesValidatedSeparately=True').replace('unchanged item identity/stats','unchanged item identity');p.write_text(s,encoding='utf-8')
p=R/'tools/test.cjs';s=p.read_text('utf-8-sig');old="'iconCanvasSize','dropIconScale']);";new="'iconCanvasSize','dropIconScale','attack','attributes']);";assert s.count(old)==1;s=s.replace(old,new);p.write_text(s,encoding='utf-8')
print('Updated 63 equipment entries, defense ranges and legacy display; preserved drop availability and saved instances.')
