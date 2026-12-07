#!/usr/bin/env python3
"""Krok 1: vytiahne z slovakia.osm.pbf kandidátov na zaujímavosti + hranice krajov a obcí.
Výstup: candidates.json, regions.geojson, obce.json (WKB hex v pickli)."""
import json, sys, pickle
import osmium
from shapely import wkb as swkb
from shapely.geometry import Point

PBF = sys.argv[1]
OUT = sys.argv[2] if len(sys.argv) > 2 else "."
wkbfab = osmium.geom.WKBFactory()


def classify(t):
    """Vráti zoznam 'hrubých' tried kandidáta podľa OSM tagov (finálna kategória sa určí neskôr)."""
    c = []
    h = t.get("historic")
    if h in ("castle", "fort", "citywalls") or t.get("castle_type"):
        c.append("castle")
    if h in ("manor", "palace") or t.get("building") in ("castle", "manor", "palace"):
        c.append("castle")
    if h == "ruins" and ("hrad" in t.get("name", "").lower() or t.get("ruins") == "castle"):
        c.append("castle")
    if t.get("natural") == "cave_entrance" or t.get("tourism") == "cave" or t.get("show_cave"):
        c.append("cave")
    if t.get("waterway") == "waterfall" or t.get("natural") == "waterfall":
        c.append("waterfall")
    if t.get("tower:type") == "observation" or (t.get("man_made") == "tower" and t.get("tourism") == "viewpoint"):
        c.append("tower")
    if t.get("tourism") == "viewpoint" and "rozhľad" in t.get("name", "").lower():
        c.append("tower")
    if t.get("amenity") == "place_of_worship" or t.get("building") in ("church", "chapel"):
        if t.get("building:material") == "wood" or "dreven" in t.get("name", "").lower() or t.get("wikidata"):
            c.append("church")
    if t.get("museum") == "open_air" or t.get("tourism") == "open_air_museum" or "skanzen" in t.get("name", "").lower():
        c.append("skanzen")
    if t.get("amenity") == "spa" or t.get("leisure") == "resort" or "kúpe" in t.get("name", "").lower():
        if t.get("wikidata") or t.get("place"):
            c.append("spa")
    if h in ("mine", "mine_shaft", "adit", "railway", "aqueduct", "bridge", "kiln", "industrial", "technical_monument",
             "water_mill", "watermill", "dam", "tajch", "tunnel", "furnace", "blast_furnace") or t.get("man_made") in ("adit", "mineshaft", "water_works", "dam") \
            or t.get("heritage:type") == "technical" or (t.get("railway") == "narrow_gauge" and t.get("tourism")):
        c.append("technical")
    if t.get("water") == "reservoir" and t.get("historic"):
        c.append("technical")
    if t.get("tourism") in ("attraction", "museum") and t.get("wikidata"):
        c.append("attraction")
    return c


class H(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.cands = []
        self.regions = []
        self.obce = []

    def _add(self, kind, oid, tags, lon, lat, geom_wkb=None):
        t = {k.k: k.v for k in tags}
        cls = classify(t)
        if not cls or not t.get("name"):
            return
        keep = {k: v for k, v in t.items() if not k.startswith(("source", "note", "fixme", "created_by", "addr:"))}
        self.cands.append({"osm": f"{kind}/{oid}", "lon": round(lon, 6), "lat": round(lat, 6), "cls": cls, "tags": keep,
                           "area_m2": None})

    def node(self, n):
        if len(n.tags) == 0 or "name" not in n.tags:
            return
        self._add("n", n.id, n.tags, n.location.lon, n.location.lat)

    def way(self, w):
        # otvorené línie (napr. vodopád ako čiara); uzavreté riešia areas
        if "name" not in w.tags or w.is_closed():
            return
        try:
            pts = [(nd.lon, nd.lat) for nd in w.nodes if nd.location.valid()]
        except Exception:
            return
        if not pts:
            return
        lon = sum(p[0] for p in pts) / len(pts)
        lat = sum(p[1] for p in pts) / len(pts)
        self._add("w", w.id, w.tags, lon, lat)

    def area(self, a):
        tags = a.tags
        kind = "w" if a.from_way() else "r"
        oid = a.orig_id()
        if tags.get("boundary") == "administrative" and tags.get("admin_level") in ("4", "8"):
            try:
                g = swkb.loads(wkbfab.create_multipolygon(a), hex=True)
            except Exception:
                return
            rec = {"osm": f"{kind}/{oid}", "name": tags.get("name"), "wkb": g.wkb_hex,
                   "ref": tags.get("ref"), "wikidata": tags.get("wikidata")}
            (self.regions if tags.get("admin_level") == "4" else self.obce).append(rec)
            return
        if "name" not in tags:
            return
        t = {k.k: k.v for k in tags}
        if not classify(t):
            return
        try:
            g = swkb.loads(wkbfab.create_multipolygon(a), hex=True)
        except Exception:
            return
        p = g.representative_point()
        self._add(kind, oid, tags, p.x, p.y)
        # area v m2 (približne, stupne -> m pri 48.7°)
        self.cands[-1]["area_m2"] = round(g.area * 111320 * 73500)


h = H()
h.apply_file(PBF, locations=True, idx="flex_mem")
print("candidates", len(h.cands), "regions", len(h.regions), "obce", len(h.obce), file=sys.stderr)
json.dump(h.cands, open(f"{OUT}/candidates.json", "w"), ensure_ascii=False)
pickle.dump({"regions": h.regions, "obce": h.obce}, open(f"{OUT}/admin.pkl", "wb"))
