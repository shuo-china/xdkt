"""Render the gameplay comparison captured by taptap-growth-comparison.cjs."""
import html
import json
import math
import statistics
import sys
from pathlib import Path

directory = Path(sys.argv[1])
old, new = json.loads((directory / "release-comparison.json").read_text(encoding="utf-8"))
accounts_path = directory / f"campaigns-{new['release']}.jsonl"
accounts = [json.loads(line) for line in accounts_path.read_text(encoding="utf-8").splitlines()]
if len(accounts) != 960:
    raise ValueError("Incomplete 960-account sample for the compared release")
before_rules = json.loads((directory / "before-economy-config.json").read_text(encoding="utf-8"))["enhancement"]
parts = []


def num(value):
    return format(value, ",.4f").rstrip("0").rstrip(".") if isinstance(value, (int, float)) else value


def pct(value):
    return num(value * 100) + "%"


def change(previous, current):
    if previous is None:
        return f"新增 · {current}"
    return str(current) if previous == current else f"{previous} → {current}"


def table(headers, rows):
    def cells(values, tag):
        return "".join(f"<{tag}>{html.escape(str(value))}</{tag}>" for value in values)

    return '<div class="scroll"><table><thead><tr>' + cells(headers, "th") + "</tr></thead><tbody>" + "".join(
        "<tr>" + cells(row, "td") + "</tr>" for row in rows
    ) + "</tbody></table></div>"


def heading(value):
    parts.append("<h2>" + html.escape(value) + "</h2>")


def note(value):
    parts.append("<p>" + html.escape(value) + "</p>")


def detail(title, content):
    parts.append(f"<details><summary>{html.escape(title)}</summary>{content}</details>")


def monster_rows(build):
    rows = {}
    for field in build["maps"]:
        for monster in field["rows"]:
            key = (field["id"], monster["kind"])
            if key in rows:
                raise ValueError(f"Multiple distinct rules for {key}; report needs a per-spawn comparison")
            rows[key] = (field["name"], monster)
    return rows


old_monsters = monster_rows(old)
new_monsters = monster_rows(new)
current_quote = new["examples"]["木剑"]
assert all(rates == current_quote for rates in new["examples"].values() if rates is not None)
gold_step = current_quote[1]["gold"] - current_quote[0]["gold"]
diamond_step = current_quote[1]["diamonds"] - current_quote[0]["diamonds"]

note(f"对照采用 2026 年 11 月 30 日 04:11（北京时间）生成的 TapTap「掉落调整」上传包。"
     f"ZIP SHA-256 为 55832a5ae8a850d070be255d1f3cbdbc1f57550036ff3a1a351ce16b8461155c，"
     f"主游戏脚本与留档 H5 {old['release']} 的 SHA-256 相同，2,957 个编译资源 JSON／JS 也逐文件一致。新版为本地 H5 {new['release']}。")
heading("强化费用与成功率")
weapon_only = "attackMaxPerLevel" in current_quote[0]
subject = "所有武器" if weapon_only else "所有装备"
gain = (f"每提升一级，武器攻击上限增加 {num(current_quote[0]['attackMaxPerLevel'])} 点。"
        if weapon_only else f"每次成功增加原始基础属性的 {num(current_quote[0]['growth']/100)}%。")
note(f"{subject}共用同一报价。+1 为 {num(current_quote[0]['gold'])} 金币、0 钻石，"
     f"此后目标每升一级，单次报价固定增加 {num(gold_step)} 金币和 {diamond_step} 钻石。"
     f"{gain}"
     "失败扣除本次费用并降一级。旧装备历史抵扣按存档余额使用。")


def price(q):
    return f"{num(q['gold'])} 金 / {num(q['diamonds'])} 钻 / {pct(q['chance'])}"


def previous_weapon_price(current_level):
    r = before_rules
    high = r["highLevel"]
    base = next(row["gold"] for row in r["baseCosts"] if row["tier"] == "天龙" and row["kind"] == "weapon")
    target = current_level + 1
    offset, unit = r["goldGrowthOffset"], r["goldRoundingUnit"]
    gold = math.ceil(base * (offset + current_level)**2 / (offset**2 * unit)) * unit
    diamonds = math.ceil(base * max(0, target-r["yuanbaoFreeTargetLevels"])**2 / r["yuanbaoGoldScale"])
    i = target - high["firstCostTarget"]
    if i >= 0:
        j = min(i, len(high["extraGold"])-1)
        delta = i - j
        gold += high["extraGold"][j] + high["extraGoldGrowth"]*delta + high["extraGoldCoefficient"]*delta**2
        diamonds += high["extraDiamonds"][j] + high["extraDiamondGrowth"]*delta + high["extraDiamondCoefficient"]*delta**2
    i = target - high["firstTargetLevel"]
    chance = max(.5, r["successBaseWeight"]/(r["successBaseWeight"]+current_level*r["successLevelWeight"]))
    if i >= 0:
        chance = high["successChanceBps"][min(i, len(high["successChanceBps"])-1)] / 10000
    return dict(gold=gold, diamonds=diamonds, chance=chance)


