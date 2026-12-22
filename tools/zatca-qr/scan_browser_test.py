"""End-to-end check of the ZATCA page's card 4 (many invoices -> one Excel file) in real Chromium.

Makes test invoices: a plain QR screenshot, a QR printed small on a full A4 page scan (300 dpi),
a 2-page PDF with one invoice per page, the same invoice twice, a photo with no QR, and a QR that is
just a web link. Picks them all on the page, catches the download and reads it with openpyxl.

    pip install qrcode pillow openpyxl playwright   (Chromium must be installed for Playwright)
    python3 tools/zatca-qr/scan_browser_test.py
"""
import base64
import functools
import http.server
import os
import tempfile
import threading

import openpyxl
import qrcode
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DOCS = os.path.normpath(os.path.join(HERE, "..", "..", "docs"))


def tlv(seller, vat, ts, total, vat_total):
    out = b""
    for tag, val in enumerate([seller, vat, ts, total, vat_total], 1):
        b = val.encode("utf-8")
        out += bytes([tag, len(b)]) + b
    return base64.b64encode(out).decode()


def qr_img(text, box=8):
    q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=box, border=4)
    q.add_data(text)
    q.make(fit=True)
    return q.make_image(fill_color="black", back_color="white").convert("RGB")


def a4_with_qr(text, at=(1900, 2900), box=6):
    page = Image.new("RGB", (2480, 3508), "white")
    d = ImageDraw.Draw(page)
    for y in range(300, 2600, 90):  # fake invoice lines
        d.rectangle([200, y, 2200, y + 30], fill=(200, 200, 200))
    page.paste(qr_img(text, box), at)
    return page


def main():
    inv = {
        "a": tlv("شركة المثال للتجارة", "300000000000003", "2026-12-15T14:30:00Z", "115.00", "15.00"),
        "b": tlv("مؤسسة النخيل", "310122393500003", "2026-12-16T09:00:00Z", "57.50", "7.50"),
        "c": tlv("Example Trading Co.", "300000000000003", "2026-12-17T10:00:00Z", "1150.00", "150.00"),
        "d": tlv("مطعم الواحة", "311111111111113", "2026-12-18T19:45:00Z", "46.00", "6.00"),
    }
    tmp = tempfile.mkdtemp(prefix="zscan-")
    files = []

    def save(name, img, **kw):
        p = os.path.join(tmp, name)
        img.save(p, **kw)
        files.append(p)

    save("01-screenshot.png", qr_img(inv["a"]))
    save("02-a4-scan.jpg", a4_with_qr(inv["b"]), quality=90)
    pages = [a4_with_qr(inv["c"], at=(300, 300)).convert("RGB"), a4_with_qr(inv["d"]).convert("RGB")]
    p = os.path.join(tmp, "03-two-invoices.pdf")
    pages[0].save(p, save_all=True, append_images=pages[1:], resolution=300)
    files.append(p)
    save("04-same-as-01.png", qr_img(inv["a"], box=10))
    save("05-no-qr.jpg", Image.new("RGB", (800, 600), (230, 230, 230)))
    save("06-link.png", qr_img("https://example.com/menu"))

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    handler = functools.partial(Quiet, directory=DOCS)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:%d/zatca-qr/" % srv.server_address[1]
    errors = []
    checks = 0

    def check(cond, msg):
        nonlocal checks
        if not cond:
            raise AssertionError(msg)
        checks += 1

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        pg = b.new_page(viewport={"width": 390, "height": 844})
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith("http://127.0.0.1") else r.abort())
        pg.goto(url)
        check(pg.locator("#scanLimit").inner_text().startswith("Free: 10 invoices"), "limit text")
        with pg.expect_download(timeout=60000) as dl:
            pg.set_input_files("#scanFiles", files)
        out = os.path.join(tmp, "out.xlsx")
        dl.value.save_as(out)
        check(dl.value.suggested_filename == "zatca-invoices.xlsx", "file name")
        status = pg.locator("#scanOut").inner_text()
        check("5 of 7 invoices read" in status, "status line: " + status)
        check("1483.50" in status and "193.50" in status, "totals in status: " + status)
        wide = pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")
        check(wide, "no sideways scroll at 390 px")
        pg.screenshot(path=os.path.join(tmp, "card4.png"), full_page=False)

        # free limit: 12 copies -> 10 read, 2 reported as not read
        many = [files[0]] * 12
        with pg.expect_download(timeout=60000) as dl2:
            pg.set_input_files("#scanFiles", many)
        check("2 more invoices not read" in pg.locator("#scanOut").inner_text(), "free limit message")
        b.close()
    srv.shutdown()
    check(not errors, "JS errors: %s" % errors)

    wb = openpyxl.load_workbook(out)
    check(wb.sheetnames == ["Invoices", "By seller", "Summary"], "sheets")
    rows = [[c.value for c in r] for r in wb["Invoices"].iter_rows(min_row=2)]
    check(len(rows) == 7, "7 rows (6 files, PDF has 2 pages)")
    by_file = {(r[1], r[2]): r for r in rows}
    a = by_file[("01-screenshot.png", None)]
    check(a[3] == "OK" and a[4] == "شركة المثال للتجارة" and a[5] == "300000000000003" and a[8] == 115, "screenshot row %r" % a)
    check(a[6] == "2026-12-15 17:30", "Riyadh time")
    s = by_file[("02-a4-scan.jpg", None)]
    check(s[3] == "OK" and s[4] == "مؤسسة النخيل" and s[9] == 7.5, "A4 scan row %r" % s)
    p1, p2 = by_file[("03-two-invoices.pdf", 1)], by_file[("03-two-invoices.pdf", 2)]
    check(p1[4] == "Example Trading Co." and p1[8] == 1150, "pdf page 1 %r" % p1)
    check(p2[4] == "مطعم الواحة" and p2[9] == 6, "pdf page 2 %r" % p2)
    dup = by_file[("04-same-as-01.png", None)]
    check("possibly the same invoice twice" in (dup[12] or ""), "duplicate flagged")
    check(by_file[("05-no-qr.jpg", None)][3] == "No QR found", "no QR")
    check(by_file[("06-link.png", None)][3] == "Not a ZATCA QR", "link QR")
    check(isinstance(a[5], str), "VAT number is text")
    summ = {r[0].value: r[1].value for r in wb["Summary"].iter_rows(min_row=2) if r[0].value}
    check(summ["Total incl. VAT · الإجمالي شامل الضريبة"] == 1483.5, "summary total %r" % summ)
    sellers = [[c.value for c in r] for r in wb["By seller"].iter_rows(min_row=2)]
    check(sellers[0][1] == "300000000000003" and sellers[0][2] == 3, "by seller %r" % sellers)
    print("scan_browser_test: %d checks passed (files in %s)" % (checks, tmp))


if __name__ == "__main__":
    main()
