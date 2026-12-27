"""Docker build step: replace Debian's "fast" Tesseract models with the more accurate "best" ones.

The files are Tesseract's own models (Apache 2.0) as repackaged on the npm registry.
Checksums pin the exact files, so a changed download fails the build.
"""
import gzip
import hashlib
import io
import pathlib
import tarfile
import urllib.request

SHA256 = {
    "ara": "e7d6494e2ef249ee97ad151eb01e0e6ae3aaf429256442ad6af534862a2a8c0f",
    "eng": "5dc5d8d640a212c9d6184921ba103b186f50e0fed9ee716c53e6b312b400d747",
}

target = next(pathlib.Path("/usr/share/tesseract-ocr").glob("*/tessdata"))
for lang, expected in SHA256.items():
    url = f"https://registry.npmjs.org/@tesseract.js-data/{lang}/-/{lang}-1.0.0.tgz"
    with urllib.request.urlopen(url, timeout=120) as r:
        archive = tarfile.open(fileobj=io.BytesIO(r.read()))
    model = gzip.decompress(archive.extractfile(f"package/4.0.0_best_int/{lang}.traineddata.gz").read())
    if hashlib.sha256(model).hexdigest() != expected:
        raise SystemExit(f"Checksum mismatch for the {lang} model")
    (target / f"{lang}.traineddata").write_bytes(model)
    print(f"installed {lang} ({len(model):,} bytes) in {target}")
