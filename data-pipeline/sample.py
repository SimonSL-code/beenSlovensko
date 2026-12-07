import json, sys
P = json.load(open(sys.argv[1]))
SHOW = ["Belianska", "Bystrianska", "Demänovská jaskyňa slobody", "Demänovská ľadová", "Dobšinská ľadová", "Domica",
        "Driny", "Gombasecká", "Harmanecká", "Jasovská", "Ochtinská aragonitová", "Važecká", "Jaskyňa mŕtvych netopierov",
        "Zlá diera", "Brestovská", "Krásnohorská", "Jaskyňa Zlá diera", "Bojnická hradná", "Šarkanova diera", "Jaskyňa Domica"]
def tier(p):
    c, s = p["cat"], p["sitelinks"]
    if c == "jaskyne":
        if any(n.lower() in p["name"].lower() for n in SHOW) or s >= 6: return "MAIN"
        return "bonus" if s >= 1 else "-"
    th = {"hrady": 3, "zruceniny": 3, "zamky": 5}.get(c, 3)
    if s >= th and p.get("sk_article"): return "MAIN"
    return "bonus" if s >= 1 else "-"
mode = sys.argv[2]
if mode == "region":
    for cat in sys.argv[4].split(","):
        xs = sorted([p for p in P if p["kraj"] == sys.argv[3] and p["cat"] == cat], key=lambda p: -p["sitelinks"])
        print(f"## {cat}: MAIN {sum(tier(p)=='MAIN' for p in xs)}, bonus {sum(tier(p)=='bonus' for p in xs)}, vyradené {sum(tier(p)=='-' for p in xs)}")
        for p in xs:
            tr = tier(p)
            if tr != "-":
                print(f"{tr}|{p['sitelinks']}|{p['name']}|{p.get('obec')}{'|UNESCO' if p.get('unesco') else ''}")
elif mode == "showcaves":
    for p in sorted([p for p in P if p["cat"] == "jaskyne" and tier(p) == "MAIN"], key=lambda p: -p["sitelinks"]):
        print(f"{p['sitelinks']}|{p['name']}|{p.get('obec')}|{p['kraj'][:6]}|{'show' if p.get('show_cave') else ''}")
elif mode == "counts":
    from collections import Counter
    c = Counter((p["cat"], tier(p)) for p in P)
    for cat in sorted({k for k, _ in c}): print(cat, c[(cat, "MAIN")], c[(cat, "bonus")], c[(cat, "-")])
