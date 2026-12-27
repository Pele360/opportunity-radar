import io
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import pytest  # noqa: E402

from convert import (UnsupportedFile, convert, detect_type, fix_ltr_runs, language_mix,  # noqa: E402
                     layout_to_markdown, md_table, normalize_text, text_looks_broken)


def test_presentation_forms_become_normal_arabic():
    assert normalize_text("ﻣﺮﺣﺒﺎ") == "مرحبا"


def test_direction_marks_removed_and_percent_fixed():
    assert normalize_text("‫بنسبة ‪ ٪١٢‬مقارنة") == "بنسبة ١٢٪ مقارنة"


def test_layout_columns_become_table():
    text = ("Regional results\n"
            "المدينة                المبيعات             النمو\n\n"
            "الرياض                 1,250,000            15%\n\n"
            "جدة                    980,000              9%\n")
    md, tables = layout_to_markdown(text)
    assert len(tables) == 1
    assert "| المدينة | المبيعات | النمو |" in md
    assert "| جدة | 980,000 | 9% |" in md
    assert md.startswith("Regional results")


def test_prose_with_one_wide_gap_is_not_a_table():
    md, tables = layout_to_markdown("A short line.\nAnother line   with a gap.\nThird line.\n")
    assert tables == []


def test_md_table_escapes_pipes_and_drops_empty_columns():
    md = md_table([["a", "", "b|c"], ["1", None, "2"]])
    assert md.splitlines()[0] == "| a | b\\|c |"


def test_broken_text_detection():
    assert text_looks_broken("")
    assert text_looks_broken("(cid:12)(cid:44)(cid:91) " * 10)
    assert not text_looks_broken("This page has plenty of real words on it, so no OCR is needed.")


def test_language_mix():
    assert language_mix("مرحبا بكم في الرياض")["mainLanguage"] == "arabic"
    assert language_mix("hello world")["mainLanguage"] == "english"


def test_detect_types():
    assert detect_type(b"%PDF-1.7 ...") == "pdf"
    assert detect_type(b"\x89PNG\r\n\x1a\n") == "image"
    assert detect_type(b"a,b\n1,2\n", "x.csv") == "csv"
    with pytest.raises(UnsupportedFile):
        detect_type(b"<!DOCTYPE html><html>", "page", "text/html")


def test_docx_headings_and_table():
    import docx
    d = docx.Document()
    d.add_heading("تقرير", level=1)
    d.add_paragraph("نص عربي")
    t = d.add_table(rows=2, cols=2)
    for i, row in enumerate([["المدينة", "النمو"], ["جدة", "9%"]]):
        for j, v in enumerate(row):
            t.cell(i, j).text = v
    buf = io.BytesIO()
    d.save(buf)
    res = convert(buf.getvalue(), "r.docx")
    assert res.markdown.startswith("# تقرير")
    assert "| جدة | 9% |" in res.markdown
    assert res.table_count == 1


def test_xlsx_sheet_table():
    import openpyxl
    wb = openpyxl.Workbook()
    wb.active.title = "Q3"
    wb.active.append(["city", "sales"])
    wb.active.append(["Riyadh", 1250000])
    buf = io.BytesIO()
    wb.save(buf)
    res = convert(buf.getvalue(), "s.xlsx")
    assert "## Q3" in res.markdown and "| Riyadh | 1250000 |" in res.markdown


def test_english_pdf_uses_embedded_text():
    import pymupdf
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), "Quarterly report: revenue grew twelve percent in the third quarter.")
    res = convert(doc.tobytes(), "r.pdf")
    assert "revenue grew twelve percent" in res.markdown
    assert res.ocr_page_count == 0


FIXTURES = Path(__file__).resolve().parent / "fixtures"


