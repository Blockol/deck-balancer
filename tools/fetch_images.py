"""Lädt jedes Kartenbild genau einmal und speichert es als kleines WebP in docs/img/."""
import io, json, os, threading, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
IMG = os.path.join(HERE, "..", "docs", "img")
MIN_GAP = 0.11      # rund 9 Bilder pro Sekunde
lock, last, bad = threading.Lock(), [0.0], []

def get(cid):
    path = os.path.join(IMG, f"{cid}.webp")
    if os.path.exists(path):
        return
    for attempt in range(3):
        with lock:
            wait = last[0] + MIN_GAP - time.time()
            if wait > 0:
                time.sleep(wait)
            last[0] = time.time()
        try:
            req = urllib.request.Request(f"https://images.ygoprodeck.com/images/cards_small/{cid}.jpg",
                                         headers={"User-Agent": "Mozilla/5.0 (deck-balancer)"})
            with urllib.request.urlopen(req, timeout=30) as r:
                im = Image.open(io.BytesIO(r.read())).convert("RGB")
            im = im.resize((140, round(im.height * 140 / im.width)), Image.LANCZOS)
            im.save(path + ".tmp", "WEBP", quality=62, method=4)
            os.replace(path + ".tmp", path)
            return
        except Exception as e:
            err = e
            time.sleep(3)
    bad.append(cid)
    print("Fehler", cid, err, flush=True)

os.makedirs(IMG, exist_ok=True)
cards = json.load(open(os.path.join(HERE, "cache", "cards_en.json"), encoding="utf8"))["data"]
cards = [c for c in cards if c["frameType"] not in ("token", "skill") and c["id"] < 100000000]
cards.sort(key=lambda c: -c["misc_info"][0]["views"])
with ThreadPoolExecutor(6) as ex:
    for i, _ in enumerate(ex.map(get, [c["id"] for c in cards])):
        if i % 1000 == 0:
            print(i, len(cards), flush=True)
print("fertig, fehlend:", len(bad))
