from pathlib import Path
R=Path(__file__).resolve().parents[1];rev='centipede-cave-natural-integration-20261115';previous='centipede-cave-design-replica-20261115';A=R/'art-source/maps'/rev
def setup():
 src=(R/'tools/centipede-replica-navigation.cjs').read_text('utf8').replace(previous,rev).replace('${art}/before/centipede-cave.json','${art}/before/assets/resources/data/maps/centipede-cave.json');(R/'tools/centipede-natural2-navigation.cjs').write_text(src,'utf8')
 src=(R/'tools/centipede-replica-browser.cjs').read_text('utf8').replace(previous,rev).replace('127.0.0.1:9617','127.0.0.1:9631');(R/'tools/centipede-natural2-browser.cjs').write_text(src,'utf8')
 src=(R/'tools/centipede-replica-primary.cjs').read_text('utf8').replace(previous,rev);(R/'tools/centipede-natural2-primary.cjs').write_text(src,'utf8')
 src=(R/'tools/centipede-replica-build.ps1').read_text('utf8').replace(previous,rev).replace('centipede-replica-review','centipede-natural-review');(R/'tools/centipede-natural2-build.ps1').write_text(src,'utf8')
 print('Prepared current native, browser, primary and isolated build checks')
if __name__=='__main__':setup()
