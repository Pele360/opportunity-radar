"""Store records in SQLite: Salla tokens, the linked WhatsApp number, store policies.

Chat content is never written here (see memory.py). Only what is needed to
act for the store is kept, and a store's row is deleted on `app.uninstalled`.
"""
from __future__ import annotations

import json
import os
import sqlite3
import threading
import time
from dataclasses import dataclass, field

SCHEMA = """
CREATE TABLE IF NOT EXISTS stores (
    merchant_id      TEXT PRIMARY KEY,
    store_name       TEXT NOT NULL DEFAULT '',
    access_token     TEXT NOT NULL,
    refresh_token    TEXT NOT NULL DEFAULT '',
    expires_at       INTEGER NOT NULL DEFAULT 0,
    scope            TEXT NOT NULL DEFAULT '',
    wa_phone_number_id TEXT UNIQUE,
    policies_json    TEXT NOT NULL DEFAULT '{}',
    updated_at       INTEGER NOT NULL
);
"""


@dataclass
class Store:
    merchant_id: str
    access_token: str
    refresh_token: str = ""
    expires_at: int = 0
    scope: str = ""
    store_name: str = ""
    wa_phone_number_id: str | None = None
    policies: dict = field(default_factory=dict)


class StoreRepo:
    """Tiny SQLite adapter. Swap for Postgres by implementing the same methods."""

    def __init__(self, path: str):
        if path != ":memory:":
            os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
        self._conn = sqlite3.connect(path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._lock = threading.Lock()
        with self._lock:
            self._conn.executescript(SCHEMA)

    @staticmethod
    def _row(r: sqlite3.Row | None) -> Store | None:
        if r is None:
            return None
        return Store(
            merchant_id=r["merchant_id"], access_token=r["access_token"],
            refresh_token=r["refresh_token"], expires_at=r["expires_at"], scope=r["scope"],
            store_name=r["store_name"], wa_phone_number_id=r["wa_phone_number_id"],
            policies=json.loads(r["policies_json"] or "{}"),
        )

    def save_tokens(self, merchant_id: str, access_token: str, refresh_token: str,
                    expires_at: int, scope: str = "") -> None:
        with self._lock:
            self._conn.execute(
                """INSERT INTO stores (merchant_id, access_token, refresh_token, expires_at, scope, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT(merchant_id) DO UPDATE SET access_token=excluded.access_token,
                     refresh_token=excluded.refresh_token, expires_at=excluded.expires_at,
                     scope=excluded.scope, updated_at=excluded.updated_at""",
                (str(merchant_id), access_token, refresh_token, int(expires_at), scope, int(time.time())),
            )
            self._conn.commit()

    def link_whatsapp_number(self, merchant_id: str, phone_number_id: str) -> None:
        with self._lock:
            self._conn.execute("UPDATE stores SET wa_phone_number_id=?, updated_at=? WHERE merchant_id=?",
                               (phone_number_id, int(time.time()), str(merchant_id)))
            self._conn.commit()

    def set_profile(self, merchant_id: str, store_name: str | None = None,
                    policies: dict | None = None) -> None:
        store = self.get(merchant_id)
        if store is None:
            raise KeyError(merchant_id)
        with self._lock:
            self._conn.execute(
                "UPDATE stores SET store_name=?, policies_json=?, updated_at=? WHERE merchant_id=?",
                (store_name if store_name is not None else store.store_name,
                 json.dumps(policies if policies is not None else store.policies, ensure_ascii=False),
                 int(time.time()), str(merchant_id)),
            )
            self._conn.commit()

    def get(self, merchant_id: str) -> Store | None:
        with self._lock:
            r = self._conn.execute("SELECT * FROM stores WHERE merchant_id=?", (str(merchant_id),)).fetchone()
        return self._row(r)

    def get_by_phone_number_id(self, phone_number_id: str) -> Store | None:
        with self._lock:
            r = self._conn.execute("SELECT * FROM stores WHERE wa_phone_number_id=?",
                                   (str(phone_number_id),)).fetchone()
        return self._row(r)

    def delete(self, merchant_id: str) -> None:
        with self._lock:
            self._conn.execute("DELETE FROM stores WHERE merchant_id=?", (str(merchant_id),))
            self._conn.commit()
