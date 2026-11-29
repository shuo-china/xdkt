from pathlib import Path
import json,shutil
from PIL import Image
R=Path(__file__).resolve().parents[1];REV='woma-forest-natural-integration-20261114';A=R/'art-source/maps'/REV;Q=R/'reports'/REV
read=lambda p:json.loads(p.read_text('utf8'))
def setup():
 assert not (A/'registration.json').exists(),'One-shot construction helper is frozen; use the current individually maintained QA scripts.'
 src=(A/'before/tools/woma-forest-navigation.cjs').read_text('utf8').replace("rev='zuma-individual-hd-tiles-20261113'",f"rev='{REV}'")
 src=src.replace("before/assets/resources/data/maps/woma-temple.json","before/assets/resources/data/maps/woma-forest-temple.json").replace('reg.independentPlacements','reg.props')
 (R/'tools/woma-natural-navigation.cjs').write_text(src,'utf8')
 src=(A/'before/tools/woma-forest-browser.cjs').read_text('utf8').replace("rev='zuma-individual-hd-tiles-20261113'",f"rev='{REV}'").replace('process.env.ZUMA_QA_URL','process.env.WOMA_QA_URL').replace('process.env.ZUMA_BUILD_ROOT','process.env.WOMA_BUILD_ROOT')
 src=src.replace('scene-preview-masonry-final','scene-preview-final-pass')
 (R/'tools/woma-natural-browser.cjs').write_text(src,'utf8')
 src=(R/'tools/woma-forest-preview.cjs').read_text('utf8').replace('zuma-individual-hd-tiles-20261113/scene-preview-masonry-final',REV+'/scene-preview-final-pass')
 (R/'tools/woma-natural-preview.cjs').write_text(src,'utf8')
 src=(R/'tools/woma-forest-build.ps1').read_text('utf8').replace('zuma-individual-hd-tiles-20261113',REV).replace('woma-forest-hd-review','woma-natural-review')
 (R/'tools/woma-natural-build.ps1').write_text(src,'utf8')
 src=(R/'tools/woma-forest-primary.cjs').read_text('utf8').replace('zuma-individual-hd-tiles-20261113',REV)
 (R/'tools/woma-natural-primary.cjs').write_text(src,'utf8')
 print('Prepared separate native, browser, portable and primary checks.')
if __name__=='__main__':setup()
