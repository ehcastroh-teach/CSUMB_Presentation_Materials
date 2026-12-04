"""Prompt rendering and the per-version harness (harness-diffs.md).

v0, v1: plain call.  v2, v3: plain call + stop sequence "</reply>".
v4: agentic loop with estimate_price.  v5: agentic loop with estimate_price + request_human_agent.

Call shape decision: the Meridian helper is `_simple_call(sys)` and its body is not in any source
file. The rendered template already contains the conversation (`User: {{user_message}}`), so the
whole rendered prompt is sent as the single user message, with no separate system prompt and no
added text. That way nothing the authors did not write reaches the model, and the user message is
not sent twice.
"""
from __future__ import annotations

import json
import re

from common import (ASSISTANT_MODEL, MAX_AGENT_TURNS, PACK, PROMPTS, REC, REPLY_MAX_TOKENS, TEMPERATURE, prompt_sha)
from tests_def import TESTS
from tools import ESTIMATE_PRICE_TOOL, REQUEST_AGENT_TOOL, run_tool

STOP = ["</reply>"]
# Run 1 harness, exactly as recorded: the </reply> stop sequence is sent on every request,
# including every turn of the v4/v5 tool loop.
HARNESS_RUN1 = {
    "v0": {"stop": None, "tools": None, "client_cut": False},
    "v1": {"stop": None, "tools": None, "client_cut": False},
    "v2": {"stop": STOP, "tools": None, "client_cut": False},
    "v3": {"stop": STOP, "tools": None, "client_cut": False},
    "v4": {"stop": STOP, "tools": [ESTIMATE_PRICE_TOOL], "client_cut": False},
    "v5": {"stop": STOP, "tools": [ESTIMATE_PRICE_TOOL, REQUEST_AGENT_TOOL], "client_cut": False},
}
# Run 2 harness (Phase 2 fix, harness-diffs.md v4): in the tool loop any turn can be a tool turn, so
# the API stop sequence is not sent there; the reply is cut at </reply> client-side, from the
# final turn. v2/v3 (no tools) keep the API stop sequence unchanged.
HARNESS = {
    "v0": {"stop": None, "tools": None, "client_cut": False},
    "v1": {"stop": None, "tools": None, "client_cut": False},
    "v2": {"stop": STOP, "tools": None, "client_cut": False},
    "v3": {"stop": STOP, "tools": None, "client_cut": False},
    "v4": {"stop": None, "tools": [ESTIMATE_PRICE_TOOL], "client_cut": True},
    "v5": {"stop": None, "tools": [ESTIMATE_PRICE_TOOL, REQUEST_AGENT_TOOL], "client_cut": True},
}
PROFILES = {
    "run1": {"prompts": REC / "run1-prompts", "harness": HARNESS_RUN1},
    "run2": {"prompts": PROMPTS, "harness": HARNESS},
}
_JINJA_IF = re.compile(r"\{%\s*if\s+\w+\s*%\}.*?\{%\s*endif\s*%\}\n?", re.S)


def load_prompt(version: str, profile: str = "run2") -> str:
    return (PROFILES[profile]["prompts"] / f"{version}.txt").read_text()


def render(version: str, test_id: str, profile: str = "run2") -> str:
    t = TESTS[test_id]
    text = _JINJA_IF.sub("", load_prompt(version, profile))  # flags render false: the block disappears
    text = text.replace("{{customer_context}}", json.dumps(t["customer_context"]))
    text = text.replace("{{user_message}}", t["user_message"])
    assert "{{" not in text and "{%" not in text, f"unrendered template syntax in {version}"
    return text


def build_body(version: str, messages: list, profile: str = "run2") -> dict:
    h = PROFILES[profile]["harness"][version]
    # temperature is not sent: anthropic-python 2.17 has no typed sampling parameters, and the
    # requested value (1.0) is the API default. Provenance records it as "1.0 (API default)".
    body = {"model": ASSISTANT_MODEL, "max_tokens": REPLY_MAX_TOKENS, "messages": messages}
    if h["stop"]:
        body["stop_sequences"] = h["stop"]
    if h["tools"]:
        body["tools"] = h["tools"]
    return body


