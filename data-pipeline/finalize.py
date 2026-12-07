#!/usr/bin/env python3
"""Krok 4: finálny výber (tier), kurátorské zoznamy, UNESCO, výzvy, popisy zo sk Wikipédie -> export.json"""
import json, sys, pickle, re, time, math, unicodedata, urllib.request, urllib.parse
from shapely import wkb as swkb
from shapely.geometry import Point, mapping
from shapely.strtree import STRtree

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
UA = "ZaujimavostiSK/0.2 (https://github.com/SimonSL-code/beenSlovensko; hobby travel-tracker data import)"
P = json.load(open(f"{OUT}/places.json"))
E = json.load(open(f"{OUT}/enriched.json"))
UNESCO_WD = E.get("unesco", {})
adm = pickle.load(open(f"{OUT}/admin.pkl", "rb"))
REG_SLUG = {"Bratislavský kraj": (1, "bratislavsky"), "Trnavský kraj": (2, "trnavsky"), "Trenčiansky kraj": (3, "trenciansky"),
            "Nitriansky kraj": (4, "nitriansky"), "Žilinský kraj": (5, "zilinsky"), "Banskobystrický kraj": (6, "banskobystricky"),
            "Prešovský kraj": (7, "presovsky"), "Košický kraj": (8, "kosicky")}
regions = [(r["name"], swkb.loads(r["wkb"], hex=True)) for r in adm["regions"] if r["name"] in REG_SLUG]
obce = [(o["name"], swkb.loads(o["wkb"], hex=True)) for o in pickle.load(open(f"{OUT}/obce.pkl", "rb")) if o["name"] and o["level"] == "8"]
otree = STRtree([g for _, g in obce])


def where(lon, lat):
    p = Point(lon, lat)
    kraj = next((n for n, g in regions if g.contains(p)), None)
    if not kraj:  # tesne pri hranici -> najbližší kraj
        kraj = min(regions, key=lambda r: r[1].distance(p))[0]
    obec = next((obce[i][0] for i in otree.query(p) if obce[i][1].contains(p)), None)
    return kraj, obec


def http(url, data=None, accept="application/json"):
    for a in range(6):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": accept})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception as e:
            print("retry", a, e, file=sys.stderr)
            time.sleep(4 * (a + 1))
    raise RuntimeError(url)


def sparql(q):
    return http("https://query.wikidata.org/sparql", urllib.parse.urlencode({"query": q, "format": "json"}).encode(),
                "application/sparql-results+json")["results"]["bindings"]


def norm(s):
    s = unicodedata.normalize("NFKD", (s or "").lower())
    return re.sub(r"[^a-z0-9]+", "", "".join(ch for ch in s if not unicodedata.combining(ch)))


def km(lon1, lat1, lon2, lat2):
    return math.hypot((lon1 - lon2) * 73.5, (lat1 - lat2) * 111.32)


# ---------------------------------------------------------------- opravy automatického výberu
for p in P:
    p["name"] = re.sub(r"\s*\((chránené územie|prírodná pamiatka|národná prírodná pamiatka|jaskyňa)\)$", "", p["name"]).strip()
    p["name"] = p["name"][0].upper() + p["name"][1:] if p["name"] else p["name"]
    if p["cat"] == "skanzeny" and re.search(r"železnic", p["name"], re.I):
        p["cat"] = "technicke"
    if norm(p["name"]) in ("kezmarskyzamok", "kezmarskyhrad"):
        p["cat"], p["name"] = "hrady", "Kežmarský hrad"
    if norm(p["name"]) == "zladiera":
        p["name"] = "Jaskyňa Zlá diera"
P = [p for p in P if not re.match(r"^[A-ZÁČĎÉÍĽĹŇÓÔŔŠŤÚÝŽ][a-záäčďéíľĺňóôŕšťúýž]+ a park|, ", p["name"]) or p["sitelinks"] >= 3]
P = [p for p in P if p["cat"] not in ("unesco", "kupele")]  # nahradí kurátorský zoznam

SHOW_CAVES = ["Dobšinská ľadová jaskyňa", "Domica", "Ochtinská aragonitová jaskyňa", "Gombasecká jaskyňa", "Jasovská jaskyňa",
              "Belianska jaskyňa", "Driny", "Važecká jaskyňa", "Krásnohorská jaskyňa", "Demänovská jaskyňa slobody",
              "Demänovská ľadová jaskyňa", "Harmanecká jaskyňa", "Bystrianska jaskyňa", "Brestovská jaskyňa",
              "Jaskyňa mŕtvych netopierov", "Jaskyňa Zlá diera", "Bojnická hradná jaskyňa"]
