"""Berechnet Kartenwerte und Deckwerte und schreibt die Daten der Website nach docs/data/."""
import bisect, collections, json, math, os, re, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE, OUT = os.path.join(HERE, "cache"), os.path.join(HERE, "..", "docs", "data")
load = lambda n: json.load(open(os.path.join(CACHE, n), encoding="utf8"))

EXTRA = ("fusion", "synchro", "xyz", "link")
FORMATS = ["Tournament Meta Decks", "Non-Meta Decks", "Fun/Casual Decks", "Structure Decks",
           "Anime Decks", "Goat Format Decks", "Edison Format Decks", "Genesys Decks"]
BAN = {"Forbidden": 0, "Limited": 1, "Semi-Limited": 2}

raw = [c for c in load("cards_en.json")["data"]
       if c["frameType"] not in ("token", "skill") and c["id"] < 100000000]
de = {c["id"]: c for c in load("cards_de.json")["data"]}
raw.sort(key=lambda c: c["id"])
idx = {}
for i, c in enumerate(raw):
    for im in c["card_images"]:
        idx.setdefault(im["id"], i)
for i, c in enumerate(raw):
    idx[c["id"]] = i

# ------------------------------------------------------------------ Karten
def has(p, t):
    return re.search(p, t, re.I) is not None

FLOOD = (r"neither player can|both players cannot|your opponent cannot (special summon|activate|add)"
         r"|negate the effects of all|negate all (other )?(effect|trap|spell|face-up)"
         r"|(spell|trap|monster)[^.]{0,40} effects? cannot be activated"
         r"|cannot special summon monsters?, also your opponent|players can only (special )?summon"
         r"|any card sent to the gy is banished|each player can only")

def analyse(c):
    m, t, f = c["misc_info"][0], c["desc"], c["frameType"]
    year = int((m.get("tcg_date") or m.get("ocg_date") or "2026")[:4])
    normal = f in ("normal", "normal_pendulum")
    if normal:
        t = c.get("pend_desc") or ""
    s = {
        "search": has(r"add (1|2|up to|that|any|\")[^.]{0,120} from your (deck|deck or gy|gy or deck)[^.]{0,40}to your hand|from your deck to your hand", t),
        "sp_deck": has(r"special summon[^.]{0,140} from your (hand, deck|deck|hand or deck|hand and/or deck|extra deck|hand, deck, or gy|deck or)", t),
        "sp_self": has(r"special summon this card|you can (also )?special summon this card \(from your hand", t),
        "sp_any": has(r"special summon", t),
        "negate": has(r"negate (that|the) (effect|activation|summon)|negate its effects?|negate the activation", t),
        "quick": has(r"\(quick effect\)", t),
        "removal": has(r"(destroy|banish|return)[^.]{0,60}(cards?|monsters?)[^.]{0,40}(opponent|field)", t),
        "wipe": has(r"destroy all", t),
        "draw": has(r"draw (2|3|1|cards)", t),
        "dump": has(r"send[^.]{0,80}from your (deck|hand or deck|deck or extra deck)[^.]{0,30}to the gy", t),
        "gy": has(r"\bgy\b|graveyard", t),
        "burn": has(r"inflict[^.]{0,60}damage", t),
        "defend": has(r"cannot (declare an )?attack|negate the attack|cannot be destroyed by battle|take no (battle )?damage", t),
        "atkup": has(r"gains? [^.]{0,40}atk|direct(ly)? attack|attack directly", t),
        "fuse": f != "fusion" and has(r"fusion summon", t),
        "flood": has(FLOOD, t),
        "handtrap": f not in ("spell", "trap") and has(
            r"(discard this card|send this card from your hand to the gy|reveal this card in your hand|this card (is )?in your hand)", t)
            and has(r"your opponent (activates|special summons|controls|adds)|when a card or effect is activated|during either player's|if your opponent|opponent's turn|quick effect", t)
            and has(r"\(quick effect\)|during either player's", t),
    }
    # Komplexität: Textmenge, Anzahl der Effekte, Reaktionen im Gegnerzug, Sonderregeln
    clauses = len(re.findall(r"●|you can (?!only)|\bif this card\b|\bwhen \b|\bduring \b", t, re.I))
    cx = (min(len(t), 900) / 100 * 0.75 + min(clauses, 8) * 0.35 + s["quick"] * 0.8
          + has(r"you can only use (1|each|this)", t) * 0.4 + ("pendulum" in f) * 1.5
          + ("link" in f) * 0.5 + ("xyz" in f or "synchro" in f) * 0.3)
    # Stärke: offizielle Genesys-Punkte, Turnierhäufigkeit (später) und Effektarten
    gp = m.get("genesys_points", 0) or 0
    pw = (s["search"] * 1.5 + s["sp_deck"] * 1.8 + s["sp_self"] * 0.8 + s["negate"] * 1.1 + s["quick"] * 1.0
          + s["draw"] * 0.4 + s["dump"] * 0.9 + s["wipe"] * 0.5 + s["removal"] * 0.4 + s["handtrap"] * 1.0
          + s["flood"] * 0.6 + max(0, year - 2002) * 0.085 + 2.2 * math.sqrt(gp / 100)
          + ((c.get("banlist_info") or {}).get("ban_tcg") in ("Forbidden", "Limited")) * 1.2)
    if normal:
        pw = min((c.get("atk") or 0) / 2500, 1) * 0.6
        cx = 0.2 + ("pendulum" in f) * 2
    return s, cx, pw, year, gp

