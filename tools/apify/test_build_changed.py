"""Offline test for tools/apify/build-changed.sh against a fake Apify API (no account, no network).

    python3 tools/apify/test_build_changed.py
"""
import http.server, json, os, subprocess, sys, threading

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCRIPT = os.path.join(ROOT, "tools/apify/build-changed.sh")
calls, fail_actor = [], {"name": None}


class Api(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _send(self, code, data):
        body = json.dumps({"data": data}).encode()
        self.send_response(code); self.send_header("content-type", "application/json"); self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        assert self.headers["Authorization"] == "Bearer test-token", self.headers["Authorization"]
        actor = self.path.split("/acts/")[1].split("/builds")[0]
        assert "tag=latest" in self.path and "version=0.0" in self.path, self.path
        calls.append(actor)
        self._send(201, {"id": "b-" + actor, "status": "RUNNING"})

    def do_GET(self):
        bid = self.path.rsplit("/", 1)[1]
        status = "FAILED" if fail_actor["name"] and bid == "b-" + fail_actor["name"] else "SUCCEEDED"
        self._send(200, {"id": bid, "status": status})


srv = http.server.HTTPServer(("127.0.0.1", 0), Api)
threading.Thread(target=srv.serve_forever, daemon=True).start()
API = "http://127.0.0.1:%d/v2" % srv.server_address[1]


def run(**env):
    calls.clear()
    e = {k: v for k, v in os.environ.items() if k not in ("APIFY_TOKEN", "BEFORE", "ALL")}
    e.update(APIFY_API=API, **env)
    # sleep is stubbed so polling doesn't wait
    e["PATH"] = os.path.join(ROOT, "tools/apify/.stub") + os.pathsep + e["PATH"]
    p = subprocess.run(["bash", SCRIPT], cwd=ROOT, env=e, capture_output=True, text=True)
    return p.returncode, p.stdout + p.stderr


os.makedirs(os.path.join(ROOT, "tools/apify/.stub"), exist_ok=True)
stub = os.path.join(ROOT, "tools/apify/.stub/sleep")
with open(stub, "w") as f:
    f.write("#!/bin/sh\nexit 0\n")
os.chmod(stub, 0o755)

head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
try:
    code, out = run()
    assert code == 0 and "not set" in out and calls == [], out
    print("ok no token: skipped, exit 0")

    code, out = run(APIFY_TOKEN="test-token", BEFORE=head)
    assert code == 0 and calls == [], out
    print("ok nothing changed: no builds")

    code, out = run(APIFY_TOKEN="test-token", ALL="1")
    assert code == 0 and len(calls) == 4 and "pele360~llm-api-prices" in calls, (calls, out)
    print("ok ALL=1: 4 builds")

    code, out = run(APIFY_TOKEN="test-token", BEFORE="0" * 40)
    assert code == 0 and len(calls) == 4, (calls, out)
    print("ok new branch (zeros): 4 builds")

    fail_actor["name"] = "pele360~arabic-text-normalizer"
    code, out = run(APIFY_TOKEN="test-token", ALL="1")
    assert code == 1 and "ended FAILED" in out and len(calls) == 4, (calls, out)
    print("ok failed build: exit 1, others still built")
finally:
    os.remove(stub); os.rmdir(os.path.dirname(stub)); srv.shutdown()
print("5 checks passed")
