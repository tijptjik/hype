"""Verify the two supplied pages on a disposable 0324 or later ELN snapshot."""

import csv
import json
from pathlib import Path
import sqlite3
import sys

from hardcover import FOLLOWUP, HERE, SUPPLIED, reviewed

TOKEN = "eln-supplied-hardcover-v1"


def heads(db):
    """Return all feature revision pointers, including those outside ELN."""
    return dict(db.execute("SELECT id,currentRevisionId FROM feature"))


def verify(db, before):
    """Verify active links and require every unrelated revision field to survive."""
    after = heads(db)
    assert after.keys() == before.keys()
    assert {fid for fid in after if before[fid] != after[fid]} == SUPPLIED
    with (HERE / "data/hardcover.csv").open() as source:
        targets = {row["featureId"]: row["url"] for row in csv.DictReader(source)}
    q = db.execute
    links = dict(
        q(
            "SELECT featureId,valueJson FROM featureProperty WHERE propertyId='eln_hardcover'"
        )
    )
    assert (
        len(links) == len(set(targets.values())) == 37
        and links.keys() == targets.keys()
    )
    for fid, url in targets.items():
        assert url.startswith("https://hardcover.app/books/")
        assert json.loads(links[fid]) == {
            "version": 1,
            "items": [
                {
                    "id": "hardcover",
                    "url": url,
                    "label": dict.fromkeys(("en", "zhHant", "zhHans"), "Hardcover"),
                }
            ],
        }
        prev, token, content = q(
            "SELECT previousRevisionId,changeSetId,content FROM featureRevision WHERE id=?",
            (after[fid],),
        ).fetchone()
        doc = json.loads(content)
        assert (
            doc["properties"].pop("eln_hardcover")["selection"]["valueJson"]
            == links[fid]
        )
        assert "hardcover.app/search" not in content
        if fid in SUPPLIED:
            assert token == TOKEN and prev == before[fid]
            assert doc == json.loads(
                q("SELECT content FROM featureRevision WHERE id=?", (prev,)).fetchone()[
                    0
                ]
            )
    assert not list(
        q("SELECT 1 FROM featureProperty WHERE valueJson LIKE '%hardcover.app/search%'")
    )
    assert not list(
        q("SELECT 1 FROM featureRevisionWriteScope WHERE token=?", (TOKEN,))
    )
    assert not list(q("PRAGMA foreign_key_check"))
    assert q("PRAGMA integrity_check").fetchall() == [("ok",)]
    print(
        "37 direct pages, 111 Hardcover labels, zero searches, two isolated revisions"
    )


if __name__ == "__main__":
    sql = FOLLOWUP.read_text()
    assert reviewed(True) in sql
    db = sqlite3.connect(":memory:")
    with sqlite3.connect(
        Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True
    ) as source:
        source.backup(db)
    db.execute("PRAGMA foreign_keys=ON")
    before = heads(db)
    for _ in range(2):
        db.executescript("BEGIN;\n" + sql + "\nCOMMIT;")
        verify(db, before)
