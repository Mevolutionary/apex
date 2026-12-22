#!/usr/bin/env python3
"""Apex -> Cairn link: tells Cairn (Asher's Mac dashboard) about today's Apex session.

Runs on the Mac as a background job (launchd). About once a minute it reads your own Apex documents from Firestore
(signed in as you), works out today's session, what's next this week and your weight, and writes
  ~/Library/Application Support/Cairn/links/apex.json
the way Cairn expects (apex.json.tmp, then rename; mode 0600; folder 0700; nothing else in Cairn's folder).

- Today's session means a workout you started or finished today (local time).
- The plan is what Home calls "Today's plan": the next session's name, and how many workouts you've done this week.
- Reads only these documents of yours: `active`, `weights`, `settings` and the `wk_YYYY-MM` months of the last seven
  days. It never writes to Firestore.
- Your password is never stored. Sign-in keeps a Firebase refresh token in your login Keychain (service "apex-cairn").
- Python 3.9 standard library only (works with /usr/bin/python3).

Commands:
  python3 apex_cairn.py install     sign in if needed, copy this script to ~/Library/Application Support/ApexCairn and start it
  python3 apex_cairn.py uninstall   stop it, remove the job and the Keychain item, and tell Cairn it is off
  python3 apex_cairn.py signin      sign in again (for example after changing your Apex password)
  python3 apex_cairn.py setkey      save a separate Google API key for this helper in the Keychain (asked for hidden)
  python3 apex_cairn.py status      show whether it is set up and how old Cairn's file is
  python3 apex_cairn.py once        read once and write the file (what the job does every minute)
  python3 apex_cairn.py run         the background loop (launchd runs this)

Tests: python3 -m unittest discover tools/cairn   (they use a fake Firestore; they never go online)
"""
import datetime as dt
import getpass
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

# Same public values as config.js (safe to publish; access is controlled by the Firestore rules in README.md).
WEB_KEY = "AIzaSyDE8YED-Kt5EbOO5KpPuw5dMHYnECekQ3g"
KEY_RE = re.compile(r"^AIza[0-9A-Za-z_\-]{35}$")
PROJECT = "apex-gym-tracker"
APP_URL = "https://mevolutionary.github.io/apex/"

EVERY = 60                 # seconds between rewrites; Cairn hides the row after 3 x EVERY without one
FULL_EVERY = 3600          # re-read the documents in full this often (catches deleted documents)
ACTIVE_MAX_AGE = 6 * 3600  # a workout still open from before today counts only if it started this recently

HOME = os.path.expanduser("~")
OUT_DIR = os.environ.get("APEX_CAIRN_DIR") or os.path.join(HOME, "Library", "Application Support", "Cairn", "links")
OUT_NAME = "apex.json"
TMP_NAME = "apex.json.tmp"
MAX_BYTES = 64 * 1024

AUTH_BASE = os.environ.get("APEX_CAIRN_AUTH_BASE") or "https://identitytoolkit.googleapis.com/v1"
TOKEN_BASE = os.environ.get("APEX_CAIRN_TOKEN_BASE") or "https://securetoken.googleapis.com/v1"
FS_BASE = os.environ.get("APEX_CAIRN_FS_BASE") or "https://firestore.googleapis.com/v1"

KC_SERVICE = "apex-cairn"
KC_ACCOUNT = "apex"       # the sign-in (refresh token)
KEY_ACCOUNT = "key"       # optional: this helper's own API key (if the website's key refuses it)
LABEL = "local.apex.cairn"
INSTALL_DIR = os.path.join(HOME, "Library", "Application Support", "ApexCairn")
PLIST = os.path.join(HOME, "Library", "LaunchAgents", LABEL + ".plist")
LOG = os.path.join(HOME, "Library", "Logs", "apex-cairn.log")


class Transient(Exception):
    """Network trouble or a server hiccup: keep the last file and try again later."""


class AuthError(Exception):
    """The saved sign-in no longer works: sign in again."""


class Denied(Exception):
    """Firestore refused the read (for example the account lost access)."""


def log(msg):
    print(time.strftime("%Y-%m-%d %H:%M:%S"), msg, flush=True)


# ---------- HTTP ----------

