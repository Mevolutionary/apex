"""Tests for the Apex -> Cairn link. They use a fake Firestore and never go online (urlopen is blocked).
Run: python3 -m unittest discover tools/cairn
"""
import datetime as dt
import json
import os
import re
import stat
import tempfile
import unittest
import urllib.request
from unittest import mock

import apex_cairn as ac

TZ = dt.timezone(dt.timedelta(hours=11))
NOW = dt.datetime(2026, 12, 12, 7, 41, 0, tzinfo=TZ)


def ms(y, mo, d, h=0, mi=0):
    return int(dt.datetime(y, mo, d, h, mi, tzinfo=TZ).timestamp() * 1000)


def fs(v):
    """plain value -> Firestore REST value"""
    if v is None:
        return {"nullValue": None}
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if isinstance(v, str):
        return {"stringValue": v}
    if isinstance(v, list):
        return {"arrayValue": {"values": [fs(x) for x in v]}} if v else {"arrayValue": {}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": {k: fs(x) for k, x in v.items()}}}
    raise TypeError(v)


def workout(i, name, start, n_ex=3, prs=0, cardio=0):
    w = {"id": i, "name": name, "start": start, "end": start + 3600000,
         "exercises": [{"exId": "bench", "sets": [{"w": 60.0, "r": 8}]} for _ in range(n_ex)],
         "prs": [{"exId": "bench", "type": "Heaviest", "kg": 60.0} for _ in range(prs)]}
    if cardio:
        w["cardio"] = [{"k": "run"} for _ in range(cardio)]
    return w


class FakeFirebase:
    """Just enough of the token, batchGet and runQuery REST endpoints. Records every call."""

    def __init__(self, uid="u1"):
        self.uid = uid
        self.docs = {}   # id -> (value, u ms)
        self.calls = []
        self.deny = False
        self.down = False
        self.bad_refresh = False
        self.expire_next = False
        self.clock = 1_000_000

    def put(self, did, value):
        self.clock += 1000
        self.docs[did] = (value, self.clock)

    def _doc(self, did):
        value, u = self.docs[did]
        f = {k: fs(x) for k, x in value.items()}
        f["u"] = {"timestampValue": ac.ms_ts(u)}
        return {"name": "projects/%s/databases/(default)/documents/users/%s/data/%s" % (ac.PROJECT, self.uid, did), "fields": f}

    def __call__(self, method, url, body=None, headers=None, form=False):
        self.calls.append(url)
        if self.down:
            raise ac.Transient("URLError")
        if url.startswith(ac.TOKEN_BASE):
            if self.bad_refresh:
                return 400, {"error": {"message": "TOKEN_EXPIRED"}}
            return 200, {"id_token": "idtok", "expires_in": "3600", "user_id": self.uid, "refresh_token": body["refresh_token"]}
        if url.startswith(ac.AUTH_BASE):
            if body["password"] == "right":
                return 200, {"refreshToken": "r" * 40, "localId": self.uid}
            return 400, {"error": {"message": "INVALID_LOGIN_CREDENTIALS"}}
        assert headers["Authorization"] == "Bearer idtok"
        if self.expire_next:
            self.expire_next = False
            return 401, {"error": {"message": "expired"}}
        if self.deny:
            return 403, {"error": {"status": "PERMISSION_DENIED"}}
        if url.endswith(":batchGet"):
            out = []
            for name in body["documents"]:
                assert "/users/%s/data/" % self.uid in name
                did = name.rsplit("/", 1)[1]
                out.append({"found": self._doc(did)} if did in self.docs else {"missing": name})
            return 200, out
        if url.endswith(":runQuery"):
            since = ac.ts_ms(body["structuredQuery"]["where"]["fieldFilter"]["value"]["timestampValue"])
            out = [{"document": self._doc(d), "readTime": "x"} for d, (_, u) in self.docs.items() if u > since]
            return 200, out or [{"readTime": "x"}]
        raise AssertionError("unexpected call " + url)


def no_network(*a, **k):
    raise AssertionError("tests must not go online")


class Base(unittest.TestCase):
    def setUp(self):
        p = mock.patch.object(urllib.request, "urlopen", no_network)
        p.start()
        self.addCleanup(p.stop)
        k = mock.patch.dict(os.environ, {"APEX_CAIRN_KEY": "AIza" + "k" * 35})
        k.start()
        self.addCleanup(k.stop)
        kc = mock.patch.object(ac.subprocess, "run", side_effect=AssertionError("tests must not touch the Keychain"))
        kc.start()
        self.addCleanup(kc.stop)
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "Cairn", "links")

    def read_out(self):
        with open(os.path.join(self.out, "apex.json")) as f:
            return json.load(f)


