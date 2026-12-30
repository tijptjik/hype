"""Make ELN profiles and current assignments eligible for public listings locally."""
import json
from pathlib import Path
import sqlite3
import sys
import time

PROJECT = "vGBvWfSZNELM"
ACTOR = "migration:eln-public-people"
root = Path.cwd().resolve()
path = Path(sys.argv[1]).resolve(strict=True)
if not path.is_relative_to(root / ".wrangler/state/v3/d1"):
    raise SystemExit("Local D1 only")
backup = root / ".local/eln/people-fields" / f"before-public-{time.time_ns()}.sqlite"
backup.parent.mkdir(exist_ok=True, parents=True)
db = sqlite3.connect(path)
db.execute("PRAGMA foreign_keys=ON")
with db:
    db.execute("BEGIN IMMEDIATE")
    with sqlite3.connect(path) as source, sqlite3.connect(backup) as dest:
        source.backup(dest)
    print(backup)
    profiles = db.execute("""UPDATE person SET profile=json_set(profile,'$.published',json('true')),
      version=version+1,actorId=? WHERE projectId=? AND json_extract(profile,'$.published')=0""",
      (ACTOR, PROJECT)).rowcount
    assignments = roles = 0
    for edition, feature, event, role, version, raw in db.execute(
        "SELECT edition,featureId,eventId,role,version,members FROM currentLineup WHERE projectId=? AND members IS NOT NULL", (PROJECT,)
    ).fetchall():
        rows = json.loads(raw)
        hidden = [r for r in rows if not r["overrides"]["published"]]
        if not hidden:
            continue
        for row in hidden:
            row["overrides"]["published"] = True
        db.execute("""INSERT INTO peopleLineup(projectId,edition,featureId,eventId,role,version,members,actorId)
                    VALUES(?,?,?,?,?,?,?,?)""", (PROJECT,edition,feature,event,role,version+1,json.dumps(rows,ensure_ascii=False),ACTOR))
        assignments += len(hidden)
        roles += 1
    print(dict(profiles=profiles, assignments=assignments, roles=roles))
