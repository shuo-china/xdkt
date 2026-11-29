"""Install exactly the two user-approved, edge-filling 512px bracer icons."""
from pathlib import Path
from PIL import Image
import argparse, copy, hashlib, json, shutil

ROOT = Path(__file__).resolve().parents[1]
VERSION = "thunder-bracers-handpaint-512-20261112"
SOURCE = ROOT / "art-source/ui" / VERSION
REPORT = ROOT / "reports" / VERSION
DELIVERY = ROOT.parent / "outputs/bracers-topheroes-clean-20261112"
INDEX = ROOT / "art-source/ui/inventory-redesign-20261110/registration.json"
ACTIVE = ROOT / "art-source/ui/inventory-icons-active.json"
BOUNDS = ROOT / "reports/inventory-redesign-20261110/alpha-bounds.json"
CATALOG = ROOT / "assets/resources/data/backpack-catalog.json"
IDS = [
    "bracelet-thunder-wristguard-8x-20261030",
    "bracelet-strengthened-thunder-wristguard-8x-20261030",
]
EXPECTED = [
    "e88d1f135525abfc962ef54c36625b21b3d9e1559895599252905e87ce265d0e",
    "f170f8f51f21cef0de90699f4f27ab880b4c5730dee752f9d1ac5d98b2eeed35",
]
read = lambda p: json.loads(p.read_text(encoding="utf-8-sig"))
sha = lambda p: hashlib.sha256(p.read_bytes()).hexdigest()
rel = lambda p: p.relative_to(ROOT).as_posix()

def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")

def asset_hashes():
    return {rel(p):sha(p) for p in sorted((ROOT/"assets").rglob("*")) if p.is_file()}

def install():
    assert not SOURCE.exists(), "Revision exists; use verify. Never overwrite the archived originals."
    index, active, bounds, catalog = map(read, (INDEX, ACTIVE, BOUNDS, CATALOG))
    prior_rows = {r["id"]:copy.deepcopy(r) for r in index["receipts"] if r["id"] in IDS}
    assert len(prior_rows) == 2
    guarded = {p:sha(p) for p in (INDEX, ACTIVE, BOUNDS, CATALOG)}
    originals = []
    for number, item_id in enumerate(IDS, 1):
        supplied = DELIVERY/f"hand-painted-512/image-{number+2}-512.png"
        assert sha(supplied) == EXPECTED[number-1], supplied
        row = prior_rows[item_id]
        target = ROOT/row["runtime"]
        assert sha(target) == sha(ROOT/row["master"]) == row["sha256"], item_id
        originals.extend((target, Path(str(target)+".meta")))
    baseline = asset_hashes()
    SOURCE.mkdir(parents=True)
    REPORT.mkdir(parents=True)
    save(SOURCE/"before-assets-sha256.json", baseline)
    for path in [INDEX, ACTIVE, BOUNDS, CATALOG, *originals]:
        dest = SOURCE/"before"/rel(path)
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, dest)
    shutil.copytree(DELIVERY/"inputs", SOURCE/"inputs")
    for file in ["prompts.txt", "quality.json"]:
        shutil.copy2(DELIVERY/"hand-painted-v3"/file, SOURCE/file)
    for file in ["export_512.py"]:
        shutil.copy2(DELIVERY/file, SOURCE/file)
    shutil.copy2(DELIVERY/"hand-painted-512/export-report.json", SOURCE/"export-report.json")
    for path, expected in guarded.items():
        assert sha(path) == expected, f"Shared file changed during preparation: {path}"
    receipts = []
    by_id = {i["id"]:i for i in catalog["items"]}
    for number, item_id in enumerate(IDS, 1):
        row = next(r for r in index["receipts"] if r["id"] == item_id)
        assert sha(ROOT/row["runtime"]) == prior_rows[item_id]["sha256"], item_id
        final = SOURCE/f"image-{number+2}-512.png"
        shutil.copy2(DELIVERY/f"hand-painted-512/image-{number+2}-512.png", final)
        shutil.copy2(DELIVERY/f"hand-painted-v3/image-{number+2}-handpainted.png", SOURCE/f"image-{number+2}-generated.png")
        image = Image.open(final)
        assert image.size == (512, 512) and image.mode == "RGBA"
        box = list(image.getchannel("A").getbbox())
        assert max(box[2]-box[0], box[3]-box[1]) == 512
        drop_scale = row["legacyVisibleExtent"]/512
        row.update(source=rel(final), sourceSha256=sha(final), master=rel(final), output=rel(final),
                   sha256=sha(final), alphaBounds=box, dropIconScale=drop_scale,
                   normalization="approved-thunder-handpaint-edge512-20261112",
                   revisionSource=rel(SOURCE/"registration.json"),
                   previousApprovedReceipt=prior_rows[item_id])
        by_id[item_id]["dropIconScale"] = drop_scale
        bounds[item_id] = [box[0]-256, 256-box[3], box[2]-256, 256-box[1]]
        receipts.append(copy.deepcopy(row))
    registration = {
        "version":VERSION,
        "installationStatus":"installed",
        "runtimeActive":True,
        "authorization":"User explicitly requested replacing only 雷霆护腕 and 强化雷霆护腕 with the hand-painted edge-filling 512x512 images. Other three drafts remain inactive.",
        "generationDuringInstallation":0,
        "approvedDelivery":"../outputs/bracers-topheroes-clean-20261112/hand-painted-512",
        "receipts":receipts,
        "preserved":"Item IDs, stats, order, texture paths, UI transforms, UUIDs and original visual world-drop extent.",
        "catalogChange":"Only dropIconScale for the two replaced icons; legacyVisibleExtent / 512.",
        "previousActive":active,
    }
    save(SOURCE/"registration.json", registration)
    for row in receipts:
        shutil.copy2(ROOT/row["master"], ROOT/row["runtime"])
    save(INDEX, index)
    save(BOUNDS, bounds)
    save(CATALOG, catalog)
    active["thunderBracersOverrideSource"] = rel(SOURCE/"registration.json")
    save(ACTIVE, active)
    verify()

