"""Build the 0324 and 0326 inputs from reviewed Hardcover work records (#195)."""

import csv
import json
from pathlib import Path
import re
import sqlite3
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
MIGRATION = ROOT / "migrations/0324_eln_hardcover_dutch.sql"
FOLLOWUP = ROOT / "migrations/0326_eln_supplied_hardcover.sql"
SUPPLIED = {"eln2025Book012", "elnBook00011"}
START = "-- BEGIN reviewed Hardcover works"
END = "-- END reviewed Hardcover works"


def reviewed(supplied=False):
    """Map only exact 0318 seed payloads to evidence-backed work pages."""
    seed = (ROOT / "migrations/0318_eln_hardcover.sql").read_text()
    db = sqlite3.connect(":memory:")
    db.executescript(seed.split("CREATE TABLE _elnRun")[0])
    original = dict(db.execute("SELECT fid,url FROM _elnLinks"))
    with (HERE / "data/hardcover.csv").open() as source:
        rows = list(csv.DictReader(source))
    assert len(rows) == len(original) == 37
    lines = []
    for row in rows:
        fid = row["featureId"]
        old = original.pop(fid)
        url = row["url"]
        assert re.fullmatch(r"https://hardcover\.app/books/[a-z0-9-]+", url)
        if supplied:
            if fid in SUPPLIED:
                values = (fid, row["title"], row["programmeISBN"], url)
                quoted = [
                    db.execute("SELECT quote(?)", (v,)).fetchone()[0] for v in values
                ]
                lines.append(
                    "INSERT INTO _elnSupplied VALUES(" + ",".join(quoted) + ");"
                )
            continue
        if fid not in SUPPLIED:
            assert row["workId"].isdigit() and row["matchedISBN"].isdigit()
            assert row["matchedTitle"] and row["matchedAuthor"]
        else:
            assert "/search?" in old
            url = None  # Keep the applied 0324 payload immutable.
        labels = (
            ["Search Hardcover", "搜尋 Hardcover", "搜索 Hardcover"]
            if "/search?" in old
            else ["View on Hardcover", "在 Hardcover 查看", "在 Hardcover 查看"]
        )
        item = dict(
            id="hardcover", url=old, label=dict(zip(["en", "zhHant", "zhHans"], labels))
        )
        prior = json.dumps(
            dict(version=1, items=[item]), ensure_ascii=False, separators=(",", ":")
        )
        values = (fid, row["title"], prior, url or None)
        quoted = [db.execute("SELECT quote(?)", (v,)).fetchone()[0] for v in values]
        lines.append("INSERT INTO _elnTargets VALUES(" + ",".join(quoted) + ");")
    return "\n".join(lines)


if __name__ == "__main__":
    assert reviewed() in MIGRATION.read_text()
    sql = FOLLOWUP.read_text()
    start, end = (tag.replace("reviewed", "supplied") for tag in (START, END))
    result = (
        sql.split(start)[0]
        + start
        + "\n"
        + reviewed(True)
        + "\n"
        + end
        + sql.split(end)[1]
    )
    if sys.argv[1:] == ["--write"]:
        FOLLOWUP.write_text(result)
    elif sql != result:
        raise SystemExit("Hardcover migration differs from supplied records")