def http_json(method, url, body=None, headers=None, form=False, timeout=20):
    """Returns (status, parsed JSON or None). Raises Transient on network errors."""
    h = {"Accept": "application/json"}
    h.update(headers or {})
    data = None
    if body is not None:
        if form:
            data = urllib.parse.urlencode(body).encode()
            h["Content-Type"] = "application/x-www-form-urlencoded"
        else:
            data = json.dumps(body).encode()
            h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=h, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        try:
            raw = e.read()
            payload = json.loads(raw) if raw else None
        except ValueError:
            payload = None
        return e.code, payload
    except (urllib.error.URLError, OSError, ValueError) as e:
        raise Transient(type(e).__name__)


def err_message(payload):
    try:
        e = payload.get("error")
        if isinstance(e, dict):
            msg = str(e.get("message") or e.get("status") or "")
            # Google adds the real cause (for example API_KEY_HTTP_REFERRER_BLOCKED) in details[].reason
            reasons = [str(d.get("reason")) for d in (e.get("details") or []) if isinstance(d, dict) and d.get("reason")]
            return msg + (" [" + ", ".join(reasons) + "]" if reasons else "")
        return str(e or "")
    except AttributeError:
        return ""


# ---------- Keychain (the refresh token; never the password) ----------

TOKEN_RE = re.compile(r"^[A-Za-z0-9_\-.]{20,4096}$")


def kc_get(account=KC_ACCOUNT):
    r = subprocess.run(["security", "find-generic-password", "-s", KC_SERVICE, "-a", account, "-w"],
                       capture_output=True, text=True)
    t = r.stdout.strip()
    return t if r.returncode == 0 and t else None


def kc_set(token, account=KC_ACCOUNT, pattern=TOKEN_RE):
    if not pattern.match(token or ""):
        raise AuthError("unexpected format")
    # Sent on stdin (security -i) so the token never appears in the process list.
    subprocess.run(["security", "-i"], input="add-generic-password -U -s %s -a %s -w %s\n" % (KC_SERVICE, account, token),
                   capture_output=True, text=True)
    if kc_get(account) != token:
        raise RuntimeError("Could not save the sign-in to the Keychain.")


def kc_del(account=KC_ACCOUNT):
    subprocess.run(["security", "delete-generic-password", "-s", KC_SERVICE, "-a", account], capture_output=True)


_key = None


def api_key():
    """This helper's own key from the Keychain if one was saved (setkey), else the website's public key."""
    global _key
    env = os.environ.get("APEX_CAIRN_KEY")
    if env:
        return env
    if _key is None:
        _key = kc_get(KEY_ACCOUNT) or WEB_KEY
    return _key


# ---------- Sign-in ----------

class Auth:
    def __init__(self, http, refresh_token, save_token=None, clock=time.time):
        self.http = http
        self.refresh = refresh_token
        self.save_token = save_token
        self.clock = clock
        self.token = None
        self.uid = None
        self.expires = 0

    def id_token(self, force=False):
        if self.token and not force and self.clock() < self.expires - 120:
            return self.token
        st, p = self.http("POST", "%s/token?key=%s" % (TOKEN_BASE, api_key()),
                          {"grant_type": "refresh_token", "refresh_token": self.refresh}, form=True)
        if st == 200 and p and p.get("id_token"):
            self.token = p["id_token"]
            self.uid = p.get("user_id") or self.uid
            self.expires = self.clock() + int(p.get("expires_in") or 3600)
            new = p.get("refresh_token")
            if new and new != self.refresh:
                self.refresh = new
                if self.save_token:
                    self.save_token(new)
            return self.token
        if st in (400, 401, 403):
            raise AuthError(err_message(p) or "sign-in refused (%s)" % st)
        raise Transient("token %s" % st)


def sign_in(http, email, password):
    """Returns (refresh_token, uid). The password is used once and never kept."""
    st, p = http("POST", "%s/accounts:signInWithPassword?key=%s" % (AUTH_BASE, api_key()),
                 {"email": email, "password": password, "returnSecureToken": True})
    if st == 200 and p and p.get("refreshToken"):
        return p["refreshToken"], p.get("localId")
    msg = err_message(p)
    if "REFERER" in msg.upper() or "REFERRER" in msg.upper():
        raise AuthError("The Firebase web key only allows the Apex website (%s). In Google Cloud console > Credentials, "
                        "make a second API key for this helper (no website restriction; APIs: Identity Toolkit, "
                        "Token Service, Cloud Firestore) and put it in APEX_CAIRN_KEY." % msg)
    if "SERVICE_BLOCKED" in msg.upper():
        raise AuthError("The Firebase web key is not allowed to use this API (%s). Check the key's API restrictions "
                        "in Google Cloud console > Credentials." % msg)
    # unknown cause: show Google's whole error reply (it never contains the password or a token)
    raise AuthError("%s (HTTP %s). Google's reply: %s" % (msg or "sign-in failed", st, json.dumps(p)[:1500]))


