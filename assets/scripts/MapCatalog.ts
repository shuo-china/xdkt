import { applyConfiguredMonsterSpawns } from './MapMonsterSpawns';
import type { MapConfig } from './Battle';

export interface MapDefinition {
    id:string; name:string; resource:string; mode:'arena'|'field'|'safe'; description:string;
    enabled?:boolean;
    previewOnly?:boolean;
    minimapTexture?:string;
    background?:[number,number,number];
    sceneName?:string;
}
export interface MapCatalogData { version:number; defaultId:string; maps:MapDefinition[] }

/** Map IDs and resource paths live in data/map-catalog.json, not in scene-loading branches. */
export function parseMapCatalog(value:any,includePreviews=false):MapCatalogData {
    if(value?.version!==1||!Array.isArray(value.maps)||!value.maps.length)throw new Error('Invalid map catalog');
    const ids=new Set<string>();
    const maps:MapDefinition[]=[];
    for(const map of value.maps){
        if(!map||typeof map.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(map.id)||ids.has(map.id)
            ||typeof map.name!=='string'||!map.name||typeof map.description!=='string'
            ||typeof map.resource!=='string'||!/^data\/[a-zA-Z0-9_/-]+$/.test(map.resource)
            ||(map.enabled!==undefined&&typeof map.enabled!=='boolean')
            ||(map.previewOnly!==undefined&&typeof map.previewOnly!=='boolean')
            ||(map.minimapTexture!==undefined&&(typeof map.minimapTexture!=='string'||!/^art\/[a-zA-Z0-9_/-]+$/.test(map.minimapTexture)))
            ||!['arena','field','safe'].includes(map.mode))throw new Error('Invalid map definition');
        ids.add(map.id);
        if(map.enabled!==false&&(includePreviews||!map.previewOnly))maps.push(map);
    }
    if(!maps.some(map=>map.id===value.defaultId))throw new Error('Default map is not available');
    return {...value,maps};
}

export function resolveMap(catalog:MapCatalogData,id:string|null):MapDefinition {
    return catalog.maps.find(map=>map.id===id)||catalog.maps.find(map=>map.id===catalog.defaultId)!;
}

/** Load only the selected map. Other registered maps are not preloaded. */
export async function loadConfiguredMap(catalog:MapCatalogData,id:string|null,load:(resource:string)=>Promise<MapConfig>){
    const definition=resolveMap(catalog,id),source=await load(definition.resource);
    if(!source||!(source.width>0)||!(source.height>0)||!source.heroSpawn||!Array.isArray(source.obstacles))
        throw new Error('Invalid map data: '+definition.id);
    // Keep the travel preview and the loaded field on the same encounter layout.
    const map=applyConfiguredMonsterSpawns({...source,id:definition.id,name:definition.sceneName??definition.name},Math.floor(Math.random()*0x80000000));
    return {definition,map};
}

export function mapUrl(catalog:MapCatalogData,id:string,currentUrl:string){
    if(!catalog.maps.some(map=>map.id===id))throw new Error('Map is not registered: '+id);
    const url=new URL(currentUrl);url.searchParams.set('map',id);
    for(const key of ['monster','spawn','bag','loot','previewMonster'])url.searchParams.delete(key);
    return url.toString();
}
