from pathlib import Path
p=Path(__file__).with_name('viewer.js')
s=p.read_text('utf-8')
s=s.replace("document.getElementById('bg').onclick=()=>document.querySelectorAll('.card').forEach(c=>c.classList.toggle('light'))", "document.getElementById('bg').onclick=()=>{document.body.classList.toggle('light');document.querySelectorAll('.card').forEach(c=>c.classList.toggle('light'))}")
p.write_text(s,'utf-8')
