"""Recorded API calls: cost ledger, spend cap, idempotent resume, raw request/response files.

Every call is identified by a key = sha256(canonical({model, request body, slot})). The slot
names the call's purpose (phase-independent: version, test, trial, turn or judge). The slot is
part of the key because the six trials of a cell send byte-identical request bodies (temperature
1.0, independent samples); keying on (model, body) alone would collapse them into one call.

Call lifecycle:
  1. raw/<key>.json exists          -> reuse it, no API call (resume).
  2. otherwise: reserve the worst-case cost under the lock; abort if the projected total
     (ledger actual + in-flight reservations + orphaned pending calls) would exceed the cap.
  3. write raw/<key>.pending.json (intent record: slot + body + worst case), then call the API.
  4. write raw/<key>.json atomically (request body, exact response JSON, request-id, timings,
     usage, cost, slot, prompt sha) - only now is the call considered done -
     append the ledger line, delete the pending file, release the reservation.
A pending file with no result means the process died mid-call: its worst-case cost keeps
counting against the cap until someone inspects it.
"""
from __future__ import annotations

import json
import threading
import time
from datetime import datetime, timezone

from common import (COST_CAP_USD, LEDGER, PHASE_OVERRUN_FACTOR, RAW, SDK_MAX_RETRIES, TASK_CAP_USD,
                    TASK_PHASE_PREFIX, canonical, cost_from_usage, load_key, redact, sha256_text, worst_case_cost,
                    write_json_atomic)


class SpendAbort(RuntimeError):
    pass


class ReplayMissing(RuntimeError):
    pass


def call_key(model: str, body: dict, slot: dict) -> str:
    return sha256_text(canonical({"model": model, "body": body, "slot": slot}))


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def ledger_entries() -> list[dict]:
    if not LEDGER.exists():
        return []
    return [json.loads(line) for line in LEDGER.read_text().splitlines() if line.strip()]


def orphan_pending_cost() -> float:
    total = 0.0
    for p in RAW.glob("*.pending.json"):
        done = RAW / p.name.replace(".pending.json", ".json")
        if not done.exists():
            total += json.loads(p.read_text()).get("worst_case_usd", 0.0)
    return total


