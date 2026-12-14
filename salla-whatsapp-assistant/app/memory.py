"""Short-lived, RAM-only state: conversation memory, handover flags, seen message ids.

Nothing here is written to disk. A conversation is forgotten after
MEMORY_TTL_MINUTES of silence or when the process restarts (PDPL: keep only
what is needed, for as short as possible).
"""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field


@dataclass
class Conversation:
    messages: list = field(default_factory=list)  # Anthropic message params, appended in order
    last_seen: float = 0.0
    disclosed: bool = False                         # automated-assistant notice already sent


class ConversationMemory:
    def __init__(self, ttl_seconds: int, max_turns: int, clock=time.time):
        self.ttl = ttl_seconds
        self.max_turns = max_turns
        self._clock = clock
        self._data: dict[str, Conversation] = {}
        self._handover_until: dict[str, float] = {}
        self._seen_ids: dict[str, float] = {}
        self._lock = threading.Lock()

    # -- conversations -------------------------------------------------
    def get(self, key: str) -> Conversation:
        now = self._clock()
        with self._lock:
            self._sweep(now)
            conv = self._data.get(key)
            if conv is None:
                conv = Conversation(last_seen=now)
                self._data[key] = conv
            conv.last_seen = now
            return conv

    def save(self, key: str, conv: Conversation) -> None:
        """Keep the last `max_turns` user turns. Trimming starts a turn boundary
        (a plain-text user message), so tool_use/tool_result pairs stay intact."""
        starts = [i for i, m in enumerate(conv.messages)
                  if m["role"] == "user" and isinstance(m["content"], str)]
        if len(starts) > self.max_turns:
            conv.messages = conv.messages[starts[-self.max_turns]:]
        conv.last_seen = self._clock()
        with self._lock:
            self._data[key] = conv

    def forget(self, key: str) -> None:
        with self._lock:
            self._data.pop(key, None)

    # -- human handover --------------------------------------------------
    def start_handover(self, key: str, seconds: int) -> None:
        with self._lock:
            self._handover_until[key] = self._clock() + seconds

    def in_handover(self, key: str) -> bool:
        with self._lock:
            until = self._handover_until.get(key)
            if until is None:
                return False
            if until < self._clock():
                del self._handover_until[key]
                return False
            return True

    def end_handover(self, key: str) -> None:
        with self._lock:
            self._handover_until.pop(key, None)

    # -- duplicate deliveries (Meta retries webhooks) ---------------------
    def first_time_seen(self, message_id: str) -> bool:
        now = self._clock()
        with self._lock:
            if message_id in self._seen_ids:
                return False
            self._seen_ids[message_id] = now
            return True

    def _sweep(self, now: float) -> None:
        for k in [k for k, c in self._data.items() if now - c.last_seen > self.ttl]:
            del self._data[k]
        cutoff = now - 2 * 24 * 3600
        for k in [k for k, t in self._seen_ids.items() if t < cutoff]:
            del self._seen_ids[k]
