import sys
import unittest
from pathlib import Path
from datetime import datetime, timezone
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from handofgod_history import capture
from mightpulse_import import ImportBlocked
class Client:
    def __init__(self, uid=97262899):
        self.uid=uid
    def get(self, path):
        assert path == "/players/97262899?id_type=uid&include=base"
        return {"cached_at":"2026-12-12T16:00:00Z","player":{"uid":self.uid,"x":612,"y":1032,"power":53712345,"kid":2399,"alliance":{"abbr":"HoG"}}}
class HandofGodTests(unittest.TestCase):
    def test_capture_and_deduplicate(self):
        h={"uid":"97262899","version":1,"observations":[]}
        now=datetime.now(timezone.utc)
        result=capture(Client(),h,now)
        self.assertEqual(result["observations"][0]["power"],53712345)
        self.assertEqual(result["observations"][0]["x"],612)
        self.assertEqual(capture(Client(),result,now),result)
    def test_wrong_uid(self):
        with self.assertRaises(ImportBlocked):
            capture(Client(123),{"uid":"97262899","version":1,"observations":[]},datetime.now(timezone.utc))
