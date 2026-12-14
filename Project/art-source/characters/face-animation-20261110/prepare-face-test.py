from pathlib import Path
A=Path('E:/game/Project/art-source/characters/face-animation-20261110');s=(A/'preview-candidate.cjs').read_text()
s=s.replace("['idle','idle',.2],['run-a','run',.08],['run-b','run',.3],['attack-windup','basic_attack_right',.085],['attack-hit','basic_attack_right',.255],['attack-recover','basic_attack_right',.425],['die','die',.8]","['eyes-open','idle',.2],['eyes-closed','idle',.2],['run-eyes-closed','run',.3],['mouth-open','basic_attack_right',.3],['mouth-closed','idle',.2]")
s=s.replace('({facing,animation,time})=>','({facing,animation,time,label})=>').replace('},{facing,animation,time});','},{facing,animation,time,label});')
s=s.replace('s.updateAnimation(0);v.body.setScale',"s.setAnimation(2,'face_blink',true).trackTime=label.includes('eyes-closed')?2.72:0;s.updateAnimation(0);v.body.setScale")
s=s.replace('candidateOnly:true,poses','candidateOnly:true,facialLayers:true,poses').replace("A+'/preview-results.json'","A+'/facial-preview-results.json'").replace("PASS candidate 14 poses","PASS candidate facial states")
(A/'preview-face.cjs').write_text(s,encoding='utf-8')