SHOW_N = {norm(n) for n in SHOW_CAVES}

TH = {"hrady": 3, "zruceniny": 4, "zamky": 5, "drevene_kostoly": 3, "vodopady": 3, "skanzeny": 3, "jaskyne": 6, "rozhladne": 1}
NEED_SK = {"hrady", "zruceniny", "zamky", "drevene_kostoly"}


def tier(p):
    c, s = p["cat"], p["sitelinks"]
    if c == "jaskyne" and norm(p["name"]) in SHOW_N:
        p["show_cave"] = True
        return "main"
    if c == "jaskyne":
        p["show_cave"] = False
    if c == "technicke":
        return None  # len kurátorský zoznam
    if s >= TH.get(c, 99) and (c not in NEED_SK or p.get("sk_article")):
        return "main"
    if s >= 1:
        return "bonus"
    if c == "rozhladne" and re.search(r"rozhľad|vyhliad|veža", p["name"], re.I):
        return "bonus"
    return None


for p in P:
    p["tier"] = tier(p)
P = [p for p in P if p["tier"]]

# ---------------------------------------------------------------- kurátorské zoznamy (geokódované cez Wikidata)
CUR = {
    "kupele": [("Kúpele Piešťany", "Piešťany", 48.59, 17.83), ("Kúpele Trenčianske Teplice", "Trenčianske Teplice", 48.91, 18.17),
               ("Bardejovské Kúpele", "Bardejovské Kúpele", 49.33, 21.27), ("Kúpele Rajecké Teplice", "Rajecké Teplice", 49.13, 18.69),
               ("Kúpele Turčianske Teplice", "Turčianske Teplice", 48.86, 18.86), ("Kúpele Dudince", "Dudince", 48.17, 18.88),
               ("Kúpele Sliač", "Sliač", 48.62, 19.14), ("Kúpele Bojnice", "Bojnice", 48.78, 18.58),
               ("Kúpele Sklené Teplice", "Sklené Teplice", 48.53, 18.87), ("Kúpele Smrdáky", "Smrdáky", 48.75, 17.33),
               ("Kúpele Kováčová", "Kováčová", 48.61, 19.10), ("Kúpele Brusno", "Brusno", 48.79, 19.39),
               ("Kúpele Lúčky", "Lúčky", 49.13, 19.40), ("Kúpele Nimnica", "Nimnica", 49.12, 18.48),
               ("Kúpele Vyšné Ružbachy", "Vyšné Ružbachy", 49.30, 20.56), ("Kúpele Číž", "Číž", 48.32, 20.29),
               ("Kúpele Štós", "Štós", 48.72, 20.78), ("Nový Smokovec", "Nový Smokovec", 49.14, 20.22),
               ("Štrbské Pleso", "Štrbské Pleso", 49.12, 20.06), ("Tatranská Kotlina", "Tatranská Kotlina", 49.22, 20.32)],
    "historicke": [("Banská Bystrica", "Banská Bystrica", 48.736, 19.146), ("Banská Štiavnica", "Banská Štiavnica", 48.449, 18.910),
                   ("Bardejov", "Bardejov", 49.292, 21.276), ("Bratislava – Staré Mesto", "Bratislava", 48.143, 17.108),
                   ("Kežmarok", "Kežmarok", 49.135, 20.431), ("Košice", "Košice", 48.721, 21.258),
                   ("Kremnica", "Kremnica", 48.705, 18.918), ("Levoča", "Levoča", 49.025, 20.588),
                   ("Nitra", "Nitra", 48.316, 18.087), ("Podolínec", "Podolínec", 49.258, 20.531),
                   ("Prešov", "Prešov", 48.997, 21.240), ("Spišská Kapitula", "Spišská Kapitula", 49.000, 20.758),
                   ("Spišská Sobota", "Spišská Sobota", 49.064, 20.317), ("Spišské Podhradie", "Spišské Podhradie", 48.999, 20.751),
                   ("Trenčín", "Trenčín", 48.894, 18.044), ("Trnava", "Trnava", 48.377, 17.588),
                   ("Žilina", "Žilina", 49.223, 18.739), ("Svätý Jur", "Svätý Jur", 48.252, 17.215),
                   ("Vlkolínec", "Vlkolínec", 49.039, 19.279), ("Čičmany", "Čičmany", 48.955, 18.517),
                   ("Špania Dolina", "Špania Dolina", 48.808, 19.135), ("Štiavnické Bane", "Štiavnické Bane", 48.429, 18.860)],
    "technicke": [("Čiernohronská železnica", "Čiernohronská železnica", 48.75, 19.63),
                  ("Vychylovka – lesná úvraťová železnica", "Historická lesná úvraťová železnica", 49.38, 19.06),
                  ("Oravská lesná železnica", "Oravská lesná železnica", 49.39, 19.40),
                  ("Chmarošský viadukt", "Chmarošský viadukt", 48.89, 20.21),
                  ("Vodné dielo Gabčíkovo", "Vodné dielo Gabčíkovo", 47.88, 17.53),
                  ("Tajch Počúvadlo", "Počúvadlo", 48.40, 18.85), ("Tajch Veľká Richňava", "Veľká Richňava", 48.43, 18.94),
                  ("Banské múzeum v prírode", "Banské múzeum v prírode", 48.448, 18.895),
                  ("Mincovňa Kremnica", "Mincovňa Kremnica", 48.705, 18.917),
                  ("Tatranská elektrická železnica", "Tatranské elektrické železnice", 49.14, 20.22),
                  ("Ozubnicová železnica Štrba – Štrbské Pleso", "Ozubnicová železnica Štrba – Štrbské Pleso", 49.09, 20.07),
                  ("Lanovka na Lomnický štít", "Lanová dráha Tatranská Lomnica – Lomnický štít", 49.164, 20.284),
                  ("Lodný mlyn v Kolárove", "Lodný mlyn v Kolárove", 47.91, 17.99),
                  ("Vodný mlyn v Jelke", "Vodný mlyn v Jelke", 48.15, 17.50),
                  ("Opálové bane Dubník", "Opálové bane Dubník", 48.93, 21.45),
                  ("Vysoká pec Mária huta", "Mária huta", 48.73, 20.42),
                  ("Vodárenské múzeum", "Vodárenské múzeum", 48.152, 17.050),
                  ("Most SNP", "Most SNP", 48.138, 17.105)],
    "unesco_ine": [("Gerulata", "Gerulata", 48.051, 17.159), ("Kelemantia", "Kelemantia", 47.746, 18.199),
                   ("Kostol Svätého Ducha v Žehre", "Kostol svätého Ducha (Žehra)", 48.976, 20.796),
                   ("Prales Stužica", "Stužica", 49.07, 22.53), ("Prales Rožok", "Rožok", 48.98, 22.47),
                   ("Prales Havešová", "Havešová", 49.00, 22.33), ("Kyjovský prales", "Kyjovský prales", 48.83, 22.10)],
}
# vyhľadanie kandidátov vo Wikidata podľa sk/en labelu
labels = sorted({lab for v in CUR.values() for _, lab, _, _ in v})
found = {}
for i in range(0, len(labels), 25):
    chunk = labels[i:i + 25]
    vals = " ".join('"%s"@sk' % l.replace('"', '') for l in chunk)
    rows = sparql("""SELECT ?item ?lab ?coord ?sl ?skArt ?skLabel WHERE {
      VALUES ?lab { %s } ?item rdfs:label|skos:altLabel ?lab ; wdt:P625 ?coord ; wikibase:sitelinks ?sl .
      OPTIONAL { ?skArt schema:about ?item ; schema:isPartOf <https://sk.wikipedia.org/> }
      OPTIONAL { ?item rdfs:label ?skLabel FILTER(LANG(?skLabel)="sk") } }""" % vals)
    for b in rows:
        w = b["coord"]["value"]
        lon, lat = map(float, w[w.index("(") + 1:w.index(")")].split())
        found.setdefault(b["lab"]["value"], []).append({"q": b["item"]["value"].rsplit("/", 1)[-1], "lon": lon, "lat": lat,
                                                        "sl": int(b["sl"]["value"]), "sk": b.get("skArt", {}).get("value")})
    time.sleep(1)

