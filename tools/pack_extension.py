"""Packt die Browser-Erweiterung für den Download auf der Website:  python tools/pack_extension.py"""
import os, zipfile
HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
src, out = os.path.join(HERE, "extension"), os.path.join(HERE, "docs", "deck-balancer-erweiterung.zip")
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for n in sorted(os.listdir(src)):
        i = zipfile.ZipInfo("deck-balancer-erweiterung/" + n, (2026, 1, 1, 0, 0, 0)); i.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(i, open(os.path.join(src, n), "rb").read())
print(os.path.getsize(out), "Bytes")
