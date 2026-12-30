"""Exercise real projection triggers in a rolled-back transaction on the fixture only."""

from pathlib import Path
import json
import re
import sqlite3
import sys

root = Path(sys.argv[1]).resolve()
assert root.parent.parent == Path("/tmp") and root.parent.name.startswith("hype-event-")
db = sqlite3.connect(next(root.glob("d1/*/" + "?" * 64 + ".sqlite")))
db.execute("PRAGMA foreign_keys=ON")
db.execute("BEGIN")
db.execute(
    "INSERT INTO revisionChangeSet(id,actorId,origin,createdAt) VALUES('proof','alice','user',datetime('now'))"
)
venues = [r[0] for r in db.execute("SELECT id FROM eventVenue LIMIT 2")]
party = dict(
    type="event",
    status="draft",
    featureIds=[],
    locationIds=venues[:1],
    layerIds=["hypeNight001"],
    translations={"en": {"title": "Proof"}},
    properties={},
    permissions={},
    start="2099-01-01T20:00",
    end="2099-01-02T02:00",
)


def write(key, head, content, previous=None):
    db.execute(
        "INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content) VALUES(?,'hypeIndex001','event',?,?,'proof',?)",
        (head, key, previous, json.dumps(content)),
    )


def visible():
    return set(
        r[0] for r in db.execute("SELECT id FROM eventPublic WHERE id LIKE 'proof%'")
    )


write("proof1", "r1", party)
assert not visible()
party.update(status="published")
write("proof1", "r2", party, "r1")
write("proof2", "r3", party)
assert visible() == {"proof1", "proof2"}
assert not db.execute(
    "SELECT * FROM eventFeature WHERE eventId LIKE 'proof%'"
).fetchall()
assert not db.execute("SELECT id FROM indexOwner WHERE owner='bob'").fetchall()
write("proof1", "r4", dict(party, locationIds=venues[1:]), "r2")
assert db.execute(
    "SELECT locationId FROM eventLocation WHERE eventId='proof1'"
).fetchall() == [(venues[1],)]
try:
    write("proof1", "bad", party, "r2")
    raise AssertionError("stale write allowed")
except sqlite3.IntegrityError:
    pass
write(
    "proof1",
    "r5",
    json.loads(
        db.execute("SELECT content FROM eventRevision WHERE id='r2'").fetchone()[0]
    ),
    "r4",
)
db.execute("UPDATE layer SET isPublished=0 WHERE id='hypeNight001'")
assert not visible()
db.execute("UPDATE layer SET isPublished=1 WHERE id='hypeNight001'")
write(
    "proof1", "r6", dict(party, status="cancelled", locationIds=[], layerIds=[]), "r5"
)
assert visible() == {"proof2"}
assert not db.execute("SELECT * FROM eventLayer WHERE eventId='proof1'").fetchall()
assert not db.execute(
    "SELECT * FROM event WHERE id='proof2' AND end>?", (party["end"],)
).fetchall()
print("PASS rave, owner, replay, stale, cancellation, layer and exclusive end")
assert not db.execute("PRAGMA foreign_key_check").fetchall()
show = dict(party, type="programme", layerIds=["hypeArts0001"])
write("proofShow", "show", show)
for i in range(5):
    act = dict(
        party,
        type="programmeSlot",
        parentId="proofShow",
        layerIds=[],
        locationIds=venues[:1] if i == 2 else [],
        start=f"2099-01-01T20:{i}0",
        end=f"2099-01-01T20:{i}5",
    )
    write("proofAct" + str(i), "slot" + str(i), act)
assert len(visible()) == 7
db.execute(
    "INSERT INTO revisionChangeSet(id,actorId,origin,createdAt) VALUES('foreign','bob','user',datetime('now'))"
)
for key, previous, data, actor in [
    ("other", None, party, "missing"),
    ("proof2", "r3", party, "foreign"),
    ("impostor", None, act, "foreign"),
    ("proofAct0", "slot0", act, "foreign"),
]:
    try:
        db.execute(
            "INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content) VALUES('denied','hypeIndex001','event',?,?,?,?)",
            (key, previous, actor, json.dumps(data)),
        )
        raise AssertionError("unauthorized write")
    except sqlite3.IntegrityError as exc:
        assert "Listing owner required" in str(exc), exc
print(
    "PASS direct publication, missing actor, cross-owner event and slot edits, foreign parent"
)
# Execute the actual parameterized application queries on the migrated schema.
remote = Path("src/lib/api/event.remote.ts").read_text()


def read_sql(name):
    section = remote.split("export const " + name + " =", 1)[1]
    return re.search(r"\.prepare\(`([^`]+)`", section).group(1)


def discover(actor="", category=None, listing=None, west=-180, now="2099-01-01T20:00"):
    return db.execute(
        read_sql("discoverListings"),
        (
            actor,
            "hypeIndex001",
            now,
            now,
            "2100-01-01T00:00",
            west,
            180,
            -90,
            90,
            listing,
            listing,
            category,
            category,
            0,
            actor,
        ),
    ).fetchall()


