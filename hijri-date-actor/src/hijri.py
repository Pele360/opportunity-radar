"""Hijri (Umm al-Qura) <-> Gregorian date conversion. Offline, deterministic.

Uses the hijridate library (MIT), which implements the official Umm al-Qura calendar of Saudi Arabia
for 1343-1500 AH (1924-08-01 to 2077-11-16).
"""
from __future__ import annotations

import datetime
import re

from hijridate import Gregorian, Hijri

DIRECTIONS = ("auto", "toHijri", "toGregorian")
DEFAULTS = {"dates": [], "direction": "auto", "maxResults": 1000}
MAKKAH_TZ = datetime.timezone(datetime.timedelta(hours=3))
NOTE = ("Umm al-Qura calendar. Official start dates of Ramadan, Shawwal and Dhu al-Hijjah are set by "
        "moon sighting and can differ by a day.")

DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹", "0123456789" * 2)
HIJRI_MARK = re.compile(r"\s*(هـ|ه|AH|A\.H\.|H)\s*$", re.IGNORECASE)
GREG_MARK = re.compile(r"\s*(م|AD|CE|A\.D\.)\s*$", re.IGNORECASE)
YMD = re.compile(r"^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$")
DMY = re.compile(r"^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$")
GREG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
               "October", "November", "December"]


def normalize_input(raw: dict | None) -> dict:
    raw = dict(raw or {})
    unknown = set(raw) - set(DEFAULTS)
    if unknown:
        raise ValueError(f"unknown input field(s): {', '.join(sorted(unknown))}")
    opts = {**DEFAULTS, **{k: v for k, v in raw.items() if v is not None}}
    dates = opts["dates"]
    if isinstance(dates, str):
        dates = [dates]
    if not isinstance(dates, list) or not all(isinstance(d, str) for d in dates):
        raise ValueError("dates must be a list of strings")
    opts["dates"] = [d.strip() for d in dates if d.strip()]
    if opts["direction"] not in DIRECTIONS:
        raise ValueError(f"direction must be one of {', '.join(DIRECTIONS)}")
    mr = opts["maxResults"]
    if isinstance(mr, bool) or not isinstance(mr, int) or not 1 <= mr <= 10_000:
        raise ValueError("maxResults must be a whole number from 1 to 10000")
    return opts


def parse(text: str, direction: str) -> tuple[str, int, int, int]:
    """Return (calendar, year, month, day); calendar is 'hijri' or 'gregorian'."""
    s = text.translate(DIGITS).strip()
    marked = None
    if HIJRI_MARK.search(s):
        marked, s = "hijri", HIJRI_MARK.sub("", s)
    elif GREG_MARK.search(s):
        marked, s = "gregorian", GREG_MARK.sub("", s)
    m = YMD.match(s)
    if m:
        y, mo, d = (int(x) for x in m.groups())
    else:
        m = DMY.match(s)
        if not m:
            raise ValueError("use YYYY-MM-DD or DD/MM/YYYY")
        d, mo, y = (int(x) for x in m.groups())

    if direction == "toGregorian":
        cal = "hijri"
    elif direction == "toHijri":
        cal = "gregorian"
    elif marked:
        cal = marked
    elif 1300 <= y <= 1600:
        cal = "hijri"
    elif y >= 1800:
        cal = "gregorian"
    else:
        raise ValueError(f"can't tell whether year {y} is Hijri or Gregorian; set direction")
    if marked and marked != cal:
        raise ValueError(f"the date is marked {marked} but direction is {direction}")
    return cal, y, mo, d


def row_for(g: datetime.date, h: Hijri, given: str, calendar: str) -> dict:
    return {
        "input": given,
        "inputCalendar": calendar,
        "gregorian": g.isoformat(),
        "hijri": h.isoformat(),
        "hijriYear": h.year,
        "hijriMonth": h.month,
        "hijriDay": h.day,
        "hijriMonthNameEn": h.month_name("en"),
        "hijriMonthNameAr": h.month_name("ar"),
        "hijriMonthLength": h.month_length(),
        "weekdayEn": h.day_name("en"),
        "weekdayAr": h.day_name("ar"),
        "hijriFormattedEn": f"{h.day} {h.month_name('en')} {h.year} AH",
        "hijriFormattedAr": f"{h.day} {h.month_name('ar')} {h.year} هـ",
        "gregorianFormattedEn": f"{h.day_name('en')} {g.day} {GREG_MONTHS[g.month - 1]} {g.year}",
        "isRamadan": h.month == 9,
        "note": NOTE,
        "error": None,
    }


def convert(given: str, direction: str) -> dict:
    try:
        cal, y, mo, d = parse(given, direction)
        if cal == "gregorian":
            g = datetime.date(y, mo, d)
            h = Gregorian(y, mo, d).to_hijri()
        else:
            h = Hijri(y, mo, d)
            g = h.to_gregorian()
            g = datetime.date(g.year, g.month, g.day)
        return row_for(g, h, given, cal)
    except (ValueError, OverflowError) as e:
        msg = str(e)
        if isinstance(e, OverflowError):
            msg = "outside the supported range 1924-08-01 to 2077-11-16 (1343-1500 AH)"
        return {"input": given, "inputCalendar": None, "error": msg, "note": NOTE}


def today_makkah(now: datetime.datetime | None = None) -> str:
    now = now or datetime.datetime.now(datetime.timezone.utc)
    return now.astimezone(MAKKAH_TZ).date().isoformat()


def build_rows(opts: dict, now: datetime.datetime | None = None) -> list[dict]:
    dates = opts["dates"] or [today_makkah(now)]
    direction = opts["direction"] if opts["dates"] else "toHijri"
    return [{"index": i, **convert(d, direction)} for i, d in enumerate(dates[: opts["maxResults"]], start=1)]
