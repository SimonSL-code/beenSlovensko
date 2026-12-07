#!/usr/bin/env python3
"""Krok 3: kategorizácia, deduplikácia, kraj/obec, skóre známosti -> places.json"""
import json, sys, pickle, re, unicodedata, math
from shapely import wkb as swkb
from shapely.geometry import Point
from shapely.strtree import STRtree

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
E = json.load(open(f"{OUT}/enriched.json"))
WD, cands, extra = E["wd"], E["cands"], E["extra"]
UNESCO = E.get("unesco", {})
adm = pickle.load(open(f"{OUT}/admin.pkl", "rb"))

regions = [(r["name"], swkb.loads(r["wkb"], hex=True)) for r in adm["regions"] if r["name"] and "kraj" in r["name"]]
obce = [(o["name"], swkb.loads(o["wkb"], hex=True)) for o in pickle.load(open(f"{OUT}/obce.pkl", "rb")) if o["name"] and o["level"] == "8"]
otree = STRtree([g for _, g in obce])


def where(lon, lat):
    p = Point(lon, lat)
    kraj = next((n for n, g in regions if g.contains(p)), None)
    obec = None
    for i in otree.query(p):
        if obce[i][1].contains(p):
            obec = obce[i][0]
            break
    return kraj, obec


def norm(s):
    s = unicodedata.normalize("NFKD", (s or "").lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    s = re.sub(r"\b(hrad|zamok|kastiel|zrucanina|zrucaniny|jaskyna|vodopad|rozhladna|kostol|dreveny|hradu)\b", "", s)
    return re.sub(r"[^a-z0-9]+", "", s)


def dist_km(a, b):
    dx = (a["lon"] - b["lon"]) * 73.5
    dy = (a["lat"] - b["lat"]) * 111.32
    return math.hypot(dx, dy)


# ---- kategorizácia ---------------------------------------------------------
RUIN_P31 = {"Q17715832", "Q109607", "Q1785071"}  # zrúcanina hradu, ruiny, ?
CHATEAU_P31 = {"Q751876", "Q879050", "Q16560", "Q1802963"}  # zámok, kaštieľ, palác, kaštieľ (mansion)
CASTLE_P31 = {"Q23413", "Q57821", "Q1785071", "Q91122", "Q12518"}
CAVE_P31 = {"Q35509", "Q2232001", "Q1149405"}
SHOWCAVE_P31 = {"Q2232001"}
WOOD = "Q287"


def categorize(c, wd):
    t = c["tags"]
    name = (wd.get("sk_label") if wd else None) or t.get("name", "")
    nl = name.lower()
    cls = set(c["cls"])
    p31 = set(wd.get("p31", [])) if wd else set()
    if t.get("historic") == "citywalls" and not p31 & CASTLE_P31:
        return None
    if "castle" in cls or p31 & (CASTLE_P31 | CHATEAU_P31 | RUIN_P31) or c.get("wd_class") == "castle":
        ruined = (t.get("ruins") in ("yes", "castle") or t.get("historic") == "ruins" or "ruins" in t.get("castle_type", "")
                  or bool(p31 & RUIN_P31) or "zrúcanin" in nl or "zrúcanin" in ((wd or {}).get("sk_desc") or ""))
        chateau = (t.get("castle_type") in ("palace", "manor", "stately", "chateau") or t.get("historic") in ("manor", "palace")
                   or bool(p31 & CHATEAU_P31) or nl.startswith(("zámok", "kaštieľ", "kaštiel", "letohrádok", "kúria")))
        if nl.startswith("hrad") and not nl.startswith("hradn"):
            chateau = False
        if ruined:
            return "zruceniny"
        if chateau:
            return "zamky"
        return "hrady"
    if "cave" in cls or p31 & CAVE_P31 or c.get("wd_class") == "cave":
        return "jaskyne"
    if "waterfall" in cls or c.get("wd_class") == "waterfall":
        return "vodopady"
    if "tower" in cls or c.get("wd_class") == "tower":
        return "rozhladne"
    if "skanzen" in cls or c.get("wd_class") == "skanzen" or "Q756102" in p31:
        return "skanzeny"
    if "church" in cls or c.get("wd_class") == "church":
        if (wd and WOOD in wd.get("material", [])) or t.get("building:material") == "wood" or "dreven" in nl:
            return "drevene_kostoly"
    if c.get("wd_class") == "spa" or "Q4946461" in p31:
        return "kupele"
    if "technical" in cls:
        return "technicke"
    if c.get("wd_class") == "unesco":
        return "unesco"
    return None


places = []
for c in cands + extra:
    q = (c["tags"].get("wikidata") or "").split(";")[0].strip() or None
    wd = WD.get(q) if q else None
    cat = categorize(c, wd)
    if not cat:
        continue
    name = (wd or {}).get("sk_label") or c["tags"].get("name:sk") or c["tags"].get("name")
    if not name:
        continue
    t = c["tags"]
    show = (t.get("show_cave") == "yes" or t.get("tourism") == "attraction"
            or bool(set((wd or {}).get("p31", [])) & SHOWCAVE_P31) or bool(t.get("opening_hours")) or t.get("fee") == "yes")
    places.append({
        "name": name, "cat": cat, "lon": c["lon"], "lat": c["lat"], "osm": c["osm"], "wikidata": q,
        "sitelinks": (wd or {}).get("sitelinks", 0), "sk_article": (wd or {}).get("sk_article"),
        "sk_desc": (wd or {}).get("sk_desc"), "p31": (wd or {}).get("p31_labels", []),
        "unesco": bool(q and (q in UNESCO or "Q9259" in (wd or {}).get("heritage", []))),
        "show_cave": bool(show) if cat == "jaskyne" else None,
        "area_m2": c.get("area_m2"), "osm_tags": {k: t[k] for k in t if k in (
            "historic", "castle_type", "ruins", "natural", "show_cave", "tourism", "ele", "heritage", "website",
            "opening_hours", "fee", "access", "museum", "building", "building:material", "tower:type")},
    })

# ---- deduplikácia ------------------------------------------------------------
places.sort(key=lambda p: (p["wikidata"] is None, -(p["sitelinks"] or 0), p["osm"] is None, -(p["area_m2"] or 0)))
kept = []
by_q = {}
for p in places:
    if p["wikidata"] and p["wikidata"] in by_q:
        k = by_q[p["wikidata"]]
        if k["osm"] is None and p["osm"]:  # uprednostni OSM polohu
            k["lon"], k["lat"], k["osm"] = p["lon"], p["lat"], p["osm"]
        k["dupes"] = k.get("dupes", 0) + 1
        continue
    nn = norm(p["name"])
    dup = None
    for k in kept:
        if k["cat"] == p["cat"] or {k["cat"], p["cat"]} <= {"hrady", "zruceniny", "zamky"}:
            if nn and norm(k["name"]) == nn and dist_km(k, p) < 2.0:
                dup = k
                break
    if dup:
        dup["dupes"] = dup.get("dupes", 0) + 1
        if p["wikidata"] and not dup["wikidata"]:
            dup["wikidata"] = p["wikidata"]
        continue
    kept.append(p)
    if p["wikidata"]:
        by_q[p["wikidata"]] = p

for p in kept:
    p["kraj"], p["obec"] = where(p["lon"], p["lat"])
kept = [p for p in kept if p["kraj"]]  # mimo SR preč
json.dump(kept, open(f"{OUT}/places.json", "w"), ensure_ascii=False, indent=0)
from collections import Counter
print(Counter(p["cat"] for p in kept), file=sys.stderr)
# doplnok do select_places.py: lepšie názvy + hrad vs. zámok podľa názvu sk článku
import re, urllib.parse
def art_title(p):
    a = p.get("sk_article")
    return urllib.parse.unquote(a.rsplit("/", 1)[-1]).replace("_", " ") if a else None
for p in kept:
    t = art_title(p)
    base = t or p["name"]
    m = re.match(r"^(.*) \((hrad|zámok|kaštieľ|jaskyňa|vodopád|rozhľadňa|kostol|skanzen)[^)]*\)$", base)
    if m:
        base = m.group(1)
        if m.group(2) == "hrad" and p["cat"] in ("hrady", "zruceniny"):
            base = "Hrad " + base
    elif p["cat"] in ("hrady", "zruceniny") and not re.search(r"hrad|zámo|kaštie|zrúcan|pevnos|bašta|kláštor|hrádok|sídlo|kúria", base, re.I):
        base = "Hrad " + base
    p["name"] = base
    if p["cat"] == "zamky" and re.search(r"hrad(?!n)", base, re.I) and not re.match(r"(zámok|kaštieľ)", base, re.I):
        p["cat"] = "hrady"
json.dump(kept, open(f"{OUT}/places.json", "w"), ensure_ascii=False, indent=0)

# vyhoď nehradné objekty (paláce, veže, banky...) z hradných kategórií
JUNK = re.compile(r'veža|cesta|kolégium|banka|palác|radnica|meruš|opevnenie kostola|kaplnka|brána|hradby', re.I)
CASTLEISH = re.compile(r'hrad|zámok|kaštieľ|zrúcan|pevnos', re.I)
kept = [p for p in kept if not (p['cat'] in ('hrady', 'zruceniny', 'zamky') and JUNK.search(p['name']) and not any(CASTLEISH.search(l) for l in p.get('p31', [])))]
kept = [p for p in kept if not (p['cat'] in ('hrady', 'zruceniny', 'zamky') and p.get('p31') and all(l in ('palác', 'budova', 'mestský palác', 'národná kultúrna pamiatka') for l in p['p31']))]
json.dump(kept, open(f'{OUT}/places.json', 'w'), ensure_ascii=False, indent=0)
