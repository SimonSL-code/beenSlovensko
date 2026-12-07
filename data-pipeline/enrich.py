#!/usr/bin/env python3
"""Krok 2: doplní Wikidata (sitelinks, P31, UNESCO, sk článok) ku kandidátom a pridá položky len z Wikidata."""
import json, sys, time, urllib.request, urllib.parse

UA = "ZaujimavostiSK/0.1 (https://github.com/SimonSL-code; data import for a hobby travel-tracker app)"
OUT = sys.argv[1] if len(sys.argv) > 1 else "."
cands = json.load(open(f"{OUT}/candidates.json"))


def http(url, data=None, accept="application/json"):
    for attempt in range(5):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, "Accept": accept})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.loads(r.read())
        except Exception as e:
            print("retry", attempt, e, file=sys.stderr)
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(url)


def sparql(q):
    data = urllib.parse.urlencode({"query": q, "format": "json"}).encode()
    return http("https://query.wikidata.org/sparql", data, "application/sparql-results+json")["results"]["bindings"]


# 1) wikipedia=sk:Title bez wikidata -> dohľadaj QID
missing = {}
for c in cands:
    t = c["tags"]
    if not t.get("wikidata") and t.get("wikipedia", "").startswith(("sk:", "cs:", "hu:", "en:", "pl:", "de:")):
        lang, title = t["wikipedia"].split(":", 1)
        missing.setdefault(lang, {}).setdefault(title, []).append(c)
for lang, titles in missing.items():
    tl = list(titles)
    for i in range(0, len(tl), 50):
        chunk = tl[i:i + 50]
        u = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
            {"action": "query", "prop": "pageprops", "ppprop": "wikibase_item", "redirects": 1, "format": "json",
             "titles": "|".join(chunk)})
        r = http(u)["query"]
        norm = {n["to"]: n["from"] for n in r.get("normalized", [])}
        redir = {n["to"]: n["from"] for n in r.get("redirects", [])}
        for p in r.get("pages", {}).values():
            q = p.get("pageprops", {}).get("wikibase_item")
            if not q:
                continue
            ti = p["title"]
            ti = redir.get(ti, ti)
            ti = norm.get(ti, ti)
            for c in titles.get(ti, []):
                c["tags"]["wikidata"] = q
print("resolved wikipedia->wikidata", sum(1 for l in missing.values() for v in l.values() for c in v if c["tags"].get("wikidata")), file=sys.stderr)

# 2) Wikidata info pre všetky QID
qids = sorted({c["tags"]["wikidata"].split(";")[0].strip() for c in cands if c["tags"].get("wikidata", "").startswith("Q")})
print("qids", len(qids), file=sys.stderr)
WD = {}
Q = """SELECT ?item ?sl ?skLabel ?enLabel ?skArt ?skDesc (GROUP_CONCAT(DISTINCT ?p31;separator="|") AS ?p31s)
 (GROUP_CONCAT(DISTINCT ?p31l;separator="|") AS ?p31ls) (GROUP_CONCAT(DISTINCT ?her;separator="|") AS ?hers)
 (GROUP_CONCAT(DISTINCT ?mat;separator="|") AS ?mats) WHERE {
 VALUES ?item { %s }
 ?item wikibase:sitelinks ?sl .
 OPTIONAL { ?item rdfs:label ?skLabel FILTER(LANG(?skLabel)="sk") }
 OPTIONAL { ?item rdfs:label ?enLabel FILTER(LANG(?enLabel)="en") }
 OPTIONAL { ?item schema:description ?skDesc FILTER(LANG(?skDesc)="sk") }
 OPTIONAL { ?skArt schema:about ?item ; schema:isPartOf <https://sk.wikipedia.org/> }
 OPTIONAL { ?item wdt:P31 ?p31 . OPTIONAL { ?p31 rdfs:label ?p31l FILTER(LANG(?p31l)="sk") } }
 OPTIONAL { ?item wdt:P1435 ?her }
 OPTIONAL { ?item wdt:P186 ?mat }
} GROUP BY ?item ?sl ?skLabel ?enLabel ?skArt ?skDesc"""


def short(u):
    return u.rsplit("/", 1)[-1]


