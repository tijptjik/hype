"""Seed a single donor and public historical editions on a fresh disposable persona."""

from pathlib import Path
import sys, sqlite3, json

sys.path.insert(0, "scripts/eln")
from editions import migrate

root = Path(sys.argv[1]).resolve()
if (
    root.parent.parent != Path("/tmp")
    or not root.parent.name.startswith("hype-event-")
    or root.name != "v3"
):
    raise ValueError("Expected a disposable Event fixture")
(path,) = root.glob("d1/*/" + "?" * 64 + ".sqlite")
if not path.resolve().is_relative_to(root) or path.stat().st_nlink != 1:
    raise ValueError("Expected a private copy")
db = sqlite3.connect(path)
db.execute("pragma foreign_keys=on")
if not db.execute("select id from event where id='eln-2024'").fetchone():
    migrate(db, True)
with db:
    db.execute(
        "insert into revisionChangeSet(id,actorId,origin,createdAt) values('proof','fixture','user',datetime('now'))"
    )
    for table, key in [("project", "UMsz5DHb29Lx"), ("layer", "1msQMcuqfHrP")]:
        db.execute(
            f"insert into {table}RevisionWrite select {table}Id,'proof','proof',currentRevisionId from {table}RevisionHead where {table}Id=?",
            (key,),
        )
        db.execute(f"update {table} set isPublished=1 where id=?", (key,))
        db.execute(f"delete from {table}RevisionWrite where token='proof'")
    f = db.execute(
        "select id from feature where layerId='1msQMcuqfHrP' and json_extract(geometry,'$.type')='Point' and not isDraft and not isArchived limit 1"
    ).fetchone()[0]
    db.execute("insert into featureRevisionWriteScope values(?,'proof')", (f,))
    db.execute("update feature set isPublished=1 where id=?", (f,))
    db.execute(
        """insert into featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
 select 'proof',f.id,r.id,'proof',r.content,json_set(r.recordState,'$.isPublished',json('true')),r.sequence+1 from feature f join featureRevision r on r.id=f.currentRevisionId where f.id=?""",
        (f,),
    )
    db.execute(
        "update feature set currentRevisionId='proof',revisionVersion=revisionVersion+1 where id=?",
        (f,),
    )
    db.execute("delete from featureRevisionWriteScope where token='proof'")
    print(db.execute("select id,name from timedFeature where id=?", (f,)).fetchall())

    data = dict(
        featureIds=[f],
        active=True,
        publish=True,
        translations={"en": {"title": "Test pickup"}},
        purpose="pickupWindow",
        rules=[
            dict(
                kind="weekly",
                weekday=4,
                windows=[
                    dict(
                        key="night",
                        until="01:00",
                        untilDayOffset=1,
                        **{"from": "23:00"},
                    )
                ],
            )
        ],
    )
    db.execute(
        "insert into eventRevision(id,projectId,kind,resourceId,changeSetId,content) values('proof','UMsz5DHb29Lx','schedule','proof','proof',?)",
        (json.dumps(data),),
    )