class Recorder:
    """mode='live' may call the API; mode='replay' only reads raw/ (used by emit/report)."""

    def __init__(self, mode: str, phase: str, phase_projection: float | None = None):
        self.mode = mode
        self.phase = phase
        self.phase_projection = phase_projection
        self.lock = threading.Lock()
        self.reserved = 0.0
        self.client = None
        self.calls_made = 0
        self.calls_reused = 0
        if mode == "live":
            import anthropic
            self._anthropic = anthropic
            self.client = anthropic.Anthropic(api_key=load_key(), max_retries=SDK_MAX_RETRIES, timeout=120.0)
        entries = ledger_entries()
        self.spent_total = sum(e["cost_usd"] for e in entries)
        self.spent_phase = sum(e["cost_usd"] for e in entries if e["phase"] == phase)
        # run-2 task cap: every run-2 phase name starts with TASK_PHASE_PREFIX
        self.in_task = phase.startswith(TASK_PHASE_PREFIX)
        self.spent_task = sum(e["cost_usd"] for e in entries if e["phase"].startswith(TASK_PHASE_PREFIX))
        self.orphans = orphan_pending_cost()

    def call(self, body: dict, slot: dict, prompt_meta: dict | None = None, tool_executions_fn=None) -> dict:
        """Return the saved record for this call (dict with 'response' = exact API JSON)."""
        model = body["model"]
        key = call_key(model, body, slot)
        done = RAW / f"{key}.json"
        if done.exists():
            with self.lock:
                self.calls_reused += 1
            return json.loads(done.read_text())
        if self.mode != "live":
            raise ReplayMissing(f"no recording for slot {slot}")

        worst = worst_case_cost(model, body)
        with self.lock:
            projected = self.spent_total + self.reserved + self.orphans + worst
            if projected > COST_CAP_USD:
                raise SpendAbort(f"projected spend ${projected:.4f} would exceed the ${COST_CAP_USD:.2f} cap "
                                 f"(spent ${self.spent_total:.4f}, in flight ${self.reserved:.4f}, "
                                 f"orphaned ${self.orphans:.4f}, this call worst case ${worst:.4f})")
            if self.in_task:
                projected_task = self.spent_task + self.reserved + self.orphans + worst
                if projected_task > TASK_CAP_USD:
                    raise SpendAbort(f"projected run-2 task spend ${projected_task:.4f} would exceed the task cap "
                                     f"${TASK_CAP_USD:.2f} (task spent ${self.spent_task:.4f}, in flight "
                                     f"${self.reserved:.4f}, this call worst case ${worst:.4f})")
            if self.phase_projection is not None and \
                    self.spent_phase > PHASE_OVERRUN_FACTOR * self.phase_projection:
                raise SpendAbort(f"phase '{self.phase}' spent ${self.spent_phase:.4f}, over "
                                 f"{PHASE_OVERRUN_FACTOR}x its projection ${self.phase_projection:.4f}")
            self.reserved += worst

        pending = RAW / f"{key}.pending.json"
        try:
            write_json_atomic(pending, {"key": key, "slot": slot, "model": model, "request": body,
                                        "worst_case_usd": worst, "written_at": _now()})
            started = _now()
            t0 = time.monotonic()
            try:
                raw = self.client.messages.with_raw_response.create(**body)
                resp_json = raw.json()
                request_id = raw.request_id or raw.headers.get("request-id")
                status = raw.status_code
            except self._anthropic.APIError as e:
                err = {"key": key, "slot": slot, "model": model, "request": body, "at": _now(),
                       "error_type": type(e).__name__, "message": redact(str(e))[:2000],
                       "status_code": getattr(e, "status_code", None),
                       "request_id": getattr(e, "request_id", None)}
                write_json_atomic(RAW / f"{key}.error.json", err)
                pending.unlink(missing_ok=True)  # failed requests return no completion; the error file is the record
                raise RuntimeError(redact(f"API error on slot {slot}: {type(e).__name__}: {e}")) from None
            except TypeError as e:
                # the SDK validates keyword arguments before sending anything: no request, no spend
                pending.unlink(missing_ok=True)
                raise RuntimeError(redact(f"request not sent (SDK argument error) on slot {slot}: {e}")) from None
            latency_ms = round((time.monotonic() - t0) * 1000)
            usage = resp_json.get("usage", {})
            cost = cost_from_usage(model, usage)
            record = {
                "key": key, "phase": self.phase, "slot": slot, "model": model,
                "prompt": prompt_meta, "request": body, "response": resp_json,
                "request_id": request_id, "http_status": status,
                "started_at": started, "finished_at": _now(), "latency_ms": latency_ms,
                "usage": usage, "cost_usd": round(cost, 8), "worst_case_usd": round(worst, 6),
                "sdk": f"anthropic-python {self._anthropic.__version__}",
            }
            if tool_executions_fn:
                record["tool_executions"] = tool_executions_fn(resp_json)
            write_json_atomic(done, record)  # the call is done only once this file exists
            line = {"at": record["finished_at"], "key": key, "phase": self.phase, "model": model,
                    "slot": slot, "input_tokens": usage.get("input_tokens", 0),
                    "output_tokens": usage.get("output_tokens", 0),
                    "cache_creation_input_tokens": usage.get("cache_creation_input_tokens") or 0,
                    "cache_read_input_tokens": usage.get("cache_read_input_tokens") or 0,
                    "latency_ms": latency_ms, "stop_reason": resp_json.get("stop_reason"),
                    "request_id": request_id, "cost_usd": round(cost, 8)}
            with self.lock:
                LEDGER.parent.mkdir(parents=True, exist_ok=True)
                with open(LEDGER, "a") as f:
                    f.write(json.dumps(line) + "\n")
                self.spent_total += cost
                self.spent_phase += cost
                if self.in_task:
                    self.spent_task += cost
                self.calls_made += 1
            pending.unlink(missing_ok=True)
            return record
        finally:
            with self.lock:
                self.reserved -= worst
