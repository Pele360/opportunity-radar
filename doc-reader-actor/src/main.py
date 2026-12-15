"""Document to Markdown Actor (Arabic + English OCR).

Reads PDFs, Word, Excel and PowerPoint files, images and text files from URLs and
returns clean Markdown that AI agents and RAG pipelines can use directly. Scanned
pages and images are read with OCR (Arabic + English by default).

Pay-per-event (set prices in Apify Console > Publication > Monetization):
  - "document": one per document converted successfully (charged with its dataset item)
  - "ocr-page": one per page or image read with OCR
Failed documents are not charged.
"""
from __future__ import annotations

import asyncio
import datetime
import os
import re
from urllib.parse import unquote, urlparse

import httpx
from apify import Actor

from .convert import Result, UnsupportedFile, convert, language_mix

DOC_EVENT = "document"
OCR_EVENT = "ocr-page"
MAX_BYTES = 50 * 1024 * 1024
LANGS = {"ara", "eng", "fra", "urd", "fas"}


def normalize_input(raw: dict | None) -> dict:
    raw = raw or {}
    urls: list[str] = []
    for item in raw.get("documentUrls") or raw.get("urls") or []:
        u = item.get("url") if isinstance(item, dict) else item
        if isinstance(u, str) and u.strip():
            urls.append(u.strip())
    if not urls:
        raise ValueError("add at least one document URL in documentUrls")
    for u in urls:
        if urlparse(u).scheme not in {"http", "https"}:
            raise ValueError(f"not an http(s) link: {u[:80]}")
    ocr_mode = raw.get("ocrMode", "auto")
    if ocr_mode not in {"auto", "always", "never"}:
        raise ValueError("ocrMode must be auto, always or never")
    langs = raw.get("ocrLanguages") or ["ara", "eng"]
    bad = [l for l in langs if l not in LANGS]
    if bad:
        raise ValueError(f"unsupported OCR language(s): {', '.join(bad)}")
    max_pages = int(raw.get("maxPagesPerDocument") or 200)
    return {
        "urls": list(dict.fromkeys(urls)),
        "ocrMode": ocr_mode,
        "languages": "+".join(langs),
        "maxPages": max(1, min(max_pages, 2000)),
        "includePages": bool(raw.get("includePages", False)),
        "maxConcurrency": max(1, min(int(raw.get("maxConcurrency") or 3), 10)),
    }


def file_name_from(url: str, headers: httpx.Headers) -> str:
    cd = headers.get("content-disposition", "")
    m = re.search(r"filename\*=UTF-8''([^;]+)", cd) or re.search(r'filename="?([^";]+)', cd)
    if m:
        return unquote(m.group(1)).strip()
    return unquote(os.path.basename(urlparse(url).path)) or "document"


async def download(client: httpx.AsyncClient, url: str) -> tuple[bytes, str, str]:
    async with client.stream("GET", url) as r:
        r.raise_for_status()
        size = int(r.headers.get("content-length") or 0)
        if size > MAX_BYTES:
            raise UnsupportedFile("The file is larger than 50 MB.")
        chunks, total = [], 0
        async for chunk in r.aiter_bytes():
            total += len(chunk)
            if total > MAX_BYTES:
                raise UnsupportedFile("The file is larger than 50 MB.")
            chunks.append(chunk)
        return b"".join(chunks), file_name_from(str(r.url), r.headers), r.headers.get("content-type", "")


def ocr_budget() -> int | None:
    """How many OCR pages the user's spending limit still allows (None = no limit known)."""
    try:
        cm = Actor.get_charging_manager()
        left = cm.calculate_max_event_charge_count_within_limit(OCR_EVENT)
        doc_left = cm.calculate_max_event_charge_count_within_limit(DOC_EVENT)
    except Exception:  # noqa: BLE001 - not running with pay-per-event (local runs)
        return None
    if left is None:
        return None
    # keep room for the document charge itself
    return max(0, left - (1 if doc_left is not None and doc_left <= 1 else 0))