info = [analyse(c) for c in raw]

# ------------------------------------------------------------------- Decks
def ids(x):
    try:
        return [int(v) for v in json.loads(x or "[]")]
    except (ValueError, TypeError):
        return []

decks, seen = [], set()
for d in sorted(load("decks.json"), key=lambda d: -d["deck_views"]):
    main, extra, lost = collections.Counter(), collections.Counter(), 0
    for cid in ids(d["main_deck"]) + ids(d["extra_deck"]):
        i = idx.get(cid)
        if i is None:
            lost += 1
        else:
            (extra if any(e in raw[i]["frameType"] for e in EXTRA) else main)[i] += 1
    n, x = sum(main.values()), sum(extra.values())
    if lost or not 40 <= n <= 60 or x > 15 or max(main.values()) > 3 or max(extra.values() or [0]) > 3 or len(main) < 13:
        continue
    key = (tuple(sorted(main.items())), tuple(sorted(extra.items())))
    if key in seen or d["format"] not in FORMATS:
        continue
    seen.add(key)
    decks.append((d, main, extra))

# Turnierhäufigkeit fließt in die Kartenstärke ein
meta, nmeta = collections.Counter(), 0
for d, main, extra in decks:
    if d["format"] == FORMATS[0]:
        nmeta += 1
        meta.update(set(main) | set(extra))
cx = [i[1] for i in info]
pw = [i[2] + min(3.0, 9 * math.sqrt(meta[k] / max(1, nmeta))) * 0.7 for k, i in enumerate(info)]

# Extra-Deck zählt zusammen höchstens wie 12 Main-Deck-Karten. Gleiche Formel wie rate() in engine.js.
def deck_raw(v, main, extra):
    n, x = sum(main.values()), sum(extra.values())
    a = sum(v[i] * k for i, k in main.items()) / n
    b = sum(v[i] * k for i, k in extra.items()) / x if x else 0
    return (a * 40 + b * 12 * x / 15) / 52

rc = [deck_raw(cx, m, e) for _, m, e in decks]
rp = [deck_raw(pw, m, e) for _, m, e in decks]

# Rohwerte über Perzentile auf eine Skala bringen; Formate gleich gewichtet
def scale(values, lo, hi, steps):
    groups = collections.defaultdict(list)
    for (d, _, _), v in zip(decks, values):
        groups[d["format"]].append(v)
    w = sorted((v, 1 / len(g)) for g in groups.values() for v in g)
    total, cuts, acc, k = sum(x for _, x in w), [w[0][0]], 0, 1
    for v, x in w:
        acc += x
        while k < steps and acc >= total * k / steps:
            cuts.append(v); k += 1
    cuts.append(w[-1][0])
    return [round(c, 4) for c in cuts]

def apply(cuts, v, lo, hi):
    n = len(cuts) - 1
    j = min(max(bisect.bisect_right(cuts, v) - 1, 0), n - 1)
    f = (v - cuts[j]) / ((cuts[j + 1] - cuts[j]) or 1)
    return lo + (hi - lo) * min(max(j + f, 0), n) / n

cc, pc = scale(rc, 1, 5, 20), scale(rp, 0, 100, 20)

