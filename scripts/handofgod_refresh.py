#!/usr/bin/env python3
"""Owner-only single-player refresh, sharing the alliance quota ledger."""
import os
import sys
from datetime import datetime, timezone
from mightpulse_import import (authorize, Policy, ImportBlocked, Client, reserve_budget,
    read_json, write_json, publish_file, redact, LEDGER_PATH, POLICY_PATH, http_json)
from handofgod_history import capture, PATH, capture_alt, ALT_PATH

def execute(env, raw_policy, ledger, history, now, persist, transport=http_json, alt_history=None, outcomes=None):
    authorize(env, "hog")
    policy = Policy.read(raw_policy)
    key = env.get("MIGHTPULSE_API_KEY", "")
    if not 16 <= len(key) <= 1024 or any(ord(c) < 32 for c in key):
        raise ImportBlocked("Missing or invalid private API key.")
    count = 2 if alt_history is not None else 1
    reservation = reserve_budget(ledger, policy, env, now, count, scope="hog")
    persist(reservation)
    client = Client(key, count, policy.calls_per_minute, transport)
    if alt_history is None:
        return redact(capture(client, history, now), key)
    results = []
    for fn, prior in ((capture, history), (capture_alt, alt_history)):
        try:
            value = redact(fn(client, prior, now), key)
            results.append(value)
            if outcomes is not None:
                outcomes.append('changed' if value != prior else 'unchanged')
        except Exception:
            print('A tracked character lookup failed; retaining previous observation.', file=sys.stderr)
            results.append(prior)
            if outcomes is not None:
                outcomes.append('failed')
    return tuple(results)

STATUS_PATH = PATH.with_name("handofgod-refresh-status.json")

def eligibility(env, raw_policy, ledger, now):
    authorize(env, "hog")
    try:
        reserve_budget(ledger, Policy.read(raw_policy), env, now, 2, scope="hog")
    except ImportBlocked as error:
        if str(error).startswith("Refresh cooldown active"):
            return "cooldown"
        if str(error).startswith("Daily import budget exhausted"):
            return "budget"
        raise
    return "ready"

def record_status(now, state, outcomes=None):
    old = read_json(STATUS_PATH, {})
    status = {**old, "version": 1, "last_check_at": now.isoformat(),
              "state": state, "run_id": os.environ.get("GITHUB_RUN_ID"),
              "trigger": os.environ.get("GITHUB_EVENT_NAME")}
    if outcomes is not None:
        status["last_attempt_at"] = now.isoformat()
        status["lookup_results"] = dict(zip(("main", "alt"), outcomes))
        status["map_preflight"] = os.environ.get("HOG_MAP_OUTCOME", "unknown")
        if all(x != "failed" for x in outcomes):
            status["last_success_at"] = now.isoformat()
        if any(x == "changed" for x in outcomes):
            status["last_changed_at"] = now.isoformat()
    write_json(STATUS_PATH, status)
    publish_file(STATUS_PATH, "Record HoG tracker check")

def gate():
    now = datetime.now(timezone.utc)
    state = eligibility(dict(os.environ), read_json(POLICY_PATH, {}),
                        read_json(LEDGER_PATH, {}), now)
    if state != "ready":
        record_status(now, state)
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
        output.write("ready=" + ("true" if state == "ready" else "false") + "\n")
    print("HoG preflight eligibility: " + state)
    return 0

def main():
    try:
        def persist(value):
            write_json(LEDGER_PATH, value)
            publish_file(LEDGER_PATH, "Reserve two HoG tracking API requests")
        previous = read_json(PATH, {})
        alt_previous = read_json(ALT_PATH, {})
        outcomes = []
        updated, alt_updated = execute(dict(os.environ), read_json(POLICY_PATH, {}),
                          read_json(LEDGER_PATH, {}), previous, datetime.now(timezone.utc), persist, alt_history=alt_previous, outcomes=outcomes)
        if alt_updated != alt_previous:
            write_json(ALT_PATH, alt_updated)
            publish_file(ALT_PATH, "Record HoG alt observation")
        if updated != previous:
            write_json(PATH, updated)
            publish_file(PATH, "Record HandofGod observation")
            print("New HandofGod observation saved.")
        else:
            print("Provider cache unchanged; existing history retained.")
        record_status(datetime.now(timezone.utc), "success" if all(x != "failed" for x in outcomes) else "partial" if any(x != "failed" for x in outcomes) else "failed", outcomes)
        return 0
    except ImportBlocked as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception:
        print("HandofGod refresh failed; existing history retained.", file=sys.stderr)
        return 1

if __name__ == "__main__":
    raise SystemExit(gate() if "--gate" in sys.argv else main())