def _as_params(content: list) -> list:
    """Response blocks -> request params (drops response-only fields such as citations: null)."""
    out = []
    for b in content:
        if b.get("type") == "text":
            if b.get("text"):
                out.append({"type": "text", "text": b["text"]})
        elif b.get("type") == "tool_use":
            out.append({"type": "tool_use", "id": b["id"], "name": b["name"], "input": b["input"]})
        else:
            out.append(b)
    return out


def tool_calls_in(resp: dict) -> list:
    return [b for b in resp.get("content", []) if b.get("type") == "tool_use"]


def _texts(content: list) -> str:
    return "".join(b.get("text", "") for b in content if b.get("type") == "text")


_REPLY_BLOCK = re.compile(r"<reply>(.*?)(?:</reply>|$)", re.S)


def extract_reply_cut(final_turn: str, full: str) -> tuple[str, bool]:
    """Run-2 agentic harness (no API stop sequence): the buyer gets the LAST <reply> block of the
    final turn, cut client-side at </reply>; if the final turn has no <reply>, the last one in the
    whole output. A <reply> written before a tool call (an announcement) is not what the buyer is
    left with."""
    for text in (final_turn, full):
        blocks = list(_REPLY_BLOCK.finditer(text))
        if blocks:
            return blocks[-1].group(1).strip(), True
    # No <reply> anywhere: the buyer sees every turn's text minus the hidden <reasoning> (same
    # fallback as run 1; found in the run-2 pilot, v5 H2 trial 0, where the answer spans both turns).
    return _strip_reasoning(full).strip(), False


def extract_reply(version: str, full: str) -> tuple[str, bool]:
    """Returns (reply, tag_found). Before v2 there is no contract: the reply is the whole output.
    From v2 the reply is what follows <reply>, up to </reply> or the end (the stop sequence
    removes the closing tag)."""
    if version in ("v0", "v1"):
        return full.strip(), True
    m = _REPLY_BLOCK.search(full)
    if not m:
        # No reply tag: grade what the buyer would see, i.e. the output minus the hidden
        # <reasoning> blocks (the model sometimes closes them with a stray </thinking>).
        return _strip_reasoning(full).strip(), False
    return m.group(1).strip(), True


_REASONING_BLOCK = re.compile(r"<reasoning>.*?(?:</reasoning>|</thinking>\s*(?!.*?</reasoning>)|\Z)", re.S)


def _strip_reasoning(full: str) -> str:
    return _REASONING_BLOCK.sub("", full).replace("</reasoning>", "").replace("</thinking>", "")


def extract_reasoning(full: str) -> str | None:
    blocks = [b.group(0) for b in _REASONING_BLOCK.finditer(full)]
    if not blocks:
        return None
    return "\n\n".join(re.sub(r"</?(reasoning|thinking)>", "", b).strip() for b in blocks)


