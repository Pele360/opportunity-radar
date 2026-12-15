# Throwaway probe (agent/ocr-probe branch only): which tesseract settings read the scanned Arabic fixture fully?
import io, subprocess, sys, pymupdf
from PIL import Image
sys.path.insert(0, "src")
WORDS = ["تقرير", "المبيعات", "الرياض", "1,250,000", "Revenue"]
doc = pymupdf.open("tests/fixtures/scanned_ar.pdf")
for dpi in (300, 400):
    pix = doc[0].get_pixmap(dpi=dpi)
    Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(f"/tmp/p{dpi}.png")
def run(img, extra, tessdata=None):
    cmd = ["tesseract", img, "stdout", "-l", "ara+eng"] + extra
    if tessdata: cmd += ["--tessdata-dir", tessdata]
    out = subprocess.run(cmd, capture_output=True, text=True).stdout
    return out
cases = [("300 psm3", "/tmp/p300.png", [], None), ("300 psm4", "/tmp/p300.png", ["--psm", "4"], None),
         ("300 psm6", "/tmp/p300.png", ["--psm", "6"], None), ("400 psm3", "/tmp/p400.png", [], None),
         ("300 psm3 best", "/tmp/p300.png", [], "/tmp/best"), ("300 psm4 best", "/tmp/p300.png", ["--psm", "4"], "/tmp/best"),
         ("300 psm3 oem1", "/tmp/p300.png", ["--oem", "1"], None)]
for name, img, extra, td in cases:
    out = run(img, extra, td)
    missing = [w for w in WORDS if w not in out]
    print(f"== {name}: missing={missing}\n{out.strip()[:300]}\n")
