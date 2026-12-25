"""Sammelt öffentliche Decks von YGOPRODeck (gedrosselt) nach tools/cache/decks.json."""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "cache", "decks.json")
URL = "https://ygoprodeck.com/api/decks/getDecks.php?"
FORMATS = ["Tournament Meta Decks", "Non-Meta Decks", "Fun/Casual Decks", "Structure Decks",
           "Anime Decks", "Goat Format Decks", "Edison Format Decks", "Genesys Decks"]
PAGES = 5           # je Format und Sortierung, 20 Decks pro Seite
GAP = 1.0           # Sekunden zwischen Anfragen; der Server sperrt nach etwa 180 schnellen Anfragen
KEEP = ("deck_name", "username", "main_deck", "extra_deck", "side_deck", "deck_views",
        "deckNum", "pretty_url", "format", "submit_date", "deck_excerpt")

def get(fmt, sort, page):
    q = {"offset": page * 20, "limit": 20, "format": fmt}
    if sort:
        q["sort"] = sort
    url = URL + urllib.parse.urlencode(q, quote_via=urllib.parse.quote)
    while True:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (deck-balancer)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.load(r)
            return d if isinstance(d, list) else []
        except urllib.error.HTTPError as e:
            if e.code != 429:
                print("Fehler", fmt, page, e, flush=True)
                return []
            wait = int(e.headers.get("Retry-After") or 1800) + 10
            print("Server bittet um Pause:", wait, "s", flush=True)
            time.sleep(wait)
        except Exception as e:
            print("Fehler", fmt, page, e, flush=True)
            return []

def main():
    if len(sys.argv) > 1:       # optional: erst so viele Sekunden warten
        time.sleep(int(sys.argv[1]))
    decks = {}
    if os.path.exists(OUT):
        decks = {d["deckNum"]: d for d in json.load(open(OUT, encoding="utf8"))}
    empty = set()
    for page in range(PAGES):
        for sort in ("Deck Views", None):
            for fmt in FORMATS:
                if (fmt, sort) in empty:
                    continue
                res = get(fmt, sort, page)
                if len(res) < 20:
                    empty.add((fmt, sort))
                for d in res:
                    decks[d["deckNum"]] = {k: d.get(k) for k in KEEP}
                time.sleep(GAP)
        with open(OUT + ".tmp", "w", encoding="utf8") as f:
            json.dump(list(decks.values()), f, ensure_ascii=False)
        os.replace(OUT + ".tmp", OUT)
        print("Seite", page + 1, "von", PAGES, "-", len(decks), "Decks", flush=True)

main()