class Decode(Base):
    def test_values(self):
        v = {"a": 1, "b": 2.5, "c": "x", "d": True, "e": None, "f": [1, {"g": "h"}], "i": []}
        self.assertEqual(ac.fs_value(fs(v)), v)

    def test_timestamps(self):
        self.assertEqual(ac.ts_ms("2026-12-11T20:41:00.123456789Z"), ms(2026, 12, 12, 7, 41) + 123)
        self.assertEqual(ac.ts_ms(ac.ms_ts(1765486860123)), 1765486860123)
        self.assertEqual(ac.ts_ms("junk"), 0)


class State(Base):
    def wk(self, *ws):
        return {"wk_2026-12": {"list": list(ws)}}

    def test_no_workout_today(self):
        s = ac.build_state(self.wk(workout("a", "Legs", ms(2026, 12, 11, 18))), NOW)
        self.assertIsNone(s["session"])
        self.assertEqual(s["url"], ac.APP_URL)
        self.assertNotIn("weight_kg", s)

    def test_finished_today(self):
        docs = self.wk(workout("a", "Pull day", ms(2026, 12, 12, 6), n_ex=4, prs=1),
                       workout("b", "Push day", ms(2026, 12, 12, 6, 30), n_ex=5, prs=2, cardio=1))
        docs["active"] = {"w": None}
        self.assertEqual(ac.build_state(docs, NOW)["session"],
                         {"name": "Push day", "exercises": 6, "prs": 3, "done": True})

    def test_in_progress_wins_and_counts_earlier_prs(self):
        docs = self.wk(workout("a", "Pull day", ms(2026, 12, 12, 6), prs=1))
        docs["active"] = {"w": workout("b", "  ", ms(2026, 12, 12, 7, 20), n_ex=2)}
        self.assertEqual(ac.build_state(docs, NOW)["session"],
                         {"name": "Workout", "exercises": 2, "prs": 1, "done": False})

    def test_just_finished_not_counted_twice(self):
        w = workout("a", "Push day", ms(2026, 12, 12, 6), prs=1)
        docs = self.wk(w)
        docs["active"] = {"w": dict(w, prs=[])}   # 'active' clears about 1.5 s after the workout lands
        self.assertEqual(ac.build_state(docs, NOW)["session"]["done"], True)

    def test_open_from_last_night_counts_but_forgotten_one_does_not(self):
        late = {"active": {"w": workout("a", "Late", ms(2026, 12, 11, 23, 50))}}
        self.assertEqual(ac.build_state(late, dt.datetime(2026, 12, 12, 0, 30, tzinfo=TZ))["session"]["name"], "Late")
        old = {"active": {"w": workout("a", "Old", ms(2026, 12, 9, 18))}}
        self.assertIsNone(ac.build_state(old, NOW)["session"])

    def test_weight_and_week_change(self):
        docs = {"weights": {"list": [{"d": "2026-12-11", "kg": 72.4}, {"d": "2026-12-01", "kg": 73.5},
                                     {"d": "2026-12-04", "kg": 72.8}, {"d": "2026-12-06", "kg": 72.6, "p": 1}]}}
        s = ac.build_state(docs, NOW)
        self.assertEqual(s["weight_kg"], 72.4)
        self.assertEqual(s["weight_change_kg"], -0.4)   # against 2026-12-04, the last weigh-in 7+ days before

    def test_no_change_when_previous_weigh_in_is_too_old(self):
        docs = {"weights": {"list": [{"d": "2026-11-01", "kg": 75}, {"d": "2026-12-11", "kg": 72.4}]}}
        s = ac.build_state(docs, NOW)
        self.assertEqual(s["weight_kg"], 72.4)
        self.assertNotIn("weight_change_kg", s)

    def test_link_doc(self):
        d = ac.link_doc({"session": None}, NOW)
        self.assertEqual(d, {"v": 1, "app": "apex", "updated": "2026-12-12T07:41:00+11:00", "every": 60,
                             "state": {"session": None}})


