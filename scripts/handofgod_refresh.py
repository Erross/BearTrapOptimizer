#!/usr/bin/env python3
"""Owner-only single-player refresh, sharing the alliance quota ledger."""
import os
import sys
from datetime import datetime, timezone
from mightpulse_import import (authorize, Policy, ImportBlocked, Client, reserve_budget,
    read_json, write_json, publish_file, redact, LEDGER_PATH, POLICY_PATH, http_json)
from handofgod_history import capture, PATH

def execute(env, raw_policy, ledger, history, now, persist, transport=http_json):
    authorize(env, "hog")
    policy = Policy.read(raw_policy)
    key = env.get("MIGHTPULSE_API_KEY", "")
    if not 16 <= len(key) <= 1024 or any(ord(c) < 32 for c in key):
        raise ImportBlocked("Missing or invalid private API key.")
    reservation = reserve_budget(ledger, policy, env, now, 1, scope="hog")
    persist(reservation)
    client = Client(key, 1, policy.calls_per_minute, transport)
    return redact(capture(client, history, now), key)

def main():
    try:
        def persist(value):
            write_json(LEDGER_PATH, value)
            publish_file(LEDGER_PATH, "Reserve one HandofGod API request")
        previous = read_json(PATH, {})
        updated = execute(dict(os.environ), read_json(POLICY_PATH, {}),
                          read_json(LEDGER_PATH, {}), previous, datetime.now(timezone.utc), persist)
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