# ---------- Firestore ----------

def fs_value(v):
    if not isinstance(v, dict):
        return None
    if "nullValue" in v:
        return None
    if "booleanValue" in v:
        return bool(v["booleanValue"])
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return float(v["doubleValue"])
    if "stringValue" in v:
        return v["stringValue"]
    if "timestampValue" in v:
        return v["timestampValue"]
    if "mapValue" in v:
        return {k: fs_value(x) for k, x in (v["mapValue"].get("fields") or {}).items()}
    if "arrayValue" in v:
        return [fs_value(x) for x in (v["arrayValue"].get("values") or [])]
    return None


def ts_ms(s):
    """RFC 3339 'YYYY-MM-DDTHH:MM:SS[.fffffffff]Z' -> epoch ms."""
    if not isinstance(s, str):
        return 0
    m = re.match(r"^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d+))?Z$", s)
    if not m:
        return 0
    base = dt.datetime.strptime(m.group(1), "%Y-%m-%dT%H:%M:%S").replace(tzinfo=dt.timezone.utc)
    frac = int((m.group(2) or "0")[:3].ljust(3, "0"))
    return int(base.timestamp()) * 1000 + frac


def ms_ts(ms):
    return dt.datetime.fromtimestamp(ms / 1000, dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f") + "Z"


def doc_from(d):
    """Firestore REST document -> (id, value dict, u in ms)."""
    did = d["name"].rsplit("/", 1)[1]
    val = {k: fs_value(x) for k, x in (d.get("fields") or {}).items()}
    return did, val, ts_ms(val.get("u"))


def month_keys(now):
    """The months the last seven days fall in: today's workouts, and every workout of this week."""
    days = (now.date(), now.date() - dt.timedelta(days=6))
    return sorted({"wk_%04d-%02d" % (d.year, d.month) for d in days})


class Store:
    """The few Apex documents the helper needs, read as the signed-in user. Read-only."""

    def __init__(self, http, auth):
        self.http = http
        self.auth = auth
        self.docs = {}
        self.mark = 0
        self.months = []
        self.last_full = 0

    def _root(self):
        return "projects/%s/databases/(default)/documents" % PROJECT

    def _call(self, method, url, body):
        for attempt in (0, 1):
            tok = self.auth.id_token(force=attempt == 1)
            st, p = self.http(method, url, body, {"Authorization": "Bearer " + tok})
            if st == 200:
                return p
            if st == 401 and attempt == 0:
                continue
            if st == 403:
                raise Denied(err_message(p) or "permission denied")
            if st == 401:
                raise AuthError(err_message(p) or "not signed in")
            raise Transient("firestore %s" % st)

    def wanted(self, did):
        return did in ("active", "weights", "settings") or did in self.months

    def full(self, now, clock):
        self.auth.id_token()
        self.months = month_keys(now)
        base = "%s/users/%s/data/" % (self._root(), self.auth.uid)
        names = [base + x for x in ["active", "weights", "settings"] + self.months]
        res = self._call("POST", "%s/%s:batchGet" % (FS_BASE, self._root()), {"documents": names}) or []
        docs, mark = {}, 0
        for r in res:
            if "found" in r:
                did, val, u = doc_from(r["found"])
                docs[did] = val
                mark = max(mark, u)
        self.docs = docs
        self.mark = max(self.mark, mark)
        self.last_full = clock()

    def changes(self):
        """Only documents changed since the newest one seen (1 read when nothing changed), as Apex itself does."""
        self.auth.id_token()
        parent = "%s/users/%s" % (self._root(), self.auth.uid)
        q = {"structuredQuery": {"from": [{"collectionId": "data"}],
                                 "where": {"fieldFilter": {"field": {"fieldPath": "u"}, "op": "GREATER_THAN",
                                                           "value": {"timestampValue": ms_ts(max(0, self.mark - 2000))}}}}}
        res = self._call("POST", "%s/%s:runQuery" % (FS_BASE, parent), q) or []
        n = 0
        for r in res:
            d = r.get("document") if isinstance(r, dict) else None
            if not d:
                continue
            did, val, u = doc_from(d)
            self.mark = max(self.mark, u)
            if self.wanted(did):
                self.docs[did] = val
                n += 1
        return n

    def refresh(self, now, clock=time.time):
        if self.months != month_keys(now) or clock() - self.last_full >= FULL_EVERY:
            self.full(now, clock)
        else:
            self.changes()
        return self.docs


# ---------- What Cairn sees ----------

def _num(x):
    try:
        f = float(x)
        return f if f == f else None
    except (TypeError, ValueError):
        return None


def _count(w):
    return len(w.get("exercises") or []) + len(w.get("cardio") or [])


# KEEP IN STEP with SPLITS, coachOrder() and nextDay() in coach.js, and weekStart() in index.html.
# Only the names and their order: which exercises a session holds is worked out in Apex alone.
SPLITS = {2: ["Full body A", "Full body B"], 3: ["Full body A", "Full body B", "Full body C"],
          4: ["Upper A", "Lower A", "Upper B", "Lower B"], 5: ["Upper", "Lower", "Push", "Pull", "Legs"],
          6: ["Push A", "Pull A", "Legs A", "Push B", "Pull B", "Legs B"]}


def _dict(x):
    return x if isinstance(x, dict) else {}


def build_plan(docs, now):
    """{'next': name, 'week_done': n, 'week_goal': n}, or None until the settings have been read."""
    if not _dict(docs.get("settings")).get("settings"):
        return None
    settings = _dict(docs["settings"]["settings"])
    coach = _dict(settings.get("coach"))
    goal = int(_num(coach.get("days")) or 4)
    if goal not in SPLITS:
        goal = 4
    names = SPLITS[goal]
    order = _dict(coach.get("order")).get(str(goal))
    if not isinstance(order, list) or sorted(map(str, order)) != sorted(map(str, range(goal))):
        order = range(goal)
    names = [names[int(i)] for i in order]
    # Not chosen in Apex: the phone's region decides there, which this Mac can't see. Monday, as in Australia.
    first = 6 if _dict(settings.get("pers")).get("week") == "sun" else 0
    today = now.date()
    start = today - dt.timedelta(days=(today.weekday() - first) % 7)
    n = 0
    for did, v in docs.items():
        if did.startswith("wk_"):
            for w in (v or {}).get("list") or []:
                st = _num(w.get("start"))
                if st and dt.datetime.fromtimestamp(st / 1000, now.tzinfo).date() >= start:
                    n += 1
    return {"next": names[n % goal], "week_done": n, "week_goal": goal}


def build_state(docs, now):
    """docs: {'active': {...}, 'weights': {...}, 'settings': {...}, 'wk_YYYY-MM': {...}}; now: an aware local datetime."""
    tz = now.tzinfo
    today = now.date()

    def day_of(ms):
        return dt.datetime.fromtimestamp(ms / 1000, tz).date()

    done = []
    for did, v in docs.items():
        if did.startswith("wk_"):
            for w in (v or {}).get("list") or []:
                st = _num(w.get("start"))
                if st and day_of(st) == today:
                    done.append(w)
    done.sort(key=lambda w: _num(w.get("start")) or 0)
    done_ids = {w.get("id") for w in done}
    prs = sum(len(w.get("prs") or []) for w in done)

    a = (docs.get("active") or {}).get("w")
    if a and a.get("id") not in done_ids:
        st = _num(a.get("start"))
        now_ms = now.timestamp() * 1000
        if not st or not (day_of(st) == today or 0 <= now_ms - st <= ACTIVE_MAX_AGE * 1000):
            a = None
    else:
        a = None

    session = None
    if a:
        session = {"name": (a.get("name") or "").strip() or "Workout", "exercises": _count(a), "prs": prs, "done": False}
    elif done:
        last = done[-1]
        session = {"name": (last.get("name") or "").strip() or "Workout", "exercises": _count(last), "prs": prs, "done": True}

    state = {"session": session}
    plan = build_plan(docs, now)
    if plan:
        state["plan"] = plan
    ws = [w for w in ((docs.get("weights") or {}).get("list") or [])
          if isinstance(w.get("d"), str) and (_num(w.get("kg")) or 0) > 0]
    ws.sort(key=lambda w: w["d"])
    if ws:
        latest = ws[-1]
        state["weight_kg"] = round(_num(latest["kg"]), 2)
        try:
            ld = dt.date.fromisoformat(latest["d"])
            # the change since the last weigh-in at least 7 days before the latest one (ignored if older than 14 days)
            base = [w for w in ws if (ld - dt.date.fromisoformat(w["d"])).days >= 7]
            if base and (ld - dt.date.fromisoformat(base[-1]["d"])).days <= 14:
                state["weight_change_kg"] = round(_num(latest["kg"]) - _num(base[-1]["kg"]), 2)
        except ValueError:
            pass
    state["url"] = APP_URL
    return state


def link_doc(state, now, every=EVERY):
    return {"v": 1, "app": "apex", "updated": now.isoformat(timespec="seconds"), "every": every, "state": state}


def write_link(doc, out_dir=None):
    """apex.json.tmp then rename onto apex.json: atomic, 0600, never through a symlink, folder 0700."""
    out_dir = out_dir or OUT_DIR
    if not os.path.lexists(out_dir):
        os.makedirs(out_dir, mode=0o700, exist_ok=True)
        os.chmod(out_dir, 0o700)
    st = os.lstat(out_dir)
    if stat.S_ISLNK(st.st_mode) or not stat.S_ISDIR(st.st_mode):
        raise RuntimeError("Cairn's links folder is not a plain folder; not writing.")
    data = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    if len(data) >= MAX_BYTES:
        raise RuntimeError("apex.json would be too large.")
    tmp = os.path.join(out_dir, TMP_NAME)
    try:
        os.unlink(tmp)  # a leftover from a crash (or a planted link): removing it never touches what it points at
    except FileNotFoundError:
        pass
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
    try:
        os.fchmod(fd, 0o600)
        os.write(fd, data)
        os.fsync(fd)
    finally:
        os.close(fd)
    os.replace(tmp, os.path.join(out_dir, OUT_NAME))  # rename replaces a link at apex.json itself, never its target


def write_off(out_dir=None, now=None):
    now = now or dt.datetime.now().astimezone()
    try:
        write_link(link_doc({"running": False}, now), out_dir)
    except (OSError, RuntimeError) as e:
        log("could not mark Cairn's row as off: %s" % type(e).__name__)


# ---------- Loop ----------

def run(http=http_json, token_get=kc_get, token_set=kc_set, out_dir=None,
        now_fn=lambda: dt.datetime.now().astimezone(), clock=time.time, sleep=time.sleep, max_rounds=None):
    tok = token_get()
    if not tok:
        log("not signed in; run: python3 apex_cairn.py install")
        write_off(out_dir)
        return 0
    auth = Auth(http, tok, token_set, clock)
    store = Store(http, auth)
    wait, rounds, last_err = EVERY, 0, None
    while max_rounds is None or rounds < max_rounds:
        rounds += 1
        now = now_fn()
        try:
            docs = store.refresh(now, clock)
            write_link(link_doc(build_state(docs, now), now), out_dir)
            if last_err:
                log("back in step")
            wait, last_err = EVERY, None
        except AuthError as e:
            log("sign-in no longer works (%s); run: python3 apex_cairn.py signin" % e)
            write_off(out_dir)
            return 0
        except Denied as e:
            if last_err != "denied":
                log("Firestore refused the read (%s); Cairn's row is off, retrying every 10 minutes" % e)
            write_off(out_dir)
            wait, last_err = 600, "denied"
        except Transient as e:
            # let the file go stale; Cairn hides the row after 3 x every
            if last_err != "net":
                log("cannot reach Firebase (%s); will keep trying" % e)
            wait, last_err = min(300, wait * 2 if last_err == "net" else EVERY), "net"
        except (OSError, RuntimeError) as e:
            log("could not write Cairn's file: %s" % e)
            wait = 300
        if max_rounds is None or rounds < max_rounds:
            sleep(wait)
    return 0


# ---------- Commands ----------

def cmd_signin():
    print("Sign in with your Apex account. Your password is used once and not stored.")
    email = input("Email: ").strip()
    password = getpass.getpass("Password: ")
    try:
        refresh, uid = sign_in(http_json, email, password)
    except (AuthError, Transient) as e:
        print("Sign-in failed: %s" % e)
        return 1
    auth = Auth(http_json, refresh)
    try:
        auth.id_token()
        st = Store(http_json, auth)
        st.full(dt.datetime.now().astimezone(), time.time)
    except Denied:
        print("Signed in, but Firestore refused the read. Is this the owner or an invited account?")
        return 1
    except (AuthError, Transient) as e:
        print("Signed in, but could not read your data: %s" % e)
        return 1
    kc_set(auth.refresh)
    print("Signed in. The sign-in is kept in your Keychain as \"%s\"." % KC_SERVICE)
    if os.path.exists(PLIST):  # the job stops when its sign-in fails; start it again
        launchctl("kickstart", "-k", "gui/%d/%s" % (os.getuid(), LABEL))
    return 0


def cmd_setkey():
    print("Paste the API key made for this helper (Google Cloud console > APIs & Services > Credentials).")
    print("It is not shown as you paste, and it is kept in your Keychain, not in any file.")
    k = getpass.getpass("Helper API key: ").strip()
    if not KEY_RE.match(k):
        print("That does not look like a Google API key (they start with AIza and are 39 characters).")
        return 1
    kc_set(k, KEY_ACCOUNT, KEY_RE)
    print("Saved. Now run: python3 apex_cairn.py install")
    return 0


def plist_text(script):
    esc = lambda s: s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return """<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>%s</string>
  <key>ProgramArguments</key><array><string>/usr/bin/python3</string><string>%s</string><string>run</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ThrottleInterval</key><integer>60</integer>
  <key>ProcessType</key><string>Background</string>
  <key>StandardOutPath</key><string>%s</string>
  <key>StandardErrorPath</key><string>%s</string>
</dict>
</plist>
""" % (LABEL, esc(script), esc(LOG), esc(LOG))


def launchctl(*args):
    return subprocess.run(["launchctl"] + list(args), capture_output=True, text=True)


def cmd_install():
    if not kc_get():
        if cmd_signin() != 0:
            return 1
    os.makedirs(INSTALL_DIR, mode=0o700, exist_ok=True)
    os.chmod(INSTALL_DIR, 0o700)
    script = os.path.join(INSTALL_DIR, "apex_cairn.py")
    shutil.copyfile(os.path.abspath(__file__), script)
    os.chmod(script, 0o700)
    os.makedirs(os.path.dirname(PLIST), exist_ok=True)
    with open(PLIST, "w") as f:
        f.write(plist_text(script))
    dom = "gui/%d" % os.getuid()
    launchctl("bootout", dom + "/" + LABEL)
    r = launchctl("bootstrap", dom, PLIST)
    if r.returncode != 0:
        print("Could not start the job: %s" % (r.stderr.strip() or r.returncode))
        return 1
    print("Running. Cairn's file: %s" % os.path.join(OUT_DIR, OUT_NAME))
    print("Log: %s" % LOG)
    return 0


def cmd_uninstall():
    launchctl("bootout", "gui/%d/%s" % (os.getuid(), LABEL))
    for p in (PLIST, os.path.join(INSTALL_DIR, "apex_cairn.py")):
        try:
            os.unlink(p)
        except FileNotFoundError:
            pass
    try:
        os.rmdir(INSTALL_DIR)
    except OSError:
        pass
    kc_del()
    kc_del(KEY_ACCOUNT)
    if os.path.isdir(OUT_DIR):
        write_off()
    print("Stopped and removed. Cairn's Apex row will show as off.")
    return 0


def cmd_status():
    print("Signed in (Keychain): %s" % ("yes" if kc_get() else "no"))
    print("API key: %s" % ("this helper's own (Keychain)" if kc_get(KEY_ACCOUNT) else "the website's"))
    r = launchctl("print", "gui/%d/%s" % (os.getuid(), LABEL))
    print("Background job: %s" % ("loaded" if r.returncode == 0 else "not loaded"))
    p = os.path.join(OUT_DIR, OUT_NAME)
    try:
        age = time.time() - os.lstat(p).st_mtime
        print("Cairn's file: written %d s ago" % age)
    except FileNotFoundError:
        print("Cairn's file: not written yet")
    return 0


def main(argv):
    cmd = argv[1] if len(argv) > 1 else "status"
    if cmd == "run":
        def stop(*_):
            write_off()
            sys.exit(0)
        signal.signal(signal.SIGTERM, stop)
        return run()
    if cmd == "once":
        return run(max_rounds=1)
    fn = {"install": cmd_install, "uninstall": cmd_uninstall, "signin": cmd_signin, "setkey": cmd_setkey, "status": cmd_status}.get(cmd)
    if not fn:
        print(__doc__)
        return 2
    return fn()


if __name__ == "__main__":
    sys.exit(main(sys.argv))