parts.append(table(["目标等级", "TapTap 木剑", "TapTap 王者之刃", "改前本地天龙武器", "新版全部装备"],
    [(f"+{i+1}", price(old["examples"]["木剑"][i]), price(old["examples"]["王者之刃"][i]),
      price(previous_weapon_price(i)), price(q)) for i, q in enumerate(current_quote)]))

heading("新号养成复测")
note("用实际掉落、买卖、费用、带装和强化结算模拟，战斗与跑图耗时取近似。每日常规路线刷普通怪且主动打首领，"
     "从零开始，不领礼包，死亡走免费回城。标注为 90 天以上表示样本中不到一半达到目标。")


def day_to_earn(group, event):
    value = statistics.median(row["first"].get(event, math.inf)/row["dayHours"] for row in group)
    return num(value) if value <= 90 else "90 天以上"


def median_day(group, day, slots):
    gear = statistics.median(row["daily"][str(day)][slots] for row in group)
    vip = statistics.median(row["daily"][str(day)]["vip"] for row in group)
    return f"{num(gear)} 件 / VIP{num(vip)}"


simulation = []
for hours, route, label in [(4, "balanced", "常规"), (4.5, "balanced", "常规"), (5, "balanced", "常规"),
                            (4.5, "enhance", "集中养主武器"), (4.5, "auto", "低干预挂机")]:
    group = [row for row in accounts if row["dayHours"] == hours and row["route"] == route]
    simulation.append([hours, label, len(group), median_day(group, 15, "king"), median_day(group, 25, "dragon"), median_day(group, 35, "dragon"),
                       day_to_earn(group, "plus10"), day_to_earn(group, "plus15")])
parts.append(table(["日均小时", "路线", "账号数", "第 15 天王者或更高", "第 25 天天龙", "第 35 天天龙",
                    "首次主武器 +10 的中位天数", "首次主武器 +15 的中位天数"], simulation))

heading("怪物血量、持续秒伤和单杀爆率")
note("左为 04:11 TapTap 包，右为本地新版。持续秒伤按平均单击伤害除以 Battle 逻辑帧取整后的出手间隔计算。"
     "这是无防御、持续贴身的基础秒伤。装备爆率按一次有效击杀至少掉一件计算，含独立补充档，未加 VIP 与爆率词条。")
summary_rows = []
for key in new_monsters.keys() | old_monsters.keys():
    field, a = old_monsters.get(key, (None, None))
    new_field, b = new_monsters.get(key, (None, None))
    if not b:
        summary_rows.append([field, a["name"], "已下线", "", "", "", "", "", ""])
        continue

    def paired(formatter):
        return change(formatter(a) if a else None, formatter(b))

    def rng(low, high):
        return num(low) if low == high else f"{num(low)}–{num(high)}"

    def gold(m):
        return rng(m["reward"]["goldMin"], m["reward"]["goldMax"])

    def diamonds(m):
        r = m["reward"]
        return rng(r["yuanbaoMin"], r["yuanbaoMax"]) + " × " + pct(r.get("yuanbaoChanceBps", 10000)/10000)

    def rarity(m):
        return " / ".join(pct(m["tierOdds"].get(t, 0)) for t in ("王者", "天龙"))

    summary_rows.append([new_field, b["name"] + ("（首领）" if b["isBoss"] else ""), paired(lambda m: num(m["hp"])),
        paired(lambda m: rng(*m["atk"])), paired(lambda m: num(round(m["dps"], 2))), paired(lambda m: pct(m["any"])),
        paired(rarity), paired(gold), paired(diamonds)])
order = {field["name"]: i for i, field in enumerate(new["maps"])}
summary_rows.sort(key=lambda r: (order.get(r[0], 99), "（首领）" in r[1], r[1]))
parts.append(table(["地图", "怪物", "血量", "单击攻击", "基础秒伤", "至少一件装备", "王者 / 天龙（各档至少一件）",
                    "金币", "钻石数量 × 概率"], summary_rows))
old_items = {i["id"]: i for i in old["equip"]}
new_items = {i["id"]: i for i in new["equip"]}
for key, (field, b) in new_monsters.items():
    a = old_monsters.get(key, (None, None))[1]
    old_odds = a["oddsByItem"] if a else {}
    new_odds = b["oddsByItem"]
    ids = sorted(old_odds.keys() | new_odds.keys(),
                 key=lambda i: ((new_items.get(i) or old_items[i])["level"], (new_items.get(i) or old_items[i])["name"]))
    detail(field + " · " + b["name"] + "的逐件爆率", table(["装备", "品阶", "TapTap", "新版"],
           [((new_items.get(i) or old_items[i])["name"], (new_items.get(i) or old_items[i])["tier"],
             pct(old_odds.get(i, 0)) if a else "未上线", pct(new_odds.get(i, 0))) for i in ids]))