def build_item(url: str, name: str, res: Result, opts: dict, elapsed: float) -> dict:
    item = {
        "url": url,
        "fileName": name,
        "fileType": res.file_type,
        "status": "ok",
        "markdown": res.markdown,
        "pageCount": res.page_count,
        "ocrPageCount": res.ocr_page_count,
        "tableCount": res.table_count,
        "charCount": len(res.markdown),
        **language_mix(res.markdown),
        "truncated": res.truncated,
        "warnings": res.warnings,
        "secondsTaken": round(elapsed, 2),
        "convertedAt": datetime.datetime.now(datetime.timezone.utc).replace(microsecond=0).isoformat(),
    }
    if opts["includePages"] and res.pages:
        item["pages"] = res.pages
    return item


async def main() -> None:
    async with Actor:
        try:
            opts = normalize_input(await Actor.get_input())
        except (ValueError, TypeError) as e:
            await Actor.fail(status_message=f"Invalid input: {e}. Nothing was charged.")
            return

        sem = asyncio.Semaphore(opts["maxConcurrency"])
        lock = asyncio.Lock()  # charging and OCR budget are checked one document at a time
        stats = {"ok": 0, "failed": 0, "ocr": 0, "stopped": False}

        async with httpx.AsyncClient(timeout=httpx.Timeout(60, connect=15), follow_redirects=True,
                                     headers={"User-Agent": "Mozilla/5.0 (document-to-markdown actor)"}) as client:

            async def handle(url: str) -> None:
                async with sem:
                    if stats["stopped"]:
                        return
                    name = ""
                    try:
                        data, name, ctype = await download(client, url)
                        async with lock:
                            if stats["stopped"]:
                                return
                            start = asyncio.get_running_loop().time()
                            budget = ocr_budget()
                            res = await asyncio.to_thread(
                                convert, data, name, ctype, ocr_mode=opts["ocrMode"],
                                languages=opts["languages"], max_pages=opts["maxPages"], ocr_budget=budget)
                            if not res.markdown.strip():
                                raise UnsupportedFile("No readable text was found in this document.")
                            if res.ocr_page_count:
                                charged = await Actor.charge(OCR_EVENT, count=res.ocr_page_count)
                                stats["ocr"] += res.ocr_page_count
                                if charged.event_charge_limit_reached:
                                    stats["stopped"] = True
                            item = build_item(url, name, res, opts,
                                              asyncio.get_running_loop().time() - start)
                            result = await Actor.push_data(item, charged_event_name=DOC_EVENT)
                            stats["ok"] += 1
                            if result is not None and getattr(result, "event_charge_limit_reached", False):
                                stats["stopped"] = True
                    except (UnsupportedFile, httpx.HTTPError, OSError) as e:
                        msg = str(e) or type(e).__name__
                        if isinstance(e, httpx.HTTPStatusError):
                            msg = f"Download failed with HTTP {e.response.status_code}."
                        Actor.log.warning(f"{url}: {msg}")
                        stats["failed"] += 1
                        await Actor.push_data({"url": url, "fileName": name, "status": "failed", "error": msg})
                    except Exception as e:  # noqa: BLE001
                        Actor.log.exception(f"{url}: unexpected error")
                        stats["failed"] += 1
                        await Actor.push_data({"url": url, "fileName": name, "status": "failed",
                                               "error": f"Could not convert this file ({type(e).__name__})."})

            await asyncio.gather(*(handle(u) for u in opts["urls"]))

        msg = f"Converted {stats['ok']} of {len(opts['urls'])} documents ({stats['ocr']} pages read with OCR)."
        if stats["failed"]:
            msg += f" {stats['failed']} failed and were not charged."
        if stats["stopped"]:
            msg += " Stopped early: your spending limit was reached."
        await Actor.set_status_message(msg, is_terminal=True)