have_q = {p["wikidata"] for p in P if p.get("wikidata")}
for cat, items in CUR.items():
    for disp, lab, lat, lon in items:
        cands = [c for c in found.get(lab, []) if km(c["lon"], c["lat"], lon, lat) < 15]
        best = max(cands, key=lambda c: (c["sl"], -km(c["lon"], c["lat"], lon, lat)), default=None)
        if best and best["q"] in have_q:  # už existuje (napr. ako technický objekt z OSM) -> preklopiť
            for p in P:
                if p.get("wikidata") == best["q"]:
                    p.update({"cat": cat, "tier": "main", "name": disp})
            continue
        rec = {"name": disp, "cat": cat, "tier": "main", "lon": best["lon"] if best else lon, "lat": best["lat"] if best else lat,
               "wikidata": best["q"] if best else None, "sitelinks": best["sl"] if best else 0, "sk_article": best["sk"] if best else None,
               "osm": None, "curated": True}
        if cat == "historicke" or cat == "kupele":  # bod do centra podľa nápovedy (Wikidata bod obce býva OK, ale nie vždy)
            if not best or km(best["lon"], best["lat"], lon, lat) > 3:
                rec["lon"], rec["lat"] = lon, lat
        print("CUR", cat, disp, "->", rec["wikidata"], rec["sitelinks"], "sk" if rec["sk_article"] else "-", file=sys.stderr)
        P.append(rec)
        if rec["wikidata"]:
            have_q.add(rec["wikidata"])

