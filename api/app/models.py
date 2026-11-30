"""Database tables. No child names and no audio are ever stored."""

from __future__ import annotations

import json
from datetime import datetime

from sqlmodel import Field, SQLModel


class School(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    name: str
    udise: str
    block: str
    district: str
    state: str
    enrolled_json: str = "{}"  # grade -> enrolled children

    @property
    def enrolled(self) -> dict[int, int]:
        return {int(k): v for k, v in json.loads(self.enrolled_json).items()}


class Stock(SQLModel, table=True):
    key: str = Field(primary_key=True)
    balance_kg: float = 0.0


class StockTxn(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    day: str = Field(index=True)
    ts: datetime = Field(default_factory=datetime.now)
    key: str
    kind: str  # receive / issue
    qty_kg: float
    planned_kg: float | None = None
    said: str = ""


class MealDay(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    day: str = Field(index=True, unique=True)  # ISO date
    dish: str
    counts_json: str = "{}"  # grade -> present
    attendance_at: datetime | None = None
    tasting: str = "pending"  # pending / ok / issue / stop
    tasting_note: str = ""
    tasting_at: datetime | None = None
    leftovers_json: str = "{}"  # component -> cooked kg
    leftovers_at: datetime | None = None

    @property
    def counts(self) -> dict[int, int]:
        return {int(k): v for k, v in json.loads(self.counts_json).items()}

    @property
    def leftovers(self) -> dict[str, float]:
        return json.loads(self.leftovers_json)


class Feedback(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    day: str = Field(index=True)
    ts: datetime = Field(default_factory=datetime.now)
    grade: int | None = None
    dish: str | None = None
    sentiment: int = 0
    issues: str = ""  # comma separated
    hungry: bool | None = None
    urgent: bool = False
    said: str = ""
    source: str = "rules"  # rules / ai / simulated


class VoiceLog(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    ts: datetime = Field(default_factory=datetime.now, index=True)
    role: str
    said: str
    intent: str
    reply: str
    source: str = "rules"