class Plan(Base):
    """NOW is Saturday 12 December 2026, so a Monday week starts on the 7th and a Sunday week on the 6th."""

    def docs(self, *starts, settings=None):
        d = {"settings": {"settings": settings if settings is not None else {"unit": "kg"}}}
        for i, st in enumerate(starts):
            t = dt.datetime.fromtimestamp(st / 1000, TZ)
            d.setdefault("wk_%04d-%02d" % (t.year, t.month), {"list": []})["list"].append(workout("w%d" % i, "X", st))
        return d

    def test_default_split_counts_this_week_only(self):
        d = self.docs(ms(2026, 12, 6, 20), ms(2026, 12, 7, 0), ms(2026, 12, 9, 18))
        self.assertEqual(ac.build_state(d, NOW)["plan"], {"next": "Upper B", "week_done": 2, "week_goal": 4})

    def test_sunday_week(self):
        d = self.docs(ms(2026, 12, 6, 20), ms(2026, 12, 9, 18), settings={"pers": {"week": "sun"}})
        self.assertEqual(ac.build_plan(d, NOW)["week_done"], 2)
        sunday = dt.datetime(2026, 12, 13, 9, tzinfo=TZ)
        self.assertEqual(ac.build_plan(d, sunday)["week_done"], 0)

    def test_own_order(self):
        c = {"days": 3, "order": {"3": [2, 0, 1]}}
        self.assertEqual(ac.build_plan(self.docs(settings={"coach": c}), NOW), {"next": "Full body C", "week_done": 0, "week_goal": 3})
        for bad in ([0, 0, 1], [0, 1], "x", None, [2, 0, None]):   # as in Apex: a broken order means the usual one
            c["order"]["3"] = bad
            self.assertEqual(ac.build_plan(self.docs(settings={"coach": c}), NOW)["next"], "Full body A")

    def test_goes_round_again_after_the_goal(self):
        d = self.docs(*[ms(2026, 12, 7 + i, 18) for i in range(3)], settings={"coach": {"days": 2}})
        self.assertEqual(ac.build_plan(d, NOW), {"next": "Full body B", "week_done": 3, "week_goal": 2})

    def test_week_across_two_months(self):
        now = dt.datetime(2027, 1, 2, 9, tzinfo=TZ)   # a Saturday
        self.assertEqual(ac.month_keys(now), ["wk_2026-12", "wk_2027-01"])
        d = self.docs(ms(2026, 12, 29, 18), ms(2027, 1, 1, 18))
        self.assertEqual(ac.build_plan(d, now)["week_done"], 2)

    def test_nothing_without_settings(self):
        self.assertNotIn("plan", ac.build_state({}, NOW))

    def test_names_match_apex(self):
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "coach.js"), encoding="utf-8") as f:
            line = next(x for x in f if x.startswith("const SPLITS="))
        found = {int(k): re.findall(r"'([^']+)'", v) for k, v in re.findall(r"(\d):\[([^\]]*)\]", line)}
        self.assertEqual(found, ac.SPLITS)


class Write(Base):
    def test_creates_folder_and_file_privately(self):
        ac.write_link(ac.link_doc({"session": None}, NOW), self.out)
        self.assertEqual(stat.S_IMODE(os.stat(self.out).st_mode), 0o700)
        self.assertEqual(stat.S_IMODE(os.stat(os.path.join(self.out, "apex.json")).st_mode), 0o600)
        self.assertEqual(os.listdir(self.out), ["apex.json"])
        self.assertEqual(self.read_out()["app"], "apex")

    def test_replaces_and_cleans_leftover_tmp(self):
        os.makedirs(self.out)
        victim = os.path.join(self.tmp.name, "victim")
        with open(victim, "w") as f:
            f.write("keep")
        os.symlink(victim, os.path.join(self.out, "apex.json.tmp"))
        os.symlink(victim, os.path.join(self.out, "apex.json"))
        ac.write_link(ac.link_doc({"session": None}, NOW), self.out)
        with open(victim) as f:
            self.assertEqual(f.read(), "keep")
        self.assertFalse(os.path.islink(os.path.join(self.out, "apex.json")))
        self.assertEqual(sorted(os.listdir(self.out)), ["apex.json"])

    def test_refuses_symlinked_folder(self):
        real = os.path.join(self.tmp.name, "elsewhere")
        os.makedirs(real)
        os.makedirs(os.path.dirname(self.out))
        os.symlink(real, self.out)
        with self.assertRaises(RuntimeError):
            ac.write_link(ac.link_doc({}, NOW), self.out)
        self.assertEqual(os.listdir(real), [])