# -------------------------------------------------------------- Ausgabe
FLAGS = ["search", "sp_deck", "sp_self", "negate", "quick", "removal", "wipe", "draw", "dump", "gy",
         "burn", "defend", "atkup", "flood", "handtrap", "sp_any", "fuse"]
FRAMES = sorted({c["frameType"] for c in raw})
RACES = sorted({c["race"] for c in raw})
ATTR = ["", "DARK", "LIGHT", "EARTH", "WATER", "FIRE", "WIND", "DIVINE"]
ARCH = sorted({c.get("archetype") or "" for c in raw})
ai = {a: i for i, a in enumerate(ARCH)}
cards, texts = [], []
for i, c in enumerate(raw):
    s, _, _, year, gp = info[i]
    b = c.get("banlist_info") or {}
    ban = [BAN.get(b.get(k), 3) for k in ("ban_tcg", "ban_ocg", "ban_goat")]
    tl = c.get("typeline") or []
    g = de.get(c["id"])
    cards.append([c["id"], c["name"], g["name"] if g and g["name"] != c["name"] else 0,
                  FRAMES.index(c["frameType"]), RACES.index(c["race"]), ATTR.index(c.get("attribute") or ""),
                  c.get("linkval") or c.get("level") or 0, c.get("atk", -1), c.get("def") if c.get("def") is not None else -1,
                  ai[c.get("archetype") or ""], year, gp, round(cx[i], 2), round(pw[i], 2),
                  sum(1 << k for k, f in enumerate(FLAGS) if s[f]) | (("Tuner" in tl) << 17),
                  ban[0] | ban[1] << 2 | ban[2] << 4 | (("konami_id" in c["misc_info"][0]) << 6)])
    texts.append((g or c)["desc"].replace("\r", ""))
# Welche Karten und Themen nennt ein Kartentext in Anführungszeichen? (für Synergien)
byname = {c["name"]: i for i, c in enumerate(raw)}
rel, rela = [], []
for i, c in enumerate(raw):
    q = set(re.findall(r'"([^"]{3,60})"', c["desc"])) - {c["name"]}
    rel.append(sorted(byname[x] for x in q if x in byname))
    rela.append(sorted(ai[x] for x in q if x in ai))
# Welche Typen und Eigenschaften setzt ein Kartentext voraus? Welche Karten suchen oder belohnen eine Zauber-/Fallenart?
MRACE = [r for r in RACES if r and any(r == c["race"] for c in raw if c["frameType"] not in ("spell", "trap"))]
KINDS = {"equip": "Equip (?:Spell|Card)", "field": "Field Spell", "cspell": "Continuous Spell", "ctrap": "Continuous Trap", "quick": "Quick-Play Spell", "counter": "Counter Trap"}
txr, txa, aid, bad = {}, {}, {k: [] for k in KINDS}, []
for i, c in enumerate(raw):
    if c["frameType"].startswith("normal"):
        continue
    t = re.sub(r'"[^"]*"|\([^)]*\)', " ", c["desc"])
    u = re.sub(r"(non[- ]|treated as (a |an )?|becomes? (a |an )?)[A-Z][\w-]+( [Bb]east| Serpent)?", " ", t)
    rs = [RACES.index(r) for r in sorted(MRACE, key=len, reverse=True) if (n := re.subn(rf"(?<![\w-]){r}(?=[ ,]|-Type)(?! Serpent|-Warrior)", " ", u)) and n[1] and (u := n[0])]
    at = [k for k, a in enumerate(ATTR) if a and re.search(rf"\b{a}\b", u)]
    if rs: txr[i] = rs
    if at: txa[i] = at
    for k, w in KINDS.items():
        if re.search(rf"(add|set|equip|activate|place|send|reveal)\b[^.]*{w}s?\b[^.]*(your (hand and/or |hand, |hand or )?(deck|gy|graveyard))|for each [^.]*{w}", t, re.I) \
                and not re.search(rf"^(If an? (Xyz|Fusion|Synchro|Ritual|Link)|Your opponent)|(destroy|negate)[^.]{{0,30}}all {w}", t):
            aid[k].append(i)
    if c["race"] == "Equip" and re.search(r"[Ee]quip[^.]*(opponent's (monster|side)|your opponent controls)|opponent's monster; equip|(equipped monster|this card) cannot attack|equipped monster loses|is decreased|effects are (also )?negated|Downgrade|become 100\b|same name", t) \
            and not re.search(r"battles (an|your) opponent's monster", t):
        bad.append(i)
    if c["race"] == "Equip" and re.search(r"equip (only )?(this card )?to[^.]*(\"|Level|Fusion|Synchro|Xyz|Link|Ritual|Normal|Spirit|Gemini|equipped with)|with an ATK of|(Fusion|Ritual) Monster in your GY", c["desc"], re.I):
        bad.append(i)  # nur für bestimmte Karten
