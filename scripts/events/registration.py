"""Concurrent free-registration acceptance checks against the real SQLite projections."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier
import tempfile
import sqlite3
import re
import json
from uuid import uuid4
from booking_fixture import prepare


def append(db, kind, key, content, previous=None):
    head = uuid4().hex
    db.execute(
        "INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content) VALUES(?,'p',?,?,?,'planner',?)",
        (head, kind, key, previous, json.dumps(content)),
    )
    return head


def event(key, **values):
    old = db.execute(
        "SELECT revisionId,content FROM event WHERE id=?", (key,)
    ).fetchone()
    prior = (
        json.loads(old[1])
        if old
        else dict(
            type="event",
            status="published",
            start="2099-06-01T10:00",
            end="2099-06-01T11:00",
            featureIds=[],
            locationIds=[],
            permissions={},
        )
    )
    return append(db, "event", key, {**prior, **values}, old and old[0])


def attend(conn, key, user, action="register", **fields):
    rev = conn.execute("SELECT revisionId FROM event WHERE id=?", (key,)).fetchone()[0]
    prior = conn.execute(
        "SELECT revisionId FROM eventAttendance WHERE eventId=? AND userId=?",
        (key, user),
    ).fetchone()
    return append(
        conn,
        "attendance",
        key + ":" + user,
        dict(
            eventId=key,
            userId=user,
            eventRevisionId=rev,
            claimed=action == "register",
            waitlisted=action == "wait",
            rank=0,
            **fields,
        ),
        prior and prior[0],
    )


def race(keys):
    db.commit()
    barrier = Barrier(2)

    def book(pair):
        key, user = pair
        conn = sqlite3.connect(path)
        conn.execute("PRAGMA foreign_keys=ON")
        barrier.wait()
        try:
            with conn:
                attend(conn, key, user)
            return True
        except sqlite3.IntegrityError as exc:
            assert str(exc) in ("Space capacity exceeded", "Event full"), exc
            return False
        finally:
            conn.close()

    with ThreadPoolExecutor(2) as pool:
        result = list(pool.map(book, zip(keys, users)))
    assert sum(result) == 1, result
    return result.index(True)


def reject(fn, reason):
    try:
        fn()
        raise AssertionError("Expected " + reason)
    except sqlite3.IntegrityError as exc:
        assert reason in str(exc), exc


def seats(key):
    return [
        a
        for (a,) in db.execute(
            "SELECT userId FROM registrationState WHERE eventId=? AND claimed ORDER BY userId",
            (key,),
        )
    ]


def promote(key):
    db.execute("INSERT INTO registrationPromotion VALUES(?,'planner')", (key,))


with tempfile.TemporaryDirectory() as tmp:
    path = Path(tmp) / "registration.sqlite"
    db = sqlite3.connect(path)
    prepare(db)
    users = ["alice", "bob"]
    db.executescript("""
    INSERT INTO user VALUES('carol');
    INSERT INTO feature SELECT 'other',projectId,layerId,1,0,0,geometry FROM feature WHERE id='donor';
    INSERT INTO location(id,state,sourceAvailability,ssId) VALUES('room','linked','current','one'),('large','linked','current','two'),('small','linked','current','three');
    INSERT INTO locationRevision SELECT id,id,1,'saanseoi',ssId,'{"common":{"location":{"geometry":{"type":"Point","coordinates":[114,22]}}}}' FROM location;
    INSERT INTO featureLocation VALUES('donor','room'),('other','room');
    INSERT INTO locationCapacity VALUES('room',1),('large',3),('small',0);
    INSERT INTO featureCapacity VALUES('donor',1);
    """)
    event(
        "pass",
        type="programme",
        locationIds=["room"],
        capacity=2,
        end="2099-06-03T12:00",
    )
    event(
        "workshop",
        type="programmeSlot",
        parentId="pass",
        accessMode="reservation",
        capacity=1,
    )
    event("included", type="programmeSlot", parentId="pass", accessMode="included")
    event("public", accessMode="walkIn")
    reject(lambda: attend(db, "public", "alice"), "Admission unavailable")
    reject(lambda: attend(db, "workshop", "carol"), "Admission unavailable")
    attend(db, "pass", "alice")
    attend(db, "pass", "bob", sessions=["workshop"], days=["2099-06-01"])
    reject(lambda: attend(db, "pass", "carol"), "Event full")
    reject(lambda: attend(db, "included", "bob"), "Admission unavailable")
    assert (
        not seats("workshop")
        and not db.execute(
            "SELECT 1 FROM registrationFull WHERE id='workshop'"
        ).fetchone()
    )
    i = race(["workshop", "workshop"])
    winner, other = users[i], users[1 - i]
    assert seats("pass") == users and seats("workshop") == [winner]
    remote = (
        Path("src/lib/api/event.remote.ts")
        .read_text()
        .split("export const registrationOptions =", 1)[1]
    )
    sql = re.search(r"\.prepare\(`([^`]+)`", remote).group(1)
    for actor in users:
        row = db.execute(sql, (actor, actor, actor, "workshop", "p")).fetchone()
        assert row[6] and row[7] and bool(row[11]) == (actor == winner)
    attend(db, "workshop", other, "wait")
    promote("workshop")
    assert seats("workshop") == [winner]
    reject(lambda: event("workshop", locationIds=["small"]), "Space capacity exceeded")
    assert db.execute(
        "SELECT locationId FROM eventPlacement WHERE eventId='workshop'"
    ).fetchone() == ("room",)
    event(
        "workshop",
        locationIds=["large"],
        start="2099-06-02T10:00",
        end="2099-06-02T11:00",
    )
    assert seats("workshop") == [winner]
    assert db.execute(
        "SELECT locationId FROM eventPlacement WHERE eventId='workshop'"
    ).fetchone() == ("large",)
    attend(db, "workshop", winner, "withdraw")
    promote("workshop")
    assert seats("workshop") == [other]
    attend(db, "workshop", winner, "wait")
    event("workshop", status="cancelled")
    promote("workshop")
    assert not seats("workshop") and seats("pass") == users
    assert not db.execute("SELECT 1 FROM registrationState WHERE waiting").fetchall()
    print(
        "PASS programme access, last seat race, move rollback, carry-over, waitlist, session cancellation"
    )
    for key, feature in [("a", "donor"), ("b", "other")]:
        event(key, featureIds=[feature])
    index = race(["a", "b"])
    assert len(seats("a")) + len(seats("b")) == 1
    event(
        "adjacent",
        featureIds=["other"],
        start="2099-06-01T11:00",
        end="2099-06-01T12:00",
    )
    attend(db, "adjacent", "carol")
    event("overlap", locationIds=["large"])
    attend(db, "overlap", "carol")
    reject(lambda: event("overlap", locationIds=["room"]), "Space capacity exceeded")
    db.execute("UPDATE locationCapacity SET capacity=4 WHERE locationId='room'")
    event("setup", featureIds=["donor"])
    if index == 1:
        attend(db, "a", "alice")
    reject(lambda: attend(db, "setup", "carol"), "Space capacity exceeded")
    print(
        "PASS shared room race across Features, adjacent interval, occupied move and setup limit"
    )
    event(
        "second",
        type="programmeSlot",
        parentId="pass",
        accessMode="reservation",
        capacity=1,
    )
    reject(lambda: attend(db, "second", "bob"), "Admission unavailable")
    attend(db, "second", "alice")
    attend(db, "pass", "alice", "withdraw")
    assert not seats("second")
    attend(db, "pass", "alice")
    attend(db, "second", "alice")
    attend(db, "pass", "carol", "wait")
    event("pass", status="cancelled")
    promote("pass")
    assert not db.execute("SELECT 1 FROM registrationState WHERE waiting").fetchall()
    assert not seats("pass") and not seats("second")
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    print(
        "PASS programme withdrawal, scoped eligibility, cancellation cascade and foreign keys"
    )

    # A queued seat cannot bypass a competing room reservation during promotion.
    event("queue", locationIds=["large"], capacity=1)
    event("competitor", locationIds=["large"])
    attend(db, "queue", "alice")
    attend(db, "queue", "bob", "wait")
    attend(db, "queue", "alice", "withdraw")
    attend(db, "competitor", "alice")
    attend(db, "competitor", "bob")
    promote("queue")
    assert not seats("queue")
    attend(db, "competitor", "alice", "withdraw")
    promote("queue")
    assert seats("queue") == ["bob"]
    print("PASS waitlist promotion rechecks simultaneous room use")

    event("festival", type="programme", capacity=3)
    event(
        "class",
        type="programmeSlot",
        parentId="festival",
        accessMode="reservation",
        capacity=1,
    )
    for user in users:
        attend(db, "festival", user)
    attend(db, "class", "alice")
    attend(db, "class", "bob", "wait")
    attend(db, "festival", "bob", "withdraw")
    attend(db, "class", "alice", "withdraw")
    promote("class")
    assert not seats("class") and seats("festival") == ["alice"]
    assert not db.execute("SELECT 1 FROM registrationState WHERE waiting").fetchall()
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    print("PASS withdrawing eligibility also removes dependent waitlist entries")
