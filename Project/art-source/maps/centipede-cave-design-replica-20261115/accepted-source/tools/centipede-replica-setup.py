from pathlib import Path
R=Path(__file__).resolve().parents[1]
src=(R/'tools/lost-desert-individual-navigation.cjs').read_text('utf8')
src=src.replace("rev='lost-desert-individual-installed-20261114'","rev='centipede-cave-design-replica-20261115'")
src=src.replace('old=read(`${out}/before/assets/resources/data/maps/lost-desert.json`)','old=read(`${art}/before/centipede-cave.json`)')
src=src.replace('assets/resources/data/maps/lost-desert.json','assets/resources/data/maps/centipede-cave.json')
src=src.replace("map.name,'迷失沙漠'","map.name,'蜈蚣洞'").replace('map.width,160','map.width,96').replace('map.height,160','map.height,96')
src=src.replace('[-74,0],[74,0],[0,-74],[0,74]','[-48,0],[48,0],[0,-48],[0,48]')
src=src.replace('[[31,43],[-43,-35]]','[[-25.72,18.53],[26.87,-1.76]]').replace('world:[160,160]','world:[96,96]')
src=src.replace("assert.equal(isolated,0,'Every native standable point connected');","if(isolated){const bad=[];for(let i=0;i<n;i++)if(safe[i]&&!seen[i])bad.push({index:i,...point(i)});fs.writeFileSync(path.join(root,out,'native-isolated.json'),JSON.stringify(bad,null,2));}assert.equal(isolated,0,'Every native standable point connected');")
(R/'tools/centipede-replica-navigation.cjs').write_text(src,'utf8')
print('Prepared native cave checks')