# ---------------------------------------------------------------- UNESCO príznak
UNESCO_NAMES = {norm(n) for n in [
    "Spišský hrad", "Banská Štiavnica", "Levoča", "Spišská Kapitula", "Kostol Svätého Ducha v Žehre", "Vlkolínec", "Bardejov",
    "Domica", "Gombasecká jaskyňa", "Jasovská jaskyňa", "Ochtinská aragonitová jaskyňa", "Dobšinská ľadová jaskyňa",
    "Krásnohorská jaskyňa", "Silická ľadnica", "Prales Stužica", "Prales Rožok", "Prales Havešová", "Kyjovský prales",
    "Gerulata", "Kelemantia", "Tajch Počúvadlo", "Tajch Veľká Richňava", "Banské múzeum v prírode", "Štiavnické Bane"]}
UNESCO_CHURCH = ["hervartov", "tvrdosin", "kezmarok", "lestiny", "hronsek", "bodruzal", "ladomirova", "ruskabystra"]
for p in P:
    n = norm(p["name"])
    if n in UNESCO_NAMES or (p.get("wikidata") in UNESCO_WD) or (
            p["cat"] == "drevene_kostoly" and any(k in n for k in UNESCO_CHURCH) and p["tier"] == "main"):
        p["unesco"] = True
    else:
        p["unesco"] = bool(p.get("unesco")) and p["cat"] != "historicke"
    if p["unesco"]:
        p["tier"] = "main"

# ---------------------------------------------------------------- deduplikácia po kurátorských doplnkoch
P.sort(key=lambda p: (p["tier"] != "main", -p["sitelinks"]))
kept, seen_q = [], set()
for p in P:
    if p.get("wikidata") and p["wikidata"] in seen_q:
        continue
    if any(norm(k["name"]) == norm(p["name"]) and km(k["lon"], k["lat"], p["lon"], p["lat"]) < 2 for k in kept):
        continue
    kept.append(p)
    if p.get("wikidata"):
        seen_q.add(p["wikidata"])
P = kept
for p in P:
    p["kraj"], p["obec"] = where(p["lon"], p["lat"])

# ---------------------------------------------------------------- popisy zo sk Wikipédie
titles = {}
for p in P:
    if p.get("sk_article"):
        titles.setdefault(urllib.parse.unquote(p["sk_article"].rsplit("/", 1)[-1]).replace("_", " "), []).append(p)
tl = list(titles)
for i in range(0, len(tl), 20):
    chunk = tl[i:i + 20]
    r = http("https://sk.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
        {"action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1, "exsentences": 3, "exlimit": 20, "redirects": 1,
         "format": "json", "titles": "|".join(chunk)})).get("query", {})
    back = {n["to"]: n["from"] for n in r.get("normalized", []) + r.get("redirects", [])}
    for pg in r.get("pages", {}).values():
        t = pg.get("title")
        t0 = back.get(t, t)
        t0 = back.get(t0, t0)
        ex = re.sub(r"\s+", " ", (pg.get("extract") or "")).strip()
        ex = re.sub(r"\s*\([^()]*\)", "", ex, count=1) if len(ex) > 400 else ex
        for p in titles.get(t0, []) + titles.get(t, []):
            p["description"] = ex[:600]
    time.sleep(0.5)

# ---------------------------------------------------------------- slugy
def slugify(s):
    s = unicodedata.normalize("NFKD", s.lower())
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")[:60]


used = set()
for p in sorted(P, key=lambda p: (p["tier"] != "main", -p["sitelinks"])):
    s = slugify(p["name"])
    if s in used:
        s = slugify(p["name"] + " " + (p.get("obec") or ""))
    k = 2
    base = s
    while s in used:
        s = f"{base}-{k}"; k += 1
    used.add(s)
    p["slug"] = s

# ---------------------------------------------------------------- výzvy
def pick(pred):
    return [p["slug"] for p in P if pred(p)]