heading("其他数值改动")
note("TapTap 版武器可出随机词条。新版全身掉落装备都可出词条，普通怪 0／1／2／3 条为 55%／34%／10%／1%，"
     "首领为 35%／43%／19%／3%。类别依部位加权，幅度依部位和品阶决定。")
old_e, new_e = old["economy"], new["economy"]
parts.append(table(["VIP", "升级钻石", "累计钻石", "攻速加成", "对怪增伤", "装备爆率加成"],
    [[b["level"], change(a["yuanbao"], b["yuanbao"]), change(a["cumulativeYuanbao"], b["cumulativeYuanbao"]),
      *[change(pct(a[k]/10000), pct(b[k]/10000)) for k in ("attackSpeedBonusBps", "monsterDamageBonusBps", "equipmentDropBonusBps")]]
     for a, b in zip(old_e["membership"], new_e["membership"])]))
parts.append(table(["血石", "升级金币", "升级钻石", "每秒回复"],
    [[b["tier"], change(num(a["gold"]), num(b["gold"])), change(num(a["yuanbao"]), num(b["yuanbao"])),
      change(num(a["hpRegenMilli"]/1000), num(b["hpRegenMilli"]/1000))]
     for a, b in zip(old_e["bloodstones"], new_e["bloodstones"])]))
old_skills = {(skill["skillId"], skill["toLevel"]): skill for skill in old_e["skills"]}
skills = []
for skill in new_e["skills"]:
    prior = old_skills.get((skill["skillId"], skill["toLevel"]))
    cols = [k for k in ("requiredCharacterLevel", "gold", "yuanbao", "triggerChanceBps", "damageMultiplierBps", "cooldownMs")
            if not prior or prior.get(k) != skill.get(k)]
    if cols:
        skills.append([skill["name"], skill["toLevel"], *[change((prior or {}).get(k) or 0, skill.get(k) or 0) for k in
                      ("requiredCharacterLevel", "gold", "yuanbao", "triggerChanceBps", "damageMultiplierBps", "cooldownMs")]])
if skills:
    detail("变更过的技能数值", table(["技能", "等级", "学习人物等级", "金币", "钻石", "触发\u2031", "伤害\u2031", "冷却毫秒"], skills))
old_costs = {row["id"]: row["cost"] for row in old_e["world"]}
fare_rows = []
for row in new_e["world"]:
    a, b = old_costs.get(row["id"]), row["cost"]
    if a != b:
        fare_rows.append([row["name"], change(a["amount"] if a else None, b["amount"]),
                          change(a.get("yuanbao", 0) if a else None, b.get("yuanbao", 0))])
detail("世界地图传送改价", table(["入口", "金币", "钻石"], fare_rows))

old_by_name = {i["name"]: i for i in old["equip"]}
recycle = []
equipment = []
for b in new["equip"]:
    a = old_items.get(b["id"]) or old_by_name.get(b["name"])
    if a and a["price"] != b["price"]:
        recycle.append([b["name"], b["tier"], change(num(a["price"]["gold"]), num(b["price"]["gold"])),
                        change(a["price"]["yuanbao"], b["price"]["yuanbao"]),
                        change(a["price"].get("shopGold", "—"), b["price"].get("shopGold", "—"))])
    if not a or any(a.get(k) != b.get(k) for k in ("level", "attack", "attributes")):
        def attrs(item):
            return json.dumps(item.get("attributes", {}), ensure_ascii=False, separators=(",", ":"))
        equipment.append([b["name"], change(a["level"] if a else None,b["level"]),
                          change(a.get("attack") if a else None,b.get("attack","—")),change(attrs(a) if a else None,attrs(b))])
detail("装备回收与商店改价", table(["装备", "品阶", "回收金币", "回收钻石", "商店金币"], recycle))
if equipment:
    detail("装备底值与穿戴等级变化", table(["装备", "穿戴等级", "攻击区间", "附加底值字段"], equipment))

style = """
body{max-width:1250px;margin:auto;padding:24px;background:#faf9f4;color:#1d2923;font:16px/1.55 system-ui,"Microsoft YaHei",sans-serif}
p{max-width:95ch;overflow-wrap:anywhere}h1,h2,summary{color:#174a3a}h2{margin-top:2em}summary{cursor:pointer;font-weight:600;padding:9px 0}
details{border-bottom:1px solid #d5ddd4}.scroll{overflow:auto}table{border-collapse:collapse;margin:8px 0 18px;min-width:65%}
th,td{border-bottom:1px solid #d5ddd4;text-align:left;padding:6px 10px;white-space:nowrap;font-variant-numeric:tabular-nums}
th{background:#e6ede4}
"""
document = ("<!doctype html><html lang='zh-CN'><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            "<title>小刀开天 · TapTap 数值对照</title><style>" + style + "</style><main><h1>小刀开天 · TapTap 数值对照</h1>"
            + "".join(parts) + "</main></html>")
(directory / "TapTap凌晨版与当前数值对照.html").write_text(document, encoding="utf-8")
print(f"Compared {len(old_monsters)} old and {len(new_monsters)} new monster rows with {len(accounts)} simulations")