assert len(discover()) == 7
assert len(discover(category="hypeNight001")) == 1
assert len(discover(listing="proofShow")) == 6
assert not discover(west=179)
assert not discover(now=party["end"])
calendar = db.execute(
    read_sql("getEvents"),
    ("", "hypeIndex001", 0, "2099-01-03T00:00", "2099-01-01T00:00", 0, "", None, None),
).fetchall()
assert len(calendar) == 7 and all(len(json.loads(row[4])) == 1 for row in calendar)
assert not db.execute(read_sql("donorPickups"), ("UMsz5DHb29Lx", None, None)).fetchall()
assert db.execute(
    "SELECT displayMode FROM layer WHERE id='1msQMcuqfHrP'"
).fetchone() == ("time",)
print(
    "PASS application discovery, bounds, category, detail, calendar, unpublished donor policy"
)
write("proofShow", "move", dict(show, locationIds=venues[1:]), "show")
assert (
    db.execute(
        "SELECT COUNT(*) FROM eventPlacement WHERE eventId LIKE 'proofAct%' AND locationId=? AND inherited",
        (venues[1],),
    ).fetchone()[0]
    == 4
)
write(
    "proofAct2",
    "clear",
    dict(act, start="2099-01-01T20:20", end="2099-01-01T20:25"),
    "slot2",
)
assert db.execute(
    "SELECT inherited FROM eventPlacement WHERE eventId='proofAct2'"
).fetchone()[0]
write("proofAct4", "withdraw", dict(act, status="cancelled"), "slot4")
assert len(visible()) == 6
write("proofShow", "draft", dict(show, status="draft"), "move")
assert visible() == {"proof2"}
assert len(discover(actor="bob")) == 1 and len(discover(actor="alice")) == 7
print("PASS five acts, moving, override, clearing, cancellation, parent publication")
# A programme can present layers without becoming a member.
write(
    "proofMulti",
    "multi",
    dict(show, layerIds=[], programmeLayerIds=["hypeNight001", "hypeArts0001"]),
)
assert db.execute(
    "SELECT count(*) FROM programmeLayer WHERE programmeId='proofMulti'"
).fetchone() == (2,)
assert not db.execute("SELECT * FROM eventLayer WHERE eventId='proofMulti'").fetchall()
for invalid in [
    dict(party, programmeLayerIds=["hypeNight001"]),
    dict(show, programmeLayerIds=["1msQMcuqfHrP"]),
]:
    try:
        write("invalid", "invalid", invalid)
        raise AssertionError("invalid programme layer accepted")
    except sqlite3.IntegrityError as exc:
        assert "Invalid programme layer" in str(exc)
write("proofMulti", "remove", dict(show, layerIds=[], programmeLayerIds=[]), "multi")
assert not db.execute(
    "SELECT * FROM programmeLayer WHERE programmeId='proofMulti'"
).fetchall()
print("PASS multiple presented layers, no implicit membership, scope, type, removal")
# A saved reading retains its original service identity, even after crossing midnight.
db.execute(
    "INSERT INTO revisionChangeSet(id,actorId,origin,createdAt) VALUES('reading-proof','fixture','user',datetime('now'))"
)


def revision(key, kind, resource, data, prior=None):
    db.execute(
        "INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content) VALUES(?,'vGBvWfSZNELM',?,?,?,'reading-proof',?)",
        (key, kind, resource, prior, json.dumps(data)),
    )


feature = "eln2025Book001"
programme = dict(
    party, type="programme", layerIds=[], locationIds=[], end="2099-01-04T00:00"
)
revision("parent-read", "event", "reading-day", programme)
schedule = dict(
    purpose="event",
    programmeId="reading-day",
    featureIds=[feature],
    active=True,
    publish=True,
)
for invalid in ("proofShow", "proof2"):
    try:
        revision(
            "bad-link", "schedule", "read-schedule", dict(schedule, programmeId=invalid)
        )
        raise AssertionError("cross-project link")
    except sqlite3.IntegrityError as exc:
        assert "Invalid schedule programme" in str(exc)
revision("plan", "schedule", "read-schedule", schedule)
reading = dict(
    party,
    featureIds=[feature],
    locationIds=[],
    layerIds=[],
    source=dict(
        scheduleId="read-schedule", revisionId="plan", day="2099-01-01", key="reading-0"
    ),
)
revision("original", "event", "single-reading", reading)
actor = db.execute("SELECT id FROM user LIMIT 1").fetchone()[0]
attendance = dict(
    userId=actor,
    eventId="single-reading",
    eventRevisionId="original",
    claimed=True,
    rank=0,
)
revision("seat", "attendance", "single-reading:" + actor, attendance)
revision(
    "new-time",
    "event",
    "single-reading",
    dict(reading, start="2099-01-02T21:00", end="2099-01-02T22:00"),
    "original",
)
assert db.execute(
    "SELECT serviceDay,slotKey,start,claimed FROM event JOIN eventAttendance ON eventId=id WHERE id='single-reading'"
).fetchall() == [("2099-01-01", "reading-0", "2099-01-02T21:00", 1)]
revision(
    "release",
    "attendance",
    "single-reading:" + actor,
    dict(attendance, claimed=False, eventRevisionId="new-time"),
    "seat",
)
assert not db.execute(
    "SELECT 1 FROM eventAttendance WHERE eventId='single-reading' AND claimed"
).fetchone()
print(
    "PASS reading moved across dates, original source, one seat carried over, withdrawal"
)
db.rollback()
