#!/usr/bin/env python3
"""Owner-only single-player refresh, sharing the alliance quota ledger."""
import os
import sys
from datetime import datetime, timezone
from mightpulse_import import (authorize, Policy, ImportBlocked, Client, reserve_budget,
    read_json, write_json, publish_file, redact, LEDGER_PATH, POLICY_PATH, http_json)
from handofgod_history import capture, PATH, capture_alt, ALT_PATH

def execute(env, raw_policy, ledger, history, now, persist, transport=http_json, alt_history=None):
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
            results.append(redact(fn(client, prior, now), key))
        except Exception:
            print('A tracked character lookup failed; retaining previous observation.', file=sys.stderr)
            results.append(prior)
    return tuple(results)

def main():
    try:
        def persist(value):
            write_json(LEDGER_PATH, value)
            publish_file(LEDGER_PATH, "Reserve two HoG tracking API requests")
        previous = read_json(PATH, {})
        alt_previous = read_json(ALT_PATH, {})
        updated, alt_updated = execute(dict(os.environ), read_json(POLICY_PATH, {}),
                          read_json(LEDGER_PATH, {}), previous, datetime.now(timezone.utc), persist, alt_history=alt_previous)
        if alt_updated != alt_previous:
            write_json(ALT_PATH, alt_updated)
            publish_file(ALT_PATH, "Record HoG alt observation")
        if updated != previous:
            write_json(PATH, updated)
            publish_file(PATH, "Record HandofGod observation")
            print("New HandofGod observation saved.")
        else:
            print("Provider cache unchanged; existing history retained.")
        return 0
    except ImportBlocked as error:
        print(str(error), file=sys.stderr)
        return 1
    except Exception:
        print("HandofGod refresh failed; existing history retained.", file=sys.stderr)
        return 1

if __name__ == "__main__":
    raise SystemExit(main())