def test_arabic_pdf_ligatures_and_table_fixed():
    res = convert((FIXTURES / "annual_ar.pdf").read_bytes(), "annual_ar.pdf")
    md = res.markdown
    assert "الإيرادات" in md and "خلال" in md          # not اإليرادات / خالل
    assert "اإليرادات" not in md and "خالل" not in md
    assert "| البند | 2024 | 2025 | التغير |" in md
    assert "| Cloud | 80.1 | 42% |" in md
    assert res.ocr_page_count == 0
    # punctuation around embedded numbers and English stays in reading order
    assert "الفقرة 1: حققت" in md and "الفقرة 12: حققت" in md
    assert "بلغ ٨٫٥٪ خلال العام، مع توسع" in md
    assert "والدوحة. The board approved a dividend of SAR 1.20 per share." in md


@pytest.mark.parametrize("run, expected", [
    (" :1", "1: "),                        # colon after a number
    (" ،", "، "),                          # punctuation on its own
    (".The board met .", ". The board met."),
    (" ،%12.3", "12.3%، "),
    (" %5-", "-5% "),
    (" )SAR", "SAR) "), (" (SAR", "SAR) "),  # bracket stored as typed / as drawn
    (")SAR(", "(SAR)"), ("(SAR)", "(SAR)"),
    ("2 )", ") 2"),                        # closes the Arabic before the run
    ("Acme Inc.", "Acme Inc."),
    ("1,250,000", "1,250,000"), ("14-03-2025", "14-03-2025"),
])
def test_ltr_run_punctuation_in_arabic_line(run, expected):
    assert fix_ltr_runs(f"\u202bنص \u202a{run}\u202cنص\u202c") == f"\u202bنص {expected}نص\u202c"


def test_ltr_runs_untouched_in_english_lines_and_table_rows():
    english = "Clause \u202a:1\u202c text"
    table = "\u202bالنمو     \u202a :1\u202c     المدينة\u202c"
    assert fix_ltr_runs(english) == english
    assert fix_ltr_runs(table) == table


def test_ligature_fixed_when_a_number_follows_without_a_space():
    from convert import ligature_fixes

    class Page:
        def get_text(self, _):
            chars = [{"c": c, "bbox": (0, 0, 0 if i == 1 else 5, 9)} for i, c in enumerate("خالل30")]
            return {"blocks": [{"lines": [{"spans": [{"chars": chars}]}]}]}

    assert ligature_fixes(Page()) == {"خالل": "خلال"}


def _has_tesseract():
    import shutil
    return shutil.which("tesseract") is not None


@pytest.mark.skipif(not _has_tesseract(), reason="tesseract not installed")
def test_scanned_arabic_pdf_is_read_with_ocr():
    res = convert((FIXTURES / "scanned_ar.pdf").read_bytes(), "scanned_ar.pdf")
    assert res.ocr_page_count == 1
    for word in ["تقرير", "المبيعات", "الرياض", "1,250,000", "Revenue"]:
        assert word in res.markdown, "missing " + word + "; full OCR output:\n" + res.markdown


@pytest.mark.skipif(not _has_tesseract(), reason="tesseract not installed")
def test_ocr_mode_never_skips_scans():
    res = convert((FIXTURES / "scanned_ar.pdf").read_bytes(), "scanned_ar.pdf", ocr_mode="never")
    assert res.ocr_page_count == 0


@pytest.mark.skipif(not _has_tesseract(), reason="tesseract not installed")
def test_ocr_budget_is_respected():
    res = convert((FIXTURES / "scanned_ar.pdf").read_bytes(), "scanned_ar.pdf", ocr_budget=0)
    assert res.ocr_page_count == 0
    assert any("budget" in w for w in res.warnings)


def test_missed_large_lines_are_merged_in_place():
    from convert import _add_missed_lines
    main = "first body line here\nsecond body line here"
    extra = [("Big Title Text", 95.0), ("first body line here", 90.0),
             ("noisy junk", 40.0), ("second body line here", 90.0)]
    out = _add_missed_lines(main, extra)
    assert out.splitlines()[0] == "Big Title Text"
    assert "noisy junk" not in out
    assert out.count("first body line here") == 1
    assert _add_missed_lines(main, [("first body line", 99.0)]) == main
