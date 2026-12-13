import unittest
from datetime import timedelta
from test_mightpulse_import import NOW, owner_env, policy
from mightpulse_import import Policy, reserve_budget, ImportBlocked, authorize
from handofgod_refresh import execute, eligibility

class HourlyHandofGodTests(unittest.TestCase):
    def test_shared_budget_independent_cooldowns(self):
        p=Policy.read(policy())
        env=owner_env()
        first=reserve_budget({},p,env,NOW,103)
        hog={**env,"GITHUB_RUN_ID":"201"}
        second=reserve_budget(first,p,hog,NOW+timedelta(minutes=5),1,scope="hog")
        self.assertEqual(second["reserved_calls"],104)
        with self.assertRaisesRegex(ImportBlocked,"cooldown"):
            reserve_budget(second,p,{**hog,"GITHUB_RUN_ID":"202"},NOW+timedelta(minutes=6),1,scope="hog")
        third=reserve_budget(second,p,{**env,"GITHUB_RUN_ID":"203"},NOW+timedelta(hours=1),103)
        self.assertEqual(third["reserved_calls"],207)
    def test_schedule_scope(self):
        env={**owner_env(),"GITHUB_EVENT_NAME":"schedule","MIGHTPULSE_SCHEDULE":"3,23,43 * * * *"}
        authorize(env,"hog")
        with self.assertRaises(ImportBlocked):
            authorize(env)
    def test_single_call_after_reservation(self):
        reservations=[]
        calls=[]
        def transport(path,key):
            self.assertEqual(len(reservations),1)
            calls.append(path)
            return {"cached_at":"2026-12-12T16:00:00Z","player":{"uid":97262899,"x":612,"y":1032,"power":53700000}}
        result=execute(owner_env(),policy(),{},{"uid":"97262899","version":1,"observations":[]},NOW,reservations.append,transport)
        self.assertEqual(reservations[0]["reserved_calls"],1)
        self.assertEqual(calls,["/players/97262899?id_type=uid&include=base"])
        self.assertEqual(result["observations"][0]["x"],612)

    def test_two_character_refresh(self):
        reservations=[]
        calls=[]
        def transport(path,key):
            self.assertEqual(reservations[0]["reserved_calls"],2)
            calls.append(path)
            if "441730459" in path:
                return {"cached_at":123,"player":{"governor_id":441730459,"nick_name":"Renamed","x":769,"y":719}}
            return {"cached_at":123,"player":{"uid":97262899,"x":612,"y":1032}}
        main,alt=execute(owner_env(),policy(),{},{"uid":"97262899","version":1,"observations":[]},NOW,reservations.append,transport,alt_history={"governor_id":"441730459","version":1,"observations":[]})
        self.assertEqual(len(calls),2)
        self.assertEqual(alt["observations"][0]["name"],"Renamed")
        self.assertEqual(main["observations"][0]["x"],612)

    def test_gate_cooldown_and_budget(self):
        env=owner_env()
        self.assertEqual(eligibility(env,policy(),{},NOW),"ready")
        ledger=reserve_budget({},Policy.read(policy()),env,NOW,2,scope="hog")
        next_env={**env,"GITHUB_RUN_ID":"999"}
        self.assertEqual(eligibility(next_env,policy(),ledger,NOW+timedelta(minutes=20)),"cooldown")
        self.assertEqual(eligibility(next_env,policy(),ledger,NOW+timedelta(hours=1)),"ready")
        full={**ledger,"reserved_calls":500}
        self.assertEqual(eligibility(next_env,policy(),full,NOW+timedelta(hours=1)),"budget")
