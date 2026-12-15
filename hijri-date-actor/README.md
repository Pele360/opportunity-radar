# Hijri Date Converter: Umm al-Qura to Gregorian and Back

Convert dates between the Hijri calendar and the Gregorian calendar, in both directions, in bulk. Uses the
Umm al-Qura calendar, the official calendar of Saudi Arabia, for 1343 to 1500 AH (1924 to 2077).
Leave the input empty and you get today's date in both calendars, in Makkah time.

| Input | Gregorian | Hijri |
|---|---|---|
| 2026-12-15 | Tuesday 15 December 2026 | 6 Rajab 1448 AH, 6 رجب 1448 هـ |
| 1447-09-01 | 2026-02-18 | 1 Ramadan 1447 AH |
| 01/10/1447 هـ | 2026-03-20 | 1 Shawwal 1447 AH |

## What it does

- **Both directions, auto-detected:** years 1300-1600 are read as Hijri, 1800+ as Gregorian. Mark a date
  with هـ or AH (Hijri) or م or AD (Gregorian), or set a fixed direction.
- **Flexible formats:** YYYY-MM-DD, DD/MM/YYYY, dots or slashes, Arabic-Indic digits (٢٠٢٦-١٢-١٥).
- **Arabic and English names:** month and weekday names in both languages, plus ready-to-print strings
  like "6 رجب 1448 هـ".
- **Calendar facts:** length of the Hijri month (29 or 30 days) and whether the date is in Ramadan.
- **Safe errors:** a date that can't be read comes back with a clear error and is not charged.

Runs fully offline: no external services, no API keys.

## Who it's for

- **AI agents and MCP clients** that need "what's the Hijri date?" or "when is 1 Ramadan?" without guessing.
- **Gulf businesses and developers** handling contracts, invoices, iqama and government dates written in Hijri.
- **Data teams** converting date columns in bulk.

## Input

```json
{ "dates": ["2026-12-15", "1448-09-01", "01/10/1447 هـ"], "direction": "auto" }
```

## Output

```json
{
  "index": 1,
  "input": "2026-12-15",
  "inputCalendar": "gregorian",
  "gregorian": "2026-12-15",
  "hijri": "1448-07-06",
  "hijriMonthNameEn": "Rajab",
  "hijriMonthNameAr": "رجب",
  "hijriMonthLength": 30,
  "weekdayEn": "Tuesday",
  "weekdayAr": "الثلاثاء",
  "hijriFormattedEn": "6 Rajab 1448 AH",
  "hijriFormattedAr": "6 رجب 1448 هـ",
  "gregorianFormattedEn": "Tuesday 15 December 2026",
  "isRamadan": false,
  "error": null
}
```

## Pricing

Pay per date converted. Dates that can't be read are returned with an error and not charged.

## Accuracy

Conversions follow the published Umm al-Qura tables (via the open-source hijridate library). The official
start of Ramadan, Shawwal and Dhu al-Hijjah is announced after moon sighting and can differ from the table
by a day, so check the official announcement for religious dates.

Open source: [github.com/Pele360/opportunity-radar](https://github.com/Pele360/opportunity-radar/tree/main/hijri-date-actor).
