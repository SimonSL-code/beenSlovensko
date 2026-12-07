#!/usr/bin/env python3
"""Prehľad: rozdelenie sitelinks po kategóriách + ukážka pre kraj."""
import json, sys
from collections import Counter, defaultdict

P = json.load(open(sys.argv[1]))
print("== počty podľa kategórie a prahu sitelinks (>=0/1/3/5/8/12) ==")
for cat in sorted({p["cat"] for p in P}):
    xs = [p["sitelinks"] for p in P if p["cat"] == cat]
    print(cat, len(xs), [sum(1 for x in xs if x >= t) for t in (0, 1, 3, 5, 8, 12)])
print("== podľa kraja (sitelinks>=3) ==")
c = Counter((p["kraj"], p["cat"]) for p in P if p["sitelinks"] >= 3)
for k in sorted({k for k, _ in c}):
    print(k, {cat: n for (kk, cat), n in sorted(c.items()) if kk == k})
kraj = sys.argv[2] if len(sys.argv) > 2 else "Prešovský kraj"
cats = (sys.argv[3] if len(sys.argv) > 3 else "hrady,zruceniny,zamky,jaskyne").split(",")
for cat in cats:
    print(f"\n== {kraj} / {cat} ==")
    xs = sorted([p for p in P if p["kraj"] == kraj and p["cat"] == cat], key=lambda p: -p["sitelinks"])
    for p in xs:
        print("\t".join(str(v) for v in (p["sitelinks"], p["name"], p.get("obec"), "sk" if p.get("sk_article") else "-",
                                          "SHOW" if p.get("show_cave") else "", "UNESCO" if p.get("unesco") else "",
                                          p.get("dupes", 0), p["wikidata"], p["osm"], p.get("sk_desc") or "")))