def verify(compiled=False):
    # The user subsequently approved a glove for the ordinary bracer only.
    # Follow the active revision; never ask the old pair receipt to restore it.
    if read(ACTIVE).get("thunderGloveOverrideSource"):
        import runpy
        print("Following active thunder glove revision; strengthened bracer remains preserved.")
        runpy.run_path(str(ROOT/"tools/thunder-glove-approved.py"))["verify"](compiled)
        return
    reg, index, catalog = map(read, (SOURCE/"registration.json", INDEX, CATALOG))
    before_catalog = read(SOURCE/"before"/rel(CATALOG))
    expected_catalog = copy.deepcopy(before_catalog)
    before_rows = {r["id"]:r for r in read(SOURCE/"before"/rel(INDEX))["receipts"]}
    rows = {r["id"]:r for r in index["receipts"]}
    changed_pngs = []
    for number, row in enumerate(reg["receipts"], 1):
        item_id = row["id"]
        assert item_id == IDS[number-1] and rows[item_id] == row
        assert sha(ROOT/row["runtime"]) == sha(ROOT/row["master"]) == EXPECTED[number-1]
        assert sha(ROOT/row["source"]) == row["sourceSha256"]
        image = Image.open(ROOT/row["runtime"])
        assert image.mode == "RGBA" and image.size == (512,512)
        alpha = image.getchannel("A")
        assert alpha.getextrema() == (0,255)
        box = list(alpha.getbbox())
        assert box == row["alphaBounds"] and max(box[2]-box[0],box[3]-box[1]) == 512
        assert abs(512*row["dropIconScale"]-row["legacyVisibleExtent"]) < 1e-9
        assert row["previousApprovedReceipt"] == before_rows[item_id]
        meta = ROOT/(row["runtime"]+".meta")
        assert sha(meta) == sha(SOURCE/"before"/rel(meta)), "Unexpected icon metadata change"
        for item in expected_catalog["items"]:
            if item["id"] == item_id:
                item["dropIconScale"] = row["dropIconScale"]
        if compiled:
            uid = read(meta)["uuid"]
            native = ROOT/f"build/web-desktop/assets/resources/native/{uid[:2]}/{uid}.png"
            assert sha(native) == row["sha256"], native
        changed_pngs.append(row["runtime"])
    assert catalog == expected_catalog, "Unrelated catalog data changed"
    concurrent_icons = [item_id for item_id, row in before_rows.items() if item_id not in IDS and rows[item_id] != row]
    baseline, current = read(SOURCE/"before-assets-sha256.json"), asset_hashes()
    changed = sorted(p for p in baseline.keys()|current.keys() if baseline.get(p) != current.get(p))
    owned = set(changed_pngs+[rel(CATALOG)])
    assert owned.issubset(changed)
    concurrent = [p for p in changed if p not in owned]
    result = {"passed":True,"compiled":compiled,"size":[512,512],"edgeFilling":True,
              "approvedPngBytesExact":True,"catalogIdentityAndStatsUnchanged":True,
              "worldDropExtentPreserved":True,"ownedRuntimeChanges":sorted(owned),
              "otherRuntimeChangesObserved":concurrent,"concurrentIconRegistrations":concurrent_icons,"unchangedAssetCount":sum(baseline.get(p)==h for p,h in current.items())}
    save(REPORT/("compiled-validation.json" if compiled else "validation.json"), result)
    print(json.dumps(result, ensure_ascii=False))

