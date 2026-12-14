from pathlib import Path
from PIL import Image,ImageDraw
P=Path(__file__).resolve().parents[1]/'art-source/maps/town-ranking-board-20261113/references/axis-guide.png'
im=Image.new('RGB',(1024,1200),'#f5f1e9');d=ImageDraw.Draw(im)
d.polygon([(230,465),(800,116),(800,686),(230,1035)],fill='#ddcbaa',outline='#7b5430',width=8)
for x,y in [(230,465),(800,116)]:d.line([(x,y-40),(x,y+630)],fill='#7a4d25',width=25)
for y in [560,700,840]:d.line([(270,y),(760,y-300)],fill='#945a35',width=10)
d.polygon([(160,430),(800,38),(880,87),(240,479)],fill='#b85837',outline='#683b2a',width=8)
d.line([(110,1110),(910,621)],fill='#bf3333',width=7)
im.save(P)
