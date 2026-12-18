"""Minimal Metaculus API client (stdlib only).

Endpoints (Metaculus API docs, checked 18 Dec 2026):
  GET  /api/posts/?tournaments=<slug|id>&statuses=open&include_descriptions=true
  POST /api/questions/forecast/   body: [ {question, probability_yes | probability_yes_per_category | continuous_cdf} ]
  POST /api/comments/create/      body: {on_post, text, included_forecast, is_private}  (as used by Metaculus' template bot)
Auth header: "Authorization: Token <METACULUS_TOKEN>".
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

BASE = "https://www.metaculus.com/api"


class MetaculusClient:
    def __init__(self, token: str | None, dry_run: bool = True, opener=None, base: str = BASE):
        self.token = token
        self.dry_run = dry_run
        self.base = base.rstrip("/")
        self._open = opener or urllib.request.urlopen
        self.sent: list[tuple[str, object]] = []  # what was (or would have been) posted

    def _headers(self) -> dict:
        h = {"Content-Type": "application/json", "Accept": "application/json"}
        if self.token:
            h["Authorization"] = f"Token {self.token}"
        return h

    def _get(self, path: str, params: dict) -> dict:
        url = f"{self.base}{path}?{urllib.parse.urlencode(params, doseq=True)}"
        req = urllib.request.Request(url, headers=self._headers(), method="GET")
        with self._open(req, timeout=60) as r:
            return json.loads(r.read().decode("utf-8"))

    def _post(self, path: str, body) -> object:
        self.sent.append((path, body))
        if self.dry_run:
            return {"dry_run": True}
        req = urllib.request.Request(
            f"{self.base}{path}", data=json.dumps(body).encode("utf-8"), headers=self._headers(), method="POST"
        )
        with self._open(req, timeout=60) as r:
            raw = r.read().decode("utf-8")
            return json.loads(raw) if raw.strip() else {}

    def open_questions(self, tournament: str, limit: int = 100) -> list[dict]:
        """Return flat list of question dicts (each with post_id added) open in a tournament.
        Group posts are expanded into their sub-questions."""
        out: list[dict] = []
        offset = 0
        while True:
            data = self._get(
                "/posts/",
                {
                    "tournaments": tournament,
                    "statuses": "open",
                    "include_descriptions": "true",
                    "limit": limit,
                    "offset": offset,
                    "order_by": "-published_at",
                },
            )
            for post in data.get("results", []):
                qs = []
                if post.get("question"):
                    qs = [post["question"]]
                elif post.get("group_of_questions"):
                    qs = post["group_of_questions"].get("questions", [])
                for q in qs:
                    q = dict(q)
                    q["post_id"] = post.get("id")
                    q.setdefault("post_title", post.get("title"))
                    out.append(q)
            if not data.get("next") or not data.get("results"):
                break
            offset += limit
        return out

    def submit_forecast(self, question_id: int, payload: dict):
        return self._post("/questions/forecast/", [dict(question=question_id, **payload)])

    def post_comment(self, post_id: int, text: str):
        return self._post(
            "/comments/create/",
            {"on_post": post_id, "text": text, "included_forecast": True, "is_private": True, "parent": None},
        )


def already_forecasted(q: dict) -> bool:
    mf = q.get("my_forecasts") or {}
    latest = mf.get("latest") if isinstance(mf, dict) else None
    return bool(latest) and not latest.get("end_time")
