"""Vor jedem Hochladen ausführen:  python tools/stamp.py
Schreibt eine Versionsnummer in die Website, damit Browser nie alten und neuen Code mischen. Packt auch die Erweiterung."""
import hashlib, json, os, re, runpy
HERE = os.path.dirname(os.path.abspath(__file__)); DOCS = os.path.join(HERE, "..", "docs")
runpy.run_path(os.path.join(HERE, "pack_extension.py"))
mods = ["account.js", "ai.js", "engine.js", "live.js", "plans.js", "wish.js"]
h = hashlib.sha256()
for n in ["app.js", "style.css", *mods, "data/cards.json", "data/decks.json", "data/texts.json"]:
    h.update(open(os.path.join(DOCS, n), "rb").read().replace(b"\r\n", b"\n"))
page = os.path.join(DOCS, "index.html"); s = open(page, encoding="utf8").read()
s = re.sub(r"\n<meta name=\"version\".*?</script>(?=\n)", "", s, flags=re.S)
s = re.sub(r"(style\.css|app\.js)(\?v=\w+)?\"", r'\1"', s)
h.update(s.replace("\r\n", "\n").encode()); v = h.hexdigest()[:10]
imap = json.dumps({"imports": {f"./{m}": f"./{m}?v={v}" for m in mods}})
s = s.replace('<link rel="stylesheet" href="style.css">', f'<meta name="version" content="{v}">\n<script type="importmap">{imap}</script>\n<link rel="stylesheet" href="style.css?v={v}">'.replace("\n<link", "\n<link"))
s = s.replace('src="app.js"', f'src="app.js?v={v}"')
open(page, "w", encoding="utf8", newline="\n").write(s)
json.dump({"version": v}, open(os.path.join(DOCS, "version.json"), "w"))
print("Version", v)
