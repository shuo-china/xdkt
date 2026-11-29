import { MapConfig, Point } from './Battle';
import { approvedDisplayMap } from './MonsterRoster';
export type SpawnCounts={chicken:number;deer:number;redSnake:number};
export const DEFAULT_COUNTS:SpawnCounts={chicken:2,deer:2,redSnake:2};
/** The combat layer consumes MapConfig; a future map provider can replace this arena. */
export function arenaMap(base:MapConfig,counts:SpawnCounts):MapConfig {
 const result={...base,heroSpawn:{...base.heroSpawn},obstacles:base.obstacles.map(o=>({...o}))};
 for(const [kind,angle] of [['chicken',0],['deer',2.1],['redSnake',4.2]] as const){
  const positions:Point[]=[];
  for(let i=0;i<Math.max(0,Math.min(20,Math.floor(counts[kind])));i++){
   const a=angle+(i%5)*.22,r=3+Math.floor(i/5)*2;
   positions.push({x:Math.cos(a)*r,y:Math.sin(a)*r});
  }
  result[kind+'Spawns']=positions;
 }
 return approvedDisplayMap(result);
}
