"""Block-level view: our live demo school + simulated neighbour schools.

Neighbour schools are generated deterministically per day (clearly marked
"simulated") so a block officer view can be shown at realistic scale.
"""

from __future__ import annotations

import hashlib
import random

from sqlmodel import Session

from . import services as svc

NEIGHBOURS = [
    ("प्राथमिक विद्यालय, सुल्तानपुर", "GPS Sultanpur", 186), ("उच्च प्राथमिक विद्यालय, बेलवा", "UPS Belwa", 241),
    ("कन्या प्राथमिक विद्यालय, हरिपुर", "Girls PS Haripur", 132), ("राजकीय विद्यालय, नयागांव", "Govt School Nayagaon", 298),
    ("प्राथमिक विद्यालय, भीमपुर", "GPS Bhimpur", 154), ("उच्च प्राथमिक विद्यालय, कुसुमखेड़ा", "UPS Kusumkheda", 212),
    ("प्राथमिक विद्यालय, देवली", "GPS Devli", 97), ("संविलियन विद्यालय, मधुबन", "Composite School Madhuban", 327),
    ("प्राथमिक विद्यालय, टिकरी", "GPS Tikri", 143),
]


def block_view(s: Session) -> dict:
    snap = svc.snapshot(s)
    day = snap["date"]
    rows = [{
        "hi": snap["school"]["name"], "en": "Rampur (this demo school)", "you": True, "simulated": False,
        "enrolled": snap["school"]["enrolled_total"], "children": snap["attendance"]["total"],
        "reported": snap["attendance"]["at"] is not None, "eaten": snap["eaten"], "score": snap["score"]["total"],
        "calls": snap["feedback"]["calls"], "critical": sum(a["severity"] == "critical" for a in snap["alerts"]),
        "warnings": sum(a["severity"] == "warning" for a in snap["alerts"]), "tasting": snap["tasting"]["status"],
        # attendance in but leftovers not yet: the day is still running, a score would be misleading
        "in_progress": snap["attendance"]["at"] is not None and snap["eaten"] is None,
    }]
    for k, (hi, en, enrolled) in enumerate(NEIGHBOURS):
        seed = int(hashlib.sha256(f"{day}-{k}".encode()).hexdigest()[:8], 16)
        r = random.Random(seed)
        reported = r.random() > 0.15
        eaten = round(r.uniform(0.58, 0.97), 3) if reported else None
        stop = reported and r.random() < 0.06
        hungry_flag = reported and r.random() < 0.18
        score = 0
        if reported:
            score = round(35 * eaten + 20 * min(1, eaten * 1.02) + 30 * r.uniform(0.45, 0.95) + 15 * r.choice([1, 1, 0.66]))
            score = min(score, 40) if stop else score
        rows.append({
            "hi": hi, "en": en, "you": False, "simulated": True, "enrolled": enrolled,
            "children": int(enrolled * r.uniform(0.78, 0.95)) if reported else 0, "reported": reported, "eaten": eaten,
            "score": score, "calls": r.randint(3, 9) if reported else 0, "critical": 1 if stop else 0,
            "warnings": int(hungry_flag) + int(bool(eaten and eaten < 0.65)), "tasting": "hold" if stop else ("ok" if reported else "pending"),
            "in_progress": False,
        })
    reported = [x for x in rows if x["reported"] and not x["in_progress"]]
    totals = {
        "schools": len(rows), "reported": len(reported),
        "children": sum(x["children"] for x in rows), "enrolled": sum(x["enrolled"] for x in rows),
        "avg_score": round(sum(x["score"] for x in reported) / len(reported)) if reported else 0,
        "avg_eaten": round(sum(x["eaten"] or 0 for x in reported) / len(reported), 3) if reported else None,
        "critical": sum(x["critical"] for x in rows), "warnings": sum(x["warnings"] for x in rows),
    }
    return {"date": day, "block": snap["school"]["block"], "totals": totals,
            "schools": sorted(rows, key=lambda x: (not x["you"], not x["reported"], x["score"]))}