# Deutscher Name je Thema: der Wortanfang, den die meisten Karten des Themas gemeinsam haben und sonst kaum eine („pinguin“, „maschinenwesen“)
def stems(deutsch):
    low, by = [x.lower() for x in deutsch], {}
    for i, c in enumerate(raw):
        if c.get("archetype") and low[i]: by.setdefault(c["archetype"], []).append(i)
    skip = re.compile(r"^(beschworen|gefahr|anlauf|sechs|sagenhaft|flink|heroisch|markiert|kubisch|nordisch|runisch|priesterlich|vulkanisch|befall|wappe|majestätisch|niederträchtig|verpuppt|herold)$")
    res = [""] * len(ARCH)
    for a, l in by.items():
        if len(l) < 4: continue
        cnt = {}
        for i in l:
            s = low[i]
            for x in {s[m.start():e] for m in re.finditer(r"(?<![a-zäöüß])[a-zäöüß]", s) for e in range(m.start() + 5, min(len(s), m.start() + 24) + 1)}: cnt[x] = cnt.get(x, 0) + 1
        for x, n in sorted(cnt.items(), key=lambda y: (-len(y[0]), -y[1])):
            if n < len(l) * .3 or not re.search(r"[a-zäöüß]$", x): continue
            n = sum(x in low[i] for i in l)                     # auch mitten im Wort: Kaiserpinguin
            if n < len(l) * .6 or n < sum(x in s for s in low) * .7: continue
            x = re.sub(r"(?<=[a-zäöüß]{5})(es|er|en|e|s|n)$", "", re.sub(r"^((der|die|das|des) )+|( [a-zäöüß]{1,3})+$", "", x))
            if len(x) >= 5 and not skip.match(x) and a.lower() not in x: res[ARCH.index(a)] = x
            break
    return res
out = []
for k, (d, main, extra) in enumerate(decks):
    flat = lambda q: [v for i, n in q.items() for v in (i, n)]
    out.append([d["deckNum"], d["deck_name"].strip()[:70], (d["username"] or "")[:30], FORMATS.index(d["format"]),
                d["deck_views"], flat(main), flat(extra), d["pretty_url"]])
def dump(name, o):
    with open(os.path.join(OUT, name), "w", encoding="utf8") as f:
        json.dump(o, f, ensure_ascii=False, separators=(",", ":"))
    print(name, os.path.getsize(os.path.join(OUT, name)) // 1024, "KB")
os.makedirs(OUT, exist_ok=True)
dump("cards.json", {"date": datetime.date.today().isoformat(), "flags": FLAGS + ["tuner"], "frames": FRAMES,
                    "races": RACES, "attr": ATTR, "arch": ARCH, "archde": stems([(de.get(c["id"]) or {}).get("name", "") for c in raw]), "cxCuts": cc, "pwCuts": pc, "cards": cards,
                    "rel": rel, "rela": rela, "txr": txr, "txa": txa, "aid": aid, "special": sorted(set(bad)),
                    "alts": [v for k, i in idx.items() if k != raw[i]["id"] for v in (k, i)]})
dump("texts.json", texts)
dump("decks.json", {"formats": FORMATS, "decks": out})

# ------------------------------------------------------------- Kontrolle
print(len(cards), "Karten,", len(decks), "Decks")
g = collections.defaultdict(list)
for (d, _, _), a, b in zip(decks, rc, rp):
    g[d["format"]].append((apply(cc, a, 1, 5), apply(pc, b, 0, 100)))
for f in FORMATS:
    v = g[f]
    if v:
        q = lambda j, p: sorted(x[j] for x in v)[int(len(v) * p)]
        print(f"{f:24}{len(v):5}  Komplexität {q(0,.1):.1f}/{q(0,.5):.1f}/{q(0,.9):.1f}  Stärke {q(1,.1):.0f}/{q(1,.5):.0f}/{q(1,.9):.0f}")
