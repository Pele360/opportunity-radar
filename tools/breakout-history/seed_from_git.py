"""Rebuild docs/api/breakout-history.json from the git history of scan_data.json.

Run from the repo root with full history (git fetch --unshallow):
    python3 tools/breakout-history/seed_from_git.py
Each commit that changed scan_data.json is one scan, timed by its commit date (UTC).
"""
import datetime
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
import breakout_history as bh  # noqa: E402


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, check=True, capture_output=True, text=True).stdout


def main() -> None:
    history = bh.empty()
    commits = git("log", "--reverse", "--format=%H %cI", "--", "scan_data.json").split("\n")
    n = 0
    for line in filter(None, commits):
        sha, when = line.split(" ", 1)
        ts = datetime.datetime.fromisoformat(when).astimezone(datetime.timezone.utc).replace(microsecond=0).isoformat()
        try:
            data = json.loads(git("show", f"{sha}:scan_data.json"))
        except (subprocess.CalledProcessError, ValueError):
            continue
        bh.add_scan(history, ts, data.get("items") or [])
        n += 1
    bh.save(history)
    print(f"{n} scans, {len(history['repos'])} repos -> {bh.PATH.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
