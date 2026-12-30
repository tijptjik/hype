"""Race two atomic first claims on independent connections to a disposable database."""

from concurrent.futures import ThreadPoolExecutor
import json
import re
from pathlib import Path
import sqlite3
import tempfile
from threading import Barrier


def append(db, actor, kind, key, content, previous=None):
    revision = actor + "-" + kind
    db.execute(
        "INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content) VALUES(?,'p',?,?,?,?,?)",
        (revision, kind, key, previous, actor, json.dumps(content)),
    )
    return revision


with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / "race.sqlite"
    db = sqlite3.connect(path)
    from booking_fixture import prepare

    prepare(db)
    schedule = dict(
        purpose="pickupWindow",
        featureIds=["donor"],
        active=True,
        publish=True,
        rules=[
            dict(
                kind="weekly",
                weekday=5,
                windows=[
                    dict(
                        key="late", **{"from": "23:00"}, until="01:00", untilDayOffset=1
                    )
                ],
            )
        ],
    )
    head = append(db, "planner", "schedule", "s", schedule)
    db.commit()
    barrier = Barrier(2)

    def claim(actor):
        conn = sqlite3.connect(path)
        conn.execute("PRAGMA foreign_keys=ON")
        barrier.wait()
        try:
            with conn:
                conn.execute(
                    "INSERT INTO revisionChangeSet VALUES(?,?)", (actor, actor)
                )
                event = dict(
                    type="pickupWindow",
                    featureIds=["donor"],
                    capacity=1,
                    status="published",
                    start="2099-01-02T23:00",
                    end="2099-01-03T01:00",
                    source=dict(
                        scheduleId="s", revisionId=head, day="2099-01-02", key="late"
                    ),
                )
                revision = append(conn, actor, "event", actor, event)
                append(
                    conn,
                    actor,
                    "attendance",
                    actor + ":" + actor,
                    dict(
                        eventId=actor,
                        eventRevisionId=revision,
                        userId=actor,
                        claimed=True,
                        rank=0,
                    ),
                )
            return True
        except sqlite3.IntegrityError as exc:
            assert "UNIQUE constraint failed: event.scheduleId" in str(exc), exc
            return False
        finally:
            conn.close()

    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(claim, ["alice", "bob"]))
    assert sum(results) == 1
    winner = ["alice", "bob"][results.index(True)]
    assert db.execute(
        "SELECT userId FROM eventAttendance WHERE claimed"
    ).fetchall() == [(winner,)]
    assert db.execute("SELECT count(*) FROM event").fetchone() == (1,)
    old = json.loads(db.execute("SELECT content FROM event").fetchone()[0])
    moved = dict(old, start="2099-01-03T23:00", end="2099-01-04T01:00")
    append(db, "move", "event", winner, moved, winner + "-event")
    assert db.execute(
        "SELECT count(*) FROM event WHERE start='2099-01-02T23:00'"
    ).fetchone() == (0,)
    assert db.execute(
        "SELECT count(*) FROM event WHERE scheduleId='s' AND serviceDay='2099-01-02' AND slotKey='late'"
    ).fetchone() == (1,)
    assert db.execute(
        "SELECT count(*) FROM eventAttendance a JOIN event e ON a.eventId=e.id WHERE a.claimed AND a.userId=? AND e.start=?",
        (winner, moved["start"]),
    ).fetchone() == (1,)
    append(db, "edit", "schedule", "s", dict(schedule, active=False), head)
    remote = (
        Path("src/lib/api/event.remote.ts")
        .read_text()
        .split("export const donorPickups =", 1)[1]
    )
    marker_sql, saved_sql = re.findall(r"\.prepare\(`([^`]+)`", remote)[:2]
    for actor in ["alice", "bob"]:
        assert len(db.execute(marker_sql, ("p", None, None)).fetchall()) == 1
        rows = db.execute(
            saved_sql,
            (
                actor,
                "p",
                "2099-01-01",
                "2099-02-01",
                "2099-01-02T23:30",
                "2099-02-01T00:00",
                None,
                None,
            ),
        ).fetchall()
        assert len(rows) == 1 and bool(rows[0][9]) == (actor == winner) and rows[0][11]
        assert rows[0][4:8] == ("donor", "s", "2099-01-02", "late")
        assert db.execute("SELECT id FROM timedFeature").fetchall() == [("donor",)]
        assert db.execute(
            "SELECT count(*) FROM eventClaimable e JOIN eventAttendance a ON e.id=a.eventId WHERE a.userId=? AND a.claimed",
            (actor,),
        ).fetchone() == (int(actor == winner),)
        assert not db.execute(
            "SELECT id FROM eventClaimable WHERE NOT EXISTS(SELECT 1 FROM eventAttendance WHERE claimed AND eventId=eventClaimable.id)"
        ).fetchall()
    old = json.loads(db.execute("SELECT content FROM event").fetchone()[0])
    append(db, "cancel", "event", winner, dict(old, status="cancelled"), "move-event")
    assert not db.execute("SELECT * FROM eventClaimable").fetchall()
    assert db.execute("SELECT id FROM timedFeature").fetchall() == [("donor",)]
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    print(
        "PASS two connections, one winner, overnight, rescheduled claimed window, schedule edit, privacy, cancellation, retained donor"
    )