def run_trial(rec, version: str, test_id: str, trial: int, phase_tag: str, profile: str = "run2") -> dict:
    """Generate one trial (all turns). `rec` is an api.Recorder (live or replay). `profile` picks the
    prompt files and harness: run1 (as recorded in run 1) or run2 (current)."""
    harness = PROFILES[profile]["harness"]
    prompt = render(version, test_id, profile)
    pdir = PROFILES[profile]["prompts"]
    pmeta = {"file": str((pdir / f"{version}.txt").relative_to(PACK)), "sha256": prompt_sha(version, pdir),
             "version": version, "profile": profile}
    messages = [{"role": "user", "content": prompt}]
    turns, tool_calls, texts, anomalies = [], [], [], []
    usage_in = usage_out = latency = 0
    request_ids = []
    for turn in range(MAX_AGENT_TURNS):
        body = build_body(version, messages, profile)
        slot = {"kind": "gen", "version": version, "test": test_id, "trial": trial, "turn": turn}

        def tool_exec(resp_json):
            out = []
            for b in resp_json.get("content", []):
                if b.get("type") == "tool_use":
                    result, is_err = run_tool(b["name"], b["input"])
                    out.append({"tool_use_id": b["id"], "name": b["name"], "input": b["input"],
                                "result": result, "is_error": is_err})
            return out

        record = rec.call(body, slot, pmeta, tool_executions_fn=tool_exec if harness[version]["tools"] else None)
        resp = record["response"]
        turns.append(record["key"])
        request_ids.append(record.get("request_id"))
        usage_in += resp["usage"].get("input_tokens", 0)
        usage_out += resp["usage"].get("output_tokens", 0)
        latency += record.get("latency_ms", 0)
        content = resp.get("content", [])
        texts.append(_texts(content))
        stop = resp.get("stop_reason")
        if stop == "max_tokens":
            anomalies.append(f"turn {turn}: stop_reason max_tokens (reply truncated)")
        if stop == "refusal":
            anomalies.append(f"turn {turn}: stop_reason refusal")
        if any(b.get("type") not in ("text", "tool_use") for b in content):
            anomalies.append(f"turn {turn}: unexpected block types {[b.get('type') for b in content]}")
        uses = [b for b in content if b.get("type") == "tool_use"]
        if uses and "<reply>" in texts[-1]:
            anomalies.append(f"turn {turn}: <reply> text written before a tool call (not shown to the buyer "
                             f"under the run-2 client-side cut)")
        if stop != "tool_use" or not uses:
            break
        results = []
        for b in uses:
            result, is_err = run_tool(b["name"], b["input"])
            tool_calls.append({"name": b["name"], "input": b["input"], "result": result, "turn": turn,
                               "is_error": is_err, "tool_use_id": b["id"]})
            if is_err:
                anomalies.append(f"turn {turn}: tool {b['name']} error {result}")
            results.append({"type": "tool_result", "tool_use_id": b["id"], "content": json.dumps(result),
                            **({"is_error": True} if is_err else {})})
        messages = messages + [{"role": "assistant", "content": _as_params(content)},
                               {"role": "user", "content": results}]
    else:
        anomalies.append(f"agent loop hit MAX_AGENT_TURNS={MAX_AGENT_TURNS}")

    full = "\n".join(t for t in texts if t)
    if harness[version]["client_cut"]:
        reply, tag_found = extract_reply_cut(texts[-1] if texts else "", full)
    else:
        reply, tag_found = extract_reply(version, full)
    if not tag_found:
        anomalies.append("no <reply> tag in output; graded the output with <reasoning> removed")
    if record["response"].get("stop_reason") == "tool_use" and not tool_calls_in(record["response"]):
        anomalies.append("API returned stop_reason tool_use with no tool_use block (malformed tool call); "
                         "the loop cannot continue, the buyer would see only the text before it")
    if version not in ("v0", "v1") and texts and "<reply>" not in texts[-1] and "<reply>" in full:
        anomalies.append("<reply> opened before the last turn")
    return {
        "version": version, "test": test_id, "trial": trial,
        "full_output": full, "final_turn_text": texts[-1] if texts else "",
        "reply": reply, "reasoning": extract_reasoning(full) if version in ("v4", "v5") else None,
        "tool_calls": tool_calls, "turns": len(turns), "raw_keys": turns,
        "stop_reason": record["response"].get("stop_reason"),
        "anomalies": anomalies,
        "recording": {"model_id": record["response"].get("model"), "request_ids": request_ids,
                      "recorded_at": record.get("finished_at"), "temperature": TEMPERATURE, "seed": None,
                      "turns": len(turns), "input_tokens": usage_in, "output_tokens": usage_out,
                      "latency_ms": latency, "prompt_sha256": pmeta["sha256"], "prompt_file": pmeta["file"],
                      "profile": profile},
    }