class Loop(Base):
    def run_with(self, fb, rounds, now=NOW, token="t" * 40, saved=None):
        t = [0]

        def clock():
            return t[0]

        def sleep(s):
            t[0] += s
        return ac.run(http=fb, token_get=lambda: token, token_set=(saved.append if saved is not None else None),
                      out_dir=self.out, now_fn=lambda: now, clock=clock, sleep=sleep, max_rounds=rounds)

    def test_full_read_then_only_changes(self):
        fb = FakeFirebase()
        fb.put("weights", {"list": [{"d": "2026-12-11", "kg": 72.4}]})
        fb.put("active", {"w": workout("x", "Push day", ms(2026, 12, 12, 7), n_ex=6)})
        fb.put("fd_2026-12", {"days": {}})
        fb.put("settings", {"settings": {"coach": {"days": 5}}, "custom": [], "routines": []})
        self.run_with(fb, 1)
        out = self.read_out()
        self.assertEqual(out["state"]["session"], {"name": "Push day", "exercises": 6, "prs": 0, "done": False})
        self.assertEqual(out["state"]["plan"], {"next": "Upper", "week_done": 0, "week_goal": 5})
        self.assertEqual(out["every"], 60)
        self.assertTrue(fb.calls[-1].endswith(":batchGet"))
        self.assertFalse(any("fd_" in c for c in fb.calls))

    def test_finishing_shows_done_with_prs(self):
        fb = FakeFirebase()
        fb.put("active", {"w": workout("x", "Push day", ms(2026, 12, 12, 7), n_ex=6)})
        t = [0]
        store = ac.Store(fb, ac.Auth(fb, "t" * 40, clock=lambda: t[0]))
        store.refresh(NOW, lambda: t[0])
        fb.put("wk_2026-12", {"list": [workout("x", "Push day", ms(2026, 12, 12, 7), n_ex=6, prs=1)]})
        fb.put("active", {"w": None})
        t[0] += 60
        n_calls = len(fb.calls)
        docs = store.refresh(NOW, lambda: t[0])
        self.assertTrue(fb.calls[-1].endswith(":runQuery"))
        self.assertEqual(len(fb.calls), n_calls + 1)
        self.assertEqual(ac.build_state(docs, NOW)["session"], {"name": "Push day", "exercises": 6, "prs": 1, "done": True})

    def test_expired_id_token_is_renewed(self):
        fb = FakeFirebase()
        fb.expire_next = True
        self.run_with(fb, 1)
        self.assertEqual(sum(1 for c in fb.calls if c.startswith(ac.TOKEN_BASE)), 2)
        self.assertIsNone(self.read_out()["state"]["session"])

    def test_lost_sign_in_turns_row_off_and_stops(self):
        fb = FakeFirebase()
        fb.bad_refresh = True
        self.assertEqual(self.run_with(fb, 5), 0)
        self.assertEqual(self.read_out()["state"], {"running": False})
        self.assertEqual(len(fb.calls), 1)

    def test_denied_turns_row_off(self):
        fb = FakeFirebase()
        fb.deny = True
        self.run_with(fb, 1)
        self.assertEqual(self.read_out()["state"], {"running": False})

    def test_offline_leaves_last_file_to_go_stale(self):
        fb = FakeFirebase()
        self.run_with(fb, 1)
        before = self.read_out()
        fb.down = True
        self.run_with(fb, 3)
        self.assertEqual(self.read_out(), before)

    def test_not_signed_in(self):
        self.assertEqual(self.run_with(FakeFirebase(), 1, token=None), 0)
        self.assertEqual(self.read_out()["state"], {"running": False})


class SignIn(Base):
    def test_sign_in(self):
        fb = FakeFirebase()
        self.assertEqual(ac.sign_in(fb, "a@b.c", "right"), ("r" * 40, "u1"))
        with self.assertRaises(ac.AuthError):
            ac.sign_in(fb, "a@b.c", "wrong")

    def test_blocked_key_reason_is_shown(self):
        p = {"error": {"code": 403, "message": "Permission denied on the service.", "status": "PERMISSION_DENIED",
                       "details": [{"@type": "type.googleapis.com/google.rpc.ErrorInfo", "reason": "API_KEY_HTTP_REFERRER_BLOCKED"}]}}
        with self.assertRaises(ac.AuthError) as cm:
            ac.sign_in(lambda *a, **k: (403, p), "a@b.c", "x")
        self.assertIn("API_KEY_HTTP_REFERRER_BLOCKED", str(cm.exception))

    def test_token_format_checked_before_keychain(self):
        with mock.patch.object(ac.subprocess, "run") as run:
            with self.assertRaises(ac.AuthError):
                ac.kc_set("bad token\nwith newline")
            run.assert_not_called()

    def test_helper_key_is_used(self):
        fb = FakeFirebase()
        ac.sign_in(fb, "a@b.c", "right")
        self.assertTrue(fb.calls[-1].endswith("key=AIza" + "k" * 35))

    def test_saved_key_format_checked(self):
        with mock.patch.object(ac.getpass, "getpass", return_value="not-a-key"):
            self.assertEqual(ac.cmd_setkey(), 1)

    def test_plist(self):
        p = ac.plist_text("/x/apex_cairn.py")
        self.assertIn("<string>/x/apex_cairn.py</string>", p)
        self.assertIn(ac.LABEL, p)


if __name__ == "__main__":
    unittest.main()
