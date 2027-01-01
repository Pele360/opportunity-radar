#!/usr/bin/env python3
"""Make vectors.json: results LibreOffice calculates in the Sanadium Excel feasibility model for made-up inputs.

  python3 make_vectors.py <folder with "Saudi Feasibility Model.xlsx" and layout.json> <recalc.py of the xlsx skill>

The workbook is a paid product and is not in this repo, so this runs locally; CI only runs test.mjs on the saved results.
"""
import json, os, random, subprocess, sys, tempfile
from openpyxl import load_workbook

SRC, RECALC = sys.argv[1:3]
K = json.load(open(os.path.join(SRC, "layout.json")))
HERE = os.path.dirname(os.path.abspath(__file__))


def ramp(a, b):
    return [a + (b - a) * m / 11 for m in range(12)]


def kiosk():  # the example on the page
    return dict(lines=[[3000, 16, 5], [900, 18, 8], [0, 0, 0]], setup=[[250000, 5]], cont=.1, preop=30000, staffMonth=18000,
                otherYear=12500 * 12, ramp=ramp(.4, 1), volG=[.03] * 4, priceG=[.02] * 4, costG=[.03] * 4, disc=.12, zakat=.025, wc=.03)


def rnd(seed):
    r = random.Random(seed)
    lines = []
    for _ in range(r.randint(1, 6)):
        p = round(r.uniform(5, 900), 2)
        lines.append([r.randint(5, 2500), p, round(p * r.uniform(.1, .9), 2)])
    rev = sum(u * p for u, p, _ in lines)
    return dict(lines=lines, setup=[[r.randint(1000, int(rev * 4) + 2000), r.randint(1, 8)] for _ in range(r.randint(1, 8))],
                cont=round(r.uniform(0, .3), 3), preop=r.randint(0, int(rev)), staffMonth=round(rev * r.uniform(.05, .35), 2),
                otherYear=round(rev * 12 * r.uniform(.03, .3), 2), ramp=ramp(round(r.uniform(0, .8), 2), round(r.uniform(.4, 1.1), 2)),
                volG=[round(r.uniform(-.1, .2), 3) for _ in range(4)], priceG=[round(r.uniform(-.05, .08), 3) for _ in range(4)],
                costG=[round(r.uniform(-.03, .1), 3) for _ in range(4)], disc=round(r.uniform(.03, .25), 3),
                zakat=r.choice([0, .025, .2]), wc=round(r.uniform(0, .2), 3))


def run(d):
    wb = load_workbook(os.path.join(SRC, "Saudi Feasibility Model.xlsx")); ws = wb["Inputs"]
    put = lambda a, v: ws.__setitem__(a, v)
    for q, r in enumerate(range(K["V"][0], K["V"][1] + 1)):
        for c, v in zip("CDE", d["lines"][q] if q < len(d["lines"]) else (0, 0, 0)): put(f"{c}{r}", v)
    for q, r in enumerate(range(K["C"][0], K["C"][1] + 1)):
        cost, life = d["setup"][q] if q < len(d["setup"]) else (0, 5)
        put(f"C{r}", 1); put(f"D{r}", cost); put(f"E{r}", life)
    for q, r in enumerate(range(K["S"][0], K["S"][1] + 1)): put(f"C{r}", int(q == 0)); put(f"D{r}", d["staffMonth"] if q == 0 else 0)
    for q, r in enumerate(range(K["O"][0], K["O"][1] + 1)): put(f"C{r}", d["otherYear"] if q == 0 else 0)
    for c, v in zip("CDEFGHIJKLMN", d["ramp"]): put(f"{c}{K['RAMP']}", v)
    for key, name in (("vol", "volG"), ("price", "priceG"), ("infl", "costG")):
        for c, v in zip("DEFG", d[name]): put(f"{c}{K['G'][key]}", v)
    for key in ("disc", "zakat", "wc", "cont", "preop"): put("C" + K["I"][key], d[key])
    path = os.path.join(tempfile.mkdtemp(), "t.xlsx"); wb.save(path)
    out = json.loads(subprocess.run([sys.executable, RECALC, path, "90"], capture_output=True, text=True).stdout)
    assert out.get("status") == "success", out
    v = load_workbook(path, data_only=True); su = v["Summary"]
    res = {}
    for scn, col in (("Downside", "C"), ("Base", "D"), ("Upside", "E")):
        o = {k: su[f"{col}{K['SU'][k]}"].value for k in ("npv", "irr", "pay", "need", "setup", "r1", "r5", "n1", "n5")}
        o["cum"] = [v[scn][f"{c}{K['ROW']['cum']}"].value for c in "CDEFGH"]
        res[scn.lower()] = {k: ([round(x, 6) for x in w] if isinstance(w, list) else round(w, 9) if isinstance(w, (int, float)) else w) for k, w in o.items()}
    return res


cases = [("page example", kiosk())] + [(f"random {s}", rnd(s)) for s in range(24)]
json.dump([{"name": n, "in": d, "out": run(d)} for n, d in cases], open(os.path.join(HERE, "vectors.json"), "w"), separators=(",", ":"))
print(len(cases), "cases written")
