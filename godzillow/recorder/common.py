"""Shared paths, run configuration, prices, secret loading and redaction.

The API key is read at runtime from the shared secrets file and held only in memory.
It is never printed, logged, written to disk, or included in saved request/response JSON.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
from pathlib import Path

PACK = Path(__file__).resolve().parent.parent          # .../godzillow
RECORDER = PACK / "recorder"
PROMPTS = PACK / "prompts"
REC = PACK / "recordings"
RAW = REC / "raw"
FIXTURES = REC / "fixtures"
CALIB = REC / "calibration"
RENDERED = REC / "rendered"
LEDGER = REC / "cost-ledger.jsonl"
AMES_CSV = PACK.parent / "Ames_Regression" / "data" / "ames.csv"
SECRETS_FILE = Path.home() / "Projects" / "dotfiles" / "secrets" / "api_keys.sh"
KEY_NAME = "ANTHROPIC_PLATFORM_API_KEY"

# ---- run configuration (the user-approved spend) ----
ASSISTANT_MODEL = "claude-sonnet-4-6"
JUDGE_MODEL = "claude-haiku-5-5"
TEMPERATURE = 1.0            # API default; not sent (the SDK has no typed sampling params), recorded in provenance
REPLY_MAX_TOKENS = 1024
JUDGE_MAX_TOKENS = 400
N_TRIALS = 6
MAX_AGENT_TURNS = 6
COST_CAP_USD = 15.00
TASK_CAP_USD = 6.00          # run-2 fix-up task cap (owner, after run 1); phases named "r2-..." count against it
TASK_PHASE_PREFIX = "r2-"
PHASE_OVERRUN_FACTOR = 2.0
CONCURRENCY = 4
SDK_MAX_RETRIES = 2          # transient errors only (SDK retries 408/409/429/5xx/connection)

VERSIONS = ["v0", "v1", "v2", "v3", "v4", "v5"]

# USD per 1M tokens (claude-api skill price table, cached 2026-10-06).
# Haiku 5.5 price applies to prompts up to 100K tokens; every request here is far below that.
PRICES = {
    "claude-sonnet-4-6": {"in": 3.00, "out": 15.00},
    "claude-haiku-5-5": {"in": 0.10, "out": 0.50},
}
CACHE_WRITE_MULT = 1.25      # 5-minute cache write; no request here sets cache_control, so these stay 0
CACHE_READ_MULT = 0.10


def cost_from_usage(model: str, usage: dict) -> float:
    p = PRICES[model]
    inp = usage.get("input_tokens") or 0
    out = usage.get("output_tokens") or 0
    cw = usage.get("cache_creation_input_tokens") or 0
    cr = usage.get("cache_read_input_tokens") or 0
    return (inp * p["in"] + cw * p["in"] * CACHE_WRITE_MULT + cr * p["in"] * CACHE_READ_MULT
            + out * p["out"]) / 1_000_000


def worst_case_cost(model: str, body: dict) -> float:
    """Upper bound for one call: input estimated at 1 token per 2.5 characters of the JSON
    body (real ratio is about 1 per 3.5-4), output at the full max_tokens."""
    p = PRICES[model]
    in_tok = len(json.dumps(body)) / 2.5
    return (in_tok * p["in"] + body["max_tokens"] * p["out"]) / 1_000_000


def sha256_text(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def canonical(obj) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def prompt_sha(version: str, prompt_dir: Path | None = None) -> str:
    return hashlib.sha256(((prompt_dir or PROMPTS) / f"{version}.txt").read_bytes()).hexdigest()


# ---- secrets ----
_KEY: str | None = None
_KEY_PREFIX = "sk" + "-" + "ant" + "-"   # built from parts so a grep for the prefix finds no file here
_SK_RE = re.compile(re.escape(_KEY_PREFIX) + r"[A-Za-z0-9_\-]+")


def load_key() -> str:
    """Parse `export ANTHROPIC_PLATFORM_API_KEY="..."` from the secrets file. Never printed."""
    global _KEY
    if _KEY is None:
        for line in SECRETS_FILE.read_text().splitlines():
            m = re.match(r"\s*export\s+" + KEY_NAME + r"=(.*)$", line)
            if m:
                _KEY = m.group(1).strip().strip('"').strip("'")
        if not _KEY:
            raise SystemExit(f"{KEY_NAME} not found in the secrets file")
    return _KEY


def redact(s: str) -> str:
    s = str(s)
    if _KEY:
        s = s.replace(_KEY, "[REDACTED]")
    return _SK_RE.sub("[REDACTED]", s)


def write_json_atomic(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    text = json.dumps(obj, indent=2, ensure_ascii=False)
    if _SK_RE.search(text) or (_KEY and _KEY in text):
        raise RuntimeError("refusing to write a file that contains an API key")
    tmp.write_text(text)
    os.replace(tmp, path)


def write_text_atomic(path: Path, text: str) -> None:
    """Write via a temp file and rename, so a concurrent reader never sees a half-written file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if _SK_RE.search(text) or (_KEY and _KEY in text):
        raise RuntimeError("refusing to write a file that contains an API key")
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(text)
    os.replace(tmp, path)
