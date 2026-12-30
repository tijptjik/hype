"""Exercise ELN publication on an in-memory copy only. Refs #195."""
import json
from pathlib import Path
import sqlite3

source = next(Path(".wrangler/state/v3/d1").glob("*/d30*.sqlite"))
db = sqlite3.connect(":memory:")
with sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True) as src:
    src.backup(db)
q = db.execute
q("PRAGMA foreign_keys=ON")
feature = "eln2027BookCZ"
members = [r[0] for r in q("SELECT eventId FROM eventFeature WHERE featureId=?", (feature,))]
assert len(members) == 9
write = Path("src/lib/db/services/event.ts").read_text().split("`INSERT INTO eventRevision", 1)[1].split("`", 1)[0]
write = "INSERT INTO eventRevision" + write


def save(event, status, links):
    project, previous, content = q("SELECT projectId,revisionId,content FROM event WHERE id=?", (event,)).fetchone()
    data = dict(json.loads(content), status=status, featureIds=links)
    key = q("SELECT lower(hex(randomblob(16)))").fetchone()[0]
    q("INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?, 'test','system','Test',datetime('now'))", (key,))
    q(write, (key, project, 'event', event, previous, key, json.dumps(data)))


def state(event):
    status, content, revision = q("SELECT e.status,e.content,r.content FROM event e JOIN eventRevision r ON e.revisionId=r.id WHERE e.id=?", (event,)).fetchone()
    assert status == json.loads(content)["status"] == json.loads(revision)["status"]
    return status


def publish(flag):
    q("INSERT INTO featureRevisionWriteScope VALUES(?,'fixture')", (feature,))
    key = q("SELECT lower(hex(randomblob(16)))").fetchone()[0]
    q("INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt) VALUES(?, 'test','system','Publish fixture',datetime('now'))", (key,))
    q("""INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
       SELECT ?,f.id,r.id,?,r.content,json_set(r.recordState,'$.isPublished',json(?)),f.revisionVersion+1
       FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId WHERE f.id=?""",
       (key,key,json.dumps(bool(flag)),feature))
    q("UPDATE feature SET isPublished=?, currentRevisionId=?, revisionVersion=revisionVersion+1 WHERE id=?", (flag,key,feature))
    q("DELETE FROM featureRevisionWriteScope WHERE token='fixture'")


publish(0)
db.executescript(Path("migrations/0325_feature_event_publication.sql").read_text())
assert all(state(event) == "draft" for event in members)
publish(1)
assert all(state(event) == "published" for event in members)
for event, status in zip(members, ["cancelled", "archived"]):
    save(event, status, [feature])
save(members[2], "published", [])
other = q("SELECT featureId FROM eventFeature WHERE featureId<>? LIMIT 1", (feature,)).fetchone()[0]
save(members[3], "published", [feature, other])
publish(0)
assert [state(e) for e in members] == ["cancelled", "archived", "published", "published"] + ["draft"] * 5
save(members[2], "published", [feature])
assert state(members[2]) == "draft"
publish(1)
save(members[2], "draft", [feature])
assert state(members[2]) == "published"
assert q("SELECT 1 FROM eventPublic WHERE id=?", (members[2],)).fetchone()
assert not q("SELECT 1 FROM eventFeaturePublication").fetchone()
print("Passed backfill, publication, cancellation, archive, independent links, relink, revision and public visibility")
