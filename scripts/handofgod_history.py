"""Capture public in-game observations for one fixed MightPulse UID."""
from datetime import datetime, timezone
from pathlib import Path
import math

UID = "97262899"
PATH = Path(__file__).resolve().parent.parent / "web/data/handofgod.json"
FIELDS = ("nick_name", "kid", "power", "town_center_level", "vip", "x", "y", "kills")

def capture(client, history, now):
    from mightpulse_import import ImportBlocked
    data = client.get(f"/players/{UID}?id_type=uid&include=base")
    player = data.get("player")
    if not isinstance(player, dict) or str(player.get("uid", data.get("uid"))) != UID:
        raise ImportBlocked("HandofGod UID mismatch; observation discarded.")
    if history.get("uid") != UID or history.get("version") != 1:
        raise ImportBlocked("Unexpected HandofGod history schema.")
    row = {"source": "MightPulse", "recorded_at": now.astimezone(timezone.utc).isoformat(),
           "observed_at": data.get("cached_at"), "age_seconds": data.get("age_seconds"),
           "fresh": data.get("fresh")}
    for field in FIELDS:
        value = player.get(field)
        if isinstance(value, (str, int, float)) and not isinstance(value, bool):
            row[{"nick_name":"name","kid":"kingdom"}.get(field, field)] = value
    for axis in ("x", "y"):
        value = row.get(axis)
        if not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
            row.pop(axis, None)
    alliance = player.get("alliance")
    if isinstance(alliance, dict):
        row["alliance"] = alliance.get("abbr")
    governor = player.get("governor_id", player.get("fid", data.get("governor_id")))
    if governor is not None:
        row["governor_id"] = str(governor)
    rows = history.get("observations", [])
    # Repeated cache responses are not independent observations.
    if rows and row.get("observed_at") and any(
        old.get("source") == "MightPulse" and old.get("observed_at") == row["observed_at"]
        for old in rows
    ):
        return history
    return {**history, "observations": [*rows, row]}

ALT_ID = "441730459"
ALT_PATH = PATH.with_name("handofgod-alt.json")

def capture_alt(client, history, now):
    from mightpulse_import import ImportBlocked
    data = client.get(f"/players/{ALT_ID}?id_type=governor_id&include=base")
    player = data.get("player")
    if not isinstance(player, dict) or str(data.get("governor_id", player.get("governor_id", player.get("fid")))) != ALT_ID:
        raise ImportBlocked("HoG alt governor ID mismatch; observation discarded.")
    if history.get("governor_id") != ALT_ID or history.get("version") != 1:
        raise ImportBlocked("Unexpected HoG alt history schema.")
    row = {"source": "MightPulse", "recorded_at": now.astimezone(timezone.utc).isoformat(),
           "observed_at": data.get("cached_at"), "age_seconds": data.get("age_seconds"),
           "fresh": data.get("fresh"), "governor_id": ALT_ID}
    for field in FIELDS:
        value = player.get(field)
        if isinstance(value, (str, int, float)) and not isinstance(value, bool):
            row[{"nick_name":"name","kid":"kingdom"}.get(field, field)] = value
    for axis in ("x", "y"):
        value = row.get(axis)
        if not isinstance(value, (int, float)) or not math.isfinite(value) or value < 0:
            row.pop(axis, None)
    alliance = player.get("alliance")
    if isinstance(alliance, dict):
        row["alliance"] = alliance.get("abbr")
    rows = history.get("observations", [])
    if row.get("observed_at") and any(old.get("source") == "MightPulse" and old.get("observed_at") == row["observed_at"] for old in rows):
        return history
    return {**history, "observations": [*rows, row]}
