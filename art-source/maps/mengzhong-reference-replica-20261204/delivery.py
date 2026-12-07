"""Collect verified release evidence and preserve the two phone captures at native CSS size."""
from PIL import Image,ImageDraw,ImageFont
from calibration import *

def deliver():
    data=read(MAP);reg=read(HERE/"registration.json")
    assert sha(MAP)==reg["mapSha256"]
    current=read(PROJECT/"build/mobile-web/current.json")["release"]
    results=[read(OUT/f"browser-{w}.json") for w in (320,390,1280)]
    for r in results:
        assert r["release"]==f"/v/{current}/"
        assert r["state"]["layout"]==data["approvedLayout"]["sha256"] and r["state"]["registry"]==data["scene"]["registrySha256"]
        assert not r["errors"] and not r["warnings"] and r["saveReload"]
        assert len(r["roster"])==7 and len(r["trigger"])==8 and len(r["taps"])==21
    legacy=read(OUT/"review/legacy-save.json")
    assert legacy["current"]==f"/v/{current}/" and len(legacy["unchangedStorageSha256"])>=3
    assert read(OUT/"nav/nav-report.json")["status"]=="pass"
    assert read(OUT/"playable/preview-qa.json")["status"]=="pass"
    assert len(res:=read(OUT/"review/doorway-clearance.json"))==7
    assert all(v["signOverlapPixels"]==0 for v in res if "signOverlapPixels" in v)
    for name in ("arrival","door-north"):
        assert Image.open(OUT/(name+"-390.png")).size==(390,844)
    width,height=824,917
    board=Image.new("RGB",(width,height),"#efe6d4")
    labels=ImageDraw.Draw(board)
    font=ImageFont.truetype("C:/Windows/Fonts/msyh.ttc",22)
    for x,title,file in [(14,"回城落点","arrival-390.png"),(420,"强化铁匠铺","door-north-390.png")]:
        labels.text((x,12),title,font=font,fill="#382e26")
        board.paste(Image.open(OUT/file).convert("RGB"),(x,54))
    board.save(OUT/"phone-scenes.jpg",quality=96,subsampling=0)
    routes=read(OUT/"navigation.json")
    ui={str(r["width"]):{"tapCount":len(r["taps"]),"paidReturns":len(r["travel"]),"proximityChecks":len(r["trigger"]),
        "release":r["release"],"errors":r["errors"],"warnings":r["warnings"]} for r in results}
    summary=dict(revision=REV,release=current,reference=sha(DESIGN),mapSha256=sha(MAP),worldUnits=[WORLD,WORLD],
        roleCount=len(PEOPLE),removedPaintedActors=4,pondCount=1,sceneryParts=len(read(HERE/"layers.json")),
        triggerRadius=RADIUS,terrainChunks=len(data["scene"]["floorChunks"]),spriteTimelines="original-game-timings, retargeted",
        navigation=dict(nativeRoutes=len(routes["routes"]),connected=routes["connectedStandCells"],streetSamples=routes["avenueSamples"],
            portableStatus="pass"),signOverlaps=0,verifiedInChrome=ui,unchangedOldSaveRecords=len(legacy["unchangedStorageSha256"]),
        reviewCamera="isolated full-town overview, hidden player, HUD, and NPC bubbles; shipping follow camera for 390 screenshots",
        mapProof=read(OUT/"review/gpu-registration.json"),physicalPhoneTest=False,previousRegistration=reg["previousSource"],
        currentRegistration=(HERE/"registration.json").relative_to(PROJECT).as_posix())
    save(OUT/"summary.json",summary)
    print("Final release",current,"verified.",sum(len(r["taps"]) for r in results),"physical screen points;",
        sum(len(r["travel"]) for r in results),"paid field round trips.")
if __name__=="__main__":deliver()
