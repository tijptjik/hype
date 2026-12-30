"""Rehearse ELN Reading and Books adoption in memory. No source writes."""

import argparse
import json
from pathlib import Path
import sqlite3

ROOT = Path(__file__).parent
PROJECT = "vGBvWfSZNELM"
TOKEN = "eln-reading-types-v1"
LAYERS = {
    "lvWu_dCwiVZt": [f"eln2024Spot{i:03}" for i in range(1, 5)],
    "0bf1RYWdpaAt": [f"eln2025Book{i:03}" for i in range(1, 14)],
    "vli8hfmD-XEZ": [f"elnBook{i:05}" for i in range(1, 12)],
    "zJJawV9ay56p": ["eln2027BookCZ", "eln2027BookDE"]
    + [f"eln2027Slot{i:02}" for i in [2, 4, 5, 6, 7, 8, 9]],
}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def policy(db, scope, key):
    row = db.execute(
        "select definition,namingRules,version from featureIntentPolicy where scopeType=? and scopeId=?",
        (scope, key),
    ).fetchone()
    definition, rules, version = row or (None, "{}", 0)
    return json.loads(definition) if definition else None, json.loads(rules), version


def write_policy(db, actor, scope, key, definition, rules, version):
    """Append scope history without changing the parent's catalogue or existing naming rules."""
    row = (
        scope,
        key,
        json.dumps(definition) if definition is not None else None,
        version + 1,
        actor,
        json.dumps(rules),
    )
    db.execute(
        """INSERT INTO featureIntentPolicy(scopeType,scopeId,definition,version,actorId,namingRules)
 VALUES(?,?,?,?,?,?) ON CONFLICT(scopeType,scopeId) DO UPDATE SET definition=excluded.definition,
 namingRules=excluded.namingRules,version=excluded.version,actorId=excluded.actorId""",
        row,
    )
    db.execute(
        """INSERT INTO featureIntentPolicyRevision(id,scopeType,scopeId,definition,version,actorId,namingRules,createdAt)
 VALUES(?,?,?,?,?,?,?,datetime('now'))""",
        (TOKEN + "-" + scope + "-" + key, *row),
    )


