from pathlib import Path
A=Path('E:/game/Project/art-source/characters/face-animation-20261110');p=A/'preview-candidate.cjs';s=p.read_text(encoding='utf-8-sig');needle="await p.goto('http://127.0.0.1:9400/?test=1&outfit=cloth-male-r2-20261028');"
insert="""await p.route('**/0dc12359-f980-4bdc-86c3-93bf1912512c.json',async r=>{const response=await r.fetch(),j=await response.json();function replace(x){if(typeof x==='string'&&x.includes('human.png')&&x.includes('size: 1684'))return fs.readFileSync(A+'/candidate/human.atlas','utf8');if(Array.isArray(x))return x.map(replace);return x}await r.fulfill({json:replace(j)});});
"""
s=s.replace(needle,insert+needle);p.write_text(s,encoding='utf-8')