POVAZIE = ["strecn", "staryhrad", "budatin", "lietav", "hricov", "sulov", "povazskyhrad", "vrsatec", "lednic", "tematin",
           "beckov", "trenciansky", "cachtic", "branc"]
CHALLENGES = [
    ("unesco", "UNESCO Slovensko", "Všetky lokality svetového dedičstva UNESCO na Slovensku.", "🏛️",
     pick(lambda p: p.get("unesco"))),
    ("spristupnene-jaskyne", "Všetky sprístupnené jaskyne", "Jaskyne otvorené pre verejnosť so sprievodcom.", "🦇",
     pick(lambda p: p["cat"] == "jaskyne" and p.get("show_cave"))),
    ("hrady-povazia", "Hrady Považia", "Hrady a zrúceniny pozdĺž Váhu od Strečna po Čachtice.", "🏰",
     pick(lambda p: p["cat"] in ("hrady", "zruceniny") and p["tier"] == "main" and any(k in norm(p["name"]) for k in POVAZIE))),
    ("drevene-chramy-vychodu", "Drevené chrámy východu", "Drevené kostolíky a cerkvi Prešovského a Košického kraja.", "⛪",
     pick(lambda p: p["cat"] == "drevene_kostoly" and p["tier"] == "main" and p["kraj"] in ("Prešovský kraj", "Košický kraj"))),
    ("kupele", "Kúpeľný turista", "Navštív všetky kúpeľné miesta.", "♨️", pick(lambda p: p["cat"] == "kupele")),
    ("pamiatkove-rezervacie", "Pamiatkové rezervácie", "Historické mestá a obce Slovenska.", "🏘️",
     pick(lambda p: p["cat"] == "historicke")),
]

CATS = [("hrady", "Hrady", "🏰", "#b4372f"), ("zruceniny", "Hradné zrúceniny", "🧱", "#8a5a44"),
        ("zamky", "Zámky a kaštiele", "🏯", "#a3478f"), ("historicke", "Historické mestá", "🏘️", "#c27c0e"),
        ("jaskyne", "Jaskyne", "🦇", "#4b5563"), ("drevene_kostoly", "Drevené kostolíky", "⛪", "#7c4a1e"),
        ("vodopady", "Vodopády", "💧", "#1d73b8"), ("rozhladne", "Rozhľadne", "🗼", "#2f855a"),
        ("kupele", "Kúpele", "♨️", "#0e9aa7"), ("skanzeny", "Skanzeny", "🛖", "#9c6b30"),
        ("technicke", "Technické pamiatky", "⚙️", "#52606d"), ("unesco_ine", "Ďalšie UNESCO lokality", "🌍", "#2563eb")]

reg_out = []
for name, g in regions:
    rid, slug = REG_SLUG[name]
    reg_out.append({"id": rid, "slug": slug, "name": name, "geojson": mapping(g.simplify(0.003, preserve_topology=True))})

places_out = []
for p in P:
    rid = REG_SLUG[p["kraj"]][0]
    sk = p.get("sk_article")
    places_out.append({"slug": p["slug"], "name": p["name"], "category_id": p["cat"], "tier": p["tier"], "region_id": rid,
                       "municipality": p.get("obec"), "lon": round(p["lon"], 6), "lat": round(p["lat"], 6),
                       "description": p.get("description"), "wikipedia_url": sk, "wikidata": p.get("wikidata"),
                       "osm_ref": p.get("osm"), "sitelinks": p["sitelinks"], "unesco": bool(p.get("unesco")),
                       "subtype": "spristupnena" if p.get("show_cave") else None})
json.dump({"regions": reg_out, "categories": [{"id": a, "name": b, "icon": c, "color": d, "sort": i} for i, (a, b, c, d) in enumerate(CATS)],
           "places": places_out,
           "challenges": [{"id": a, "name": b, "description": c, "icon": d, "sort": i, "places": e} for i, (a, b, c, d, e) in enumerate(CHALLENGES)]},
          open(f"{OUT}/export.json", "w"), ensure_ascii=False)
from collections import Counter
print("MAIN", Counter(p["category_id"] for p in places_out if p["tier"] == "main"), file=sys.stderr)
print("BONUS", Counter(p["category_id"] for p in places_out if p["tier"] == "bonus"), file=sys.stderr)
print("CHALLENGES", [(c[0], len(c[4])) for c in CHALLENGES], file=sys.stderr)
print("DESC", sum(1 for p in places_out if p["description"]), "/", len(places_out), file=sys.stderr)