def upgrade(db, actor):
    """Apply in a caller-owned transaction after importing ELN. Roll back all conflicts."""
    require(db.in_transaction, "Transaction required")
    if db.execute("SELECT 1 FROM revisionChangeSet WHERE id=?", (TOKEN,)).fetchone():
        return
    require(
        db.execute("select 1 from user where id=?", (actor,)).fetchone(),
        "Unknown migration actor",
    )
    org, hub = db.execute(
        """select o.id,coalesce(o.hubId,(select id from hub where code='core')) from project p join organisation o on p.organisationId=o.id where p.id=? and p.code='eln'""",
        (PROJECT,),
    ).fetchone()
    db.execute(
        "insert into revisionChangeSet(id,actorId,origin,reason,createdAt) values(?,?,'migration','ELN Reading and Books template',strftime('%Y-%m-%dT%H:%M:%fZ','now'))",
        (TOKEN, actor),
    )
    defaults = json.loads((ROOT / "reading-types.json").read_text())
    reading = defaults.pop()
    # Freeze the existing effective catalogue when adopting a project override.
    current, rules, version = policy(db, "project", PROJECT)
    existing = next(
        value
        for value in [
            current,
            policy(db, "organisation", org)[0],
            policy(db, "hub", hub)[0],
            defaults,
        ]
        if value is not None
    )

    def extend(types):
        prior = [item for item in types if item["id"] == "reading"]
        require(not prior or prior == [reading], "Reading type conflict")
        require(len(types) < 50 or prior, "Catalogue full")
        return types if prior else [*types, reading]

    write_policy(db, actor, "project", PROJECT, extend(existing), rules, version)
    for layer, ids in LAYERS.items():
        subset, names, n = policy(db, "layer", layer)
        if subset is not None:
            if all(isinstance(v, str) for v in subset):
                if "reading" not in subset:
                    subset.append("reading")
            else:
                subset = extend(subset)
        if (
            layer == "zJJawV9ay56p"
            and names.get("object", {}).get("registry", {}).get("id")
            == "eln-2027-books-v1"
        ):
            names.setdefault("reading", names["object"])
        if subset is not None or names != policy(db, "layer", layer)[1]:
            write_policy(db, actor, "layer", layer, subset, names, n)
        for fid in ids:
            # Only untyped accepted stops from the reviewed edition may be adopted.
            row = db.execute(
                """select f.currentRevisionId,f.revisionVersion,r.recordState,r.content from feature f
    join featureRevision r on r.featureId=f.id and r.id=f.currentRevisionId
    where f.id=? and f.layerId=? and f.projectId=? and f.featureType is null and f.kind is null
    and f.associationRelation is null and not f.isDraft and not f.isPendingReview and not f.isArchived
    and not exists(select 1 from featureLocation fl where fl.featureId=f.id)""",
                (fid, layer, PROJECT),
            ).fetchone()
            require(row, "Review missing, reclassified or linked stop " + fid)
            previous, seq, state, raw = row
            data = json.loads(raw)
            require(
                not any(
                    data["profile"].get(k)
                    for k in ["kind", "associationRelation", "featureType"]
                ),
                "Review typed profile",
            )
            data["profile"].update(
                featureType="reading", kind="object", associationRelation="locatedAt"
            )
            revision = TOKEN + "-" + fid
            db.execute(
                "INSERT INTO featureRevisionWriteScope VALUES(?,?)", (fid, TOKEN)
            )
            db.execute(
                """insert into featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence) values(?,?,?,?,?,?,?)""",
                (revision, fid, previous, TOKEN, json.dumps(data), state, seq + 1),
            )
            db.execute(
                """update feature set featureType='reading',kind='object',associationRelation='locatedAt',currentRevisionId=?,revisionVersion=revisionVersion+1 where id=? and currentRevisionId=?""",
                (revision, fid, previous),
            )
            db.execute(
                "delete from featureRevisionWriteScope where featureId=? and token=?",
                (fid, TOKEN),
            )
    # Use ordinary event revision triggers. Never rewrite existing explicit choices or child sessions.
    for year, layer in zip(range(2024, 2028), LAYERS):
        db.execute(
            """insert into eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
   select ?||'-'||e.id,e.projectId,'event',e.id,e.revisionId,?,json_set(e.content,'$.micrositeTemplate','books')
   from event e join programmeLayer pl on pl.programmeId=e.id and pl.layerId=? where e.id=? and e.projectId=?
   and e.type='programme' and e.parentId is null and e.status='published' and json_type(e.content,'$.micrositeTemplate') is null""",
            (TOKEN, TOKEN, layer, "eln-" + str(year), PROJECT),
        )
    require(
        not db.execute("pragma foreign_key_check").fetchone(), "Foreign key failure"
    )


def rehearse(path):
    source = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    db = sqlite3.connect(":memory:")
    source.backup(db)
    source.close()
    db.execute("pragma foreign_keys=on")
    actor = db.execute(
        "select actorId from featureIntentPolicy where scopeId='zJJawV9ay56p'"
    ).fetchone()[0]

    def snapshot():
        return [
            db.execute(sql).fetchall()
            for sql in [
                "select * from featureLocation order by featureId",
                "select * from featureComputedName order by featureId,locale",
                "select * from feature where id='13RxOcsxjHLi'",
                "select * from event where parentId='eln-2027' order by id",
                "select * from eventSchedule where programmeId='eln-2027' order by id",
            ]
        ]

    before = snapshot()
    db.execute("BEGIN IMMEDIATE")
    upgrade(db, actor)
    total = db.total_changes
    upgrade(db, actor)
    require(
        total == db.total_changes and before == snapshot(),
        "Changed unrelated data or non-idempotent",
    )
    require(len(before[3]) == 81 and len(before[4]) == 9, "Incomplete schedules")
    require(
        db.execute(
            "select count(*) from feature where projectId=? and featureType='reading' and kind='object' and associationRelation='locatedAt'",
            (PROJECT,),
        ).fetchone()
        == (37,),
        "Unexpected stop count",
    )
    require(
        db.execute(
            "select json_extract(content,'$.micrositeTemplate') from event where id='eln-2027'"
        ).fetchone()
        == ("books",),
        "Unexpected template",
    )
    db.commit()
    print(
        "37 Reading stops, 9 schedules, 81 sessions, names and associations preserved"
    )
    return db


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path)
    rehearse(parser.parse_args().database).close()