def parse_rows(rows):
    for b in rows:
        q = short(b["item"]["value"])
        WD[q] = {
            "sitelinks": int(b["sl"]["value"]),
            "sk_label": b.get("skLabel", {}).get("value"),
            "en_label": b.get("enLabel", {}).get("value"),
            "sk_desc": b.get("skDesc", {}).get("value"),
            "sk_article": b.get("skArt", {}).get("value"),
            "p31": [short(x) for x in b.get("p31s", {}).get("value", "").split("|") if x],
            "p31_labels": [x for x in b.get("p31ls", {}).get("value", "").split("|") if x],
            "heritage": [short(x) for x in b.get("hers", {}).get("value", "").split("|") if x],
            "material": [short(x) for x in b.get("mats", {}).get("value", "").split("|") if x],
        }


for i in range(0, len(qids), 200):
    chunk = qids[i:i + 200]
    parse_rows(sparql(Q % " ".join("wd:" + q for q in chunk)))
    time.sleep(1)
print("wd items", len(WD), file=sys.stderr)

# 3) položky len z Wikidata (Slovensko, s koordinátmi) pre hlavné triedy
CLASSES = {
    "castle": ["Q23413", "Q751876", "Q16748868", "Q17715832", "Q1785071", "Q879050"],  # hrad, zámok, mestský hrad?, zrúcanina hradu, pevnosť, kaštieľ
    "cave": ["Q35509", "Q2232001"],  # jaskyňa, sprístupnená jaskyňa
    "waterfall": ["Q34038"],
    "tower": ["Q1440300"],  # rozhľadňa
    "church": ["Q1371599", "Q2977"],  # drevený kostol? / kostol filtrované materiálom
    "skanzen": ["Q756102"],  # open-air museum
    "spa": ["Q4946461"],  # spa town
}
extra = []
for cls, roots in CLASSES.items():
    if cls == "church":
        cond = "{ ?item wdt:P31/wdt:P279* wd:Q16970 . ?item wdt:P186 wd:Q287 . }"  # kostol z dreva
    else:
        cond = " UNION ".join("{ ?item wdt:P31/wdt:P279* wd:%s . }" % r for r in roots)
    q = """SELECT DISTINCT ?item ?coord WHERE { %s ?item wdt:P17 wd:Q214 ; wdt:P625 ?coord . }""" % cond
    try:
        rows = sparql(q)
    except Exception as e:
        print("class query failed", cls, e, file=sys.stderr)
        continue
    new = []
    for b in rows:
        qq = short(b["item"]["value"])
        wkt = b["coord"]["value"]  # Point(lon lat)
        lon, lat = map(float, wkt[wkt.index("(") + 1:wkt.index(")")].split())
        new.append((qq, lon, lat))
    print("wd class", cls, len(new), file=sys.stderr)
    todo = [q for q, _, _ in new if q not in WD]
    for i in range(0, len(todo), 200):
        parse_rows(sparql(Q % " ".join("wd:" + q for q in todo[i:i + 200])))
        time.sleep(1)
    for qq, lon, lat in new:
        extra.append({"osm": None, "lon": lon, "lat": lat, "cls": [cls], "tags": {"wikidata": qq}, "wd_class": cls})
    time.sleep(2)

# 4) UNESCO lokality na Slovensku (P1435 = svetové dedičstvo) + ich časti
rows = sparql("""SELECT DISTINCT ?item ?coord ?part WHERE {
  { ?item wdt:P1435 wd:Q9259 . BIND("" AS ?part) } UNION { ?item wdt:P361 ?whs . ?whs wdt:P1435 wd:Q9259 . BIND(STR(?whs) AS ?part) }
  ?item wdt:P17 wd:Q214 ; wdt:P625 ?coord . }""")
todo = [short(b["item"]["value"]) for b in rows if short(b["item"]["value"]) not in WD]
for i in range(0, len(todo), 200):
    parse_rows(sparql(Q % " ".join("wd:" + q for q in todo[i:i + 200])))
unesco = {}
for b in rows:
    qq = short(b["item"]["value"])
    wkt = b["coord"]["value"]
    lon, lat = map(float, wkt[wkt.index("(") + 1:wkt.index(")")].split())
    unesco[qq] = {"lon": lon, "lat": lat, "part_of": short(b["part"]["value"]) if b["part"]["value"] else None}
for qq, v in unesco.items():
    extra.append({"osm": None, "lon": v["lon"], "lat": v["lat"], "cls": ["unesco"], "tags": {"wikidata": qq},
                  "wd_class": "unesco", "unesco_part_of": v["part_of"]})
print("unesco items", len(unesco), file=sys.stderr)

json.dump({"wd": WD, "extra": extra, "cands": cands, "unesco": unesco}, open(f"{OUT}/enriched.json", "w"), ensure_ascii=False)
print("done", file=sys.stderr)
