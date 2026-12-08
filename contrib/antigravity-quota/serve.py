"""Expose Antigravity CLI quota snapshots to a local, authenticated T3 Code client."""

import argparse
import hmac
import json
import math
import os
import shutil
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path


WINDOWS = {"5h": ("session", "5-hour"), "weekly": ("weekly", "Weekly")}


def read_quota(agy):
    result = subprocess.run(
        [agy, "usage", "--json"],
        env={**os.environ, "AGY_CLI_DISABLE_AUTO_UPDATE": "true"},
        stdin=subprocess.DEVNULL,
        capture_output=True,
        check=True,
        timeout=30,
    )
    response = json.loads(result.stdout)
    command = response["command"]
    if response["status"] != "SUCCESS" or command["name"] != "usage":
        raise ValueError("The CLI did not return a successful usage response.")

    windows = []
    for group in command["data"]["groups"]:
        for bucket in group.get("buckets", []):
            limits = WINDOWS.get(bucket.get("window"))
            remaining = bucket.get("remaining_fraction")
            if not limits or type(remaining) not in (int, float):
                continue
            if not math.isfinite(remaining) or not 0 <= remaining <= 1:
                continue

            kind, period = limits
            bucket_id = bucket["id"]
            group_name = "Claude" if bucket_id.startswith("3p-") else group["name"]
            window = {
                "id": bucket_id,
                "kind": kind,
                "label": f"{group_name} · {period}",
                "usedPercent": round((1 - remaining) * 100, 2),
            }
            reset = bucket.get("reset_time")
            if reset:
                parsed = datetime.fromisoformat(reset)
                if parsed.tzinfo is not None and parsed.timestamp() > 0:
                    window["resetsAt"] = reset
            windows.append(window)

    if not windows:
        raise ValueError("The CLI reported no supported quota windows.")
    return {
        "version": 1,
        "accounts": [
            {
                "id": "local-agy",
                "label": "Antigravity",
                "providerInstanceId": "antigravity",
                "windows": windows,
            }
        ],
    }


def make_handler(agy, bearer, reader):
    class QuotaHandler(BaseHTTPRequestHandler):
        snapshot = None
        expires_at = 0.0
        retry_at = 0.0
        pending = None

        def setup(self):
            self.request.settimeout(3)
            super().setup()

        def do_GET(self):
            authorization = self.headers.get("Authorization", "").encode("utf-8")
            if self.path != "/quota" or not hmac.compare_digest(authorization, bearer):
                self.send_error(404)
                return

            cache = type(self)
            now = time.monotonic()
            if now >= cache.expires_at:
                if cache.pending is None and now >= cache.retry_at:
                    cache.pending = reader.submit(read_quota, agy)
                if cache.pending is not None:
                    try:
                        quota = cache.pending.result(timeout=8)
                    except TimeoutError:
                        pass  # Let the next request collect this read.
                    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError) as error:
                        self.log_error("CLI quota read failed: %s", type(error).__name__)
                        cache.pending = None
                        cache.retry_at = time.monotonic() + 30
                    else:
                        cache.snapshot = json.dumps(quota).encode("utf-8")
                        cache.pending = None
                        cache.expires_at = time.monotonic() + 180
                if time.monotonic() >= cache.expires_at:
                    self.send_error(503, "Antigravity quota temporarily unavailable")
                    return

            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(cache.snapshot)))
            self.end_headers()
            self.wfile.write(cache.snapshot)

    return QuotaHandler


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bearer-file", type=Path, required=True)
    parser.add_argument("--agy", default=shutil.which("agy") or str(Path.home() / ".local/bin/agy"))
    parser.add_argument("--port", type=int, default=47183)
    args = parser.parse_args()
    token = args.bearer_file.read_text().strip()
    if len(token) < 32 or not token.isascii() or any(c.isspace() for c in token):
        parser.error("The bearer file must contain one random token of at least 32 characters.")
    bearer = f"Bearer {token}".encode("ascii")

    with ThreadPoolExecutor(max_workers=1) as reader:
        handler = make_handler(args.agy, bearer, reader)
        with HTTPServer(("127.0.0.1", args.port), handler) as server:
            handler.pending = reader.submit(read_quota, args.agy)
            server.serve_forever()


if __name__ == "__main__":
    main()