def rollback():
    reg = read(SOURCE/"registration.json")
    index, active, bounds, catalog = map(read, (INDEX, ACTIVE, BOUNDS, CATALOG))
    old_catalog = read(SOURCE/"before"/rel(CATALOG))
    old_bounds = read(SOURCE/"before"/rel(BOUNDS))
    old_items = {i["id"]:i for i in old_catalog["items"]}
    for row in reg["receipts"]:
        item_id = row["id"]
        current = next(r for r in index["receipts"] if r["id"] == item_id)
        assert current == row, f"Newer icon revision detected: {item_id}; do not overwrite it"
        target = ROOT/row["runtime"]
        assert sha(target) == row["sha256"], target
        original = SOURCE/"before"/row["runtime"]
        assert sha(original) == row["previousApprovedReceipt"]["sha256"]
        item = next(i for i in catalog["items"] if i["id"] == item_id)
        assert item["dropIconScale"] == row["dropIconScale"]
        assert bounds[item_id] == [row["alphaBounds"][0]-256,256-row["alphaBounds"][3],row["alphaBounds"][2]-256,256-row["alphaBounds"][1]]
    assert active.get("thunderBracersOverrideSource") == rel(SOURCE/"registration.json")
    for row in reg["receipts"]:
        item_id = row["id"]
        shutil.copy2(SOURCE/"before"/row["runtime"], ROOT/row["runtime"])
        index["receipts"][next(i for i,r in enumerate(index["receipts"]) if r["id"] == item_id)] = copy.deepcopy(row["previousApprovedReceipt"])
        next(i for i in catalog["items"] if i["id"] == item_id)["dropIconScale"] = old_items[item_id]["dropIconScale"]
        bounds[item_id] = old_bounds[item_id]
    del active["thunderBracersOverrideSource"]
    for path, data in [(INDEX,index),(ACTIVE,active),(BOUNDS,bounds),(CATALOG,catalog)]:
        save(path,data)
    reg["installationStatus"] = "withdrawn-by-user"
    reg["runtimeActive"] = False
    reg["withdrawalReason"] = "User said: 先不替换. Restore this task's own runtime changes and preserve the generated drafts."
    save(SOURCE/"registration.json",reg)
    baseline, current = read(SOURCE/"before-assets-sha256.json"), asset_hashes()
    differences = sorted(p for p in baseline.keys()|current.keys() if baseline.get(p) != current.get(p))
    assert not differences, differences
    result = {"withdrawn":True,"allRuntimeAssetsRestoredByteForByte":True,"assetCount":len(baseline),
              "sharedFilesRestoredByteForByte":{rel(p):sha(p)==sha(SOURCE/"before"/rel(p)) for p in (INDEX,ACTIVE,BOUNDS,CATALOG)},
              "generatedDraftsPreserved":True}
    save(REPORT/"withdrawal.json",result)
    print(json.dumps(result,ensure_ascii=False))


if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("action",choices=["install","verify","compiled","rollback"])
    action=p.parse_args().action
    if action == "install": install()
    elif action == "rollback": rollback()
    else: verify(action=="compiled")



