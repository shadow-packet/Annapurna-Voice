"""End-to-end daily loop through the HTTP API (no keys needed)."""

import os
import tempfile

os.environ["DATA_DIR"] = tempfile.mkdtemp()

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


def say(c, role, text, sid="t1"):
    r = c.post("/api/converse", json={"session_id": sid, "role": role, "text": text, "lang": "hi"})
    assert r.status_code == 200, r.text
    return r.json()


def test_full_daily_loop():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        assert c.get("/api/today").json()["tip"] is not None  # seeded "salty dal" yesterday

        r = say(c, "teacher", "पहली 28, दूसरी 31, तीसरी 26, चौथी 30, पांचवीं 25, छठी 33, सातवीं 29, आठवीं 27")
        assert r["pending"] == "attendance" and r["card"]["total"] == 229
        r = say(c, "teacher", "नहीं, दूसरी 30")
        assert r["card"]["counts"]["2"] == 30
        r = say(c, "teacher", "बालवाटिका 20")
        assert r["card"]["counts"]["0"] == 20
        r = say(c, "teacher", "हाँ")
        assert r["done"] and r["card"]["total"] == 248

        r = say(c, "cook", "आज क्या बनाना है", sid="k1")
        assert r["intent"] == "plan" and r["card"]["current"]
        first = r["card"]["current"]
        r = say(c, "cook", "ले लिया", sid="k1")
        assert r["card"]["current"] != first
        for _ in range(8):
            r = say(c, "cook", "ले लिया", sid="k1")
        assert r["card"]["current"] is None
        r = say(c, "cook", "आगे क्या", sid="k1")
        assert r["card"]["type"] == "steps"

        r = say(c, "teacher", "खाना चखा, ठीक है")
        assert r["card"]["status"] == "ok"

        r = say(c, "cook", "आधा भगोना चावल बचा", sid="k1")
        assert r["pending"] == "leftover"
        r = say(c, "cook", "हाँ", sid="k1")
        assert r["done"] and 0 < r["card"]["pct"] <= 100

        c.post("/api/call/start", json={"session_id": "p1", "lang": "hi"})
        r = say(c, "parent", "दाल अच्छी थी पर थोड़ी नमकीन", sid="p1")
        assert r["card"]["stage"] == 2
        r = say(c, "parent", "हाँ पेट भर गया", sid="p1")
        assert r["done"]

        snap = c.get("/api/today").json()
        assert all(snap["loop"].values())
        assert 0 < snap["score"]["total"] <= 100
        assert snap["report_sms"].startswith("PMPOSHAN")


def test_safety_hold_then_inspection():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        r = say(c, "teacher", "दाल में कीड़ा है")
        assert r["severity"] == "critical"
        snap = c.get("/api/today").json()
        assert snap["tasting"]["status"] == "hold"
        assert snap["alerts"][0]["kind"] == "inspection"
        assert snap["score"]["capped"]
        # normal tasting can't silently clear a hold
        assert say(c, "teacher", "खाना चखा, ठीक है")["intent"] == "tasting"
        assert c.get("/api/today").json()["tasting"]["status"] == "hold"
        r = say(c, "teacher", "जांच हो गई, ठीक है")
        assert r["done"] and r["card"]["status"] == "ok"
        snap = c.get("/api/today").json()
        assert snap["tasting"]["status"] == "ok" and not snap["score"]["capped"]


def test_inspection_replaced_logs_incident():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        say(c, "teacher", "सब्ज़ी से बदबू आ रही है")
        r = say(c, "teacher", "खाना बदल दिया")
        assert r["card"]["status"] == "replaced"
        snap = c.get("/api/today").json()
        assert any(a["kind"] == "incident" for a in snap["alerts"])


def test_stock_receive_with_readback():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        before = {x["key"]: x["balance_kg"] for x in c.get("/api/today").json()["stock"]}
        r = say(c, "teacher", "चावल 50 किलो आया")
        assert r["pending"] == "receive"
        say(c, "teacher", "हाँ")
        after = {x["key"]: x["balance_kg"] for x in c.get("/api/today").json()["stock"]}
        assert round(after["rice"] - before["rice"], 2) == 50
        c.post("/api/demo/reset")
        reset = {x["key"]: x["balance_kg"] for x in c.get("/api/today").json()["stock"]}
        assert reset["rice"] == before["rice"]


def test_history_and_registers():
    with TestClient(app) as c:
        h = c.get("/api/history").json()
        assert len(h) >= 25
        reg = c.get("/api/registers").json()
        assert reg["attendance"] and reg["stock"] and reg["feedback"]


def test_block_view_and_csv_export():
    with TestClient(app) as c:
        b = c.get("/api/block").json()
        assert b["totals"]["schools"] == 10
        assert sum(x["you"] for x in b["schools"]) == 1
        r = c.get("/api/export/stock.csv")
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
        assert r.text.splitlines()[0].lstrip("﻿").startswith("date,ts,en,kind")
        assert c.get("/api/export/nope.csv").status_code == 404


def test_short_dal_cuts_protein_and_alerts():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        say(c, "teacher", "बालवाटिका 20, पहली 28, दूसरी 31, तीसरी 26, चौथी 30, पांचवीं 25, छठी 33, सातवीं 29, आठवीं 27")
        say(c, "teacher", "हाँ")
        say(c, "cook", "आज क्या बनाना है", sid="k9")
        say(c, "cook", "ले लिया", sid="k9")  # rice, full
        r = say(c, "cook", "दाल 2 किलो ले लिया", sid="k9")  # pulse, well below norm
        assert "प्रोटीन" in r["reply"]
        for _ in range(4):
            say(c, "cook", "ले लिया", sid="k9")
        say(c, "cook", "कुछ नहीं बचा", sid="k9")
        snap = c.get("/api/today").json()
        assert any(a["kind"] == "nutrient_short" and "Protein" in a["en"] for a in snap["alerts"])
        eaten = snap["nutrition"]["eaten"]["primary"]
        planned = snap["nutrition"]["planned"]["primary"]
        # calories barely move, protein drops clearly
        assert eaten["protein"] < planned["protein"] * 0.9
        assert eaten["kcal"] > planned["kcal"] * 0.9


def test_inbox_routine_calls_plan():
    with TestClient(app) as c:
        c.post("/api/demo/reset")
        say(c, "teacher", "दाल से बदबू आ रही है")
        snap = c.get("/api/today").json()
        a = snap["alerts"][0]
        assert a["action_en"] and a["owner"] and a["done"] is False
        assert [r["key"] for r in snap["routine"]] == ["attendance", "issue", "tasting", "leftovers", "calls"]
        snap = c.post("/api/actions/done", json={"id": a["id"]}).json()
        assert next(x for x in snap["alerts"] if x["id"] == a["id"])["done"] is True
        plan = c.get("/api/calls/plan").json()
        assert len(plan) == 5 and all("•" in p["phone"] for p in plan)
        r = c.post("/api/call/start", json={"session_id": "pp", "lang": "hi"}).json()
        assert "आज स्कूल का मेन्यू" in r["reply"]
