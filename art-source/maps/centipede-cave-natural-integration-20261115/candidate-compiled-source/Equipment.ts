import { AttributeProfile, resolveAttributes } from './CharacterAttributes';
export type Slot='weapon'|'outfit'|'necklace'|'braceletLeft'|'braceletRight'|'ringLeft'|'ringRight'|'bloodstone';
export class Equipment {
 slots:Partial<Record<Slot,any>>={};
 equip(slot:Slot,item:any){if(slot==='bloodstone'&&!item)throw new Error('回血石不可卸下');if(item&&item.kind!==slot.replace(/Left|Right/,''))throw new Error('装备类型不匹配');this.slots[slot]=item;}
 resolve(profile:AttributeProfile='legacy',level=1){return resolveAttributes(Object.values(this.slots),profile,level);}
 range(profile:AttributeProfile='legacy',level=1){return this.resolve(profile,level).attackRange;}
}
