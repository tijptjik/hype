"""Import selected edition credits into a local Hype database. Defaults to rehearsal."""
import argparse
import csv
import json
import sqlite3
import unicodedata
import uuid
from pathlib import Path

PROJECT = "vGBvWfSZNELM"
ACTOR = "eln-translator-import"
ROOT = Path(__file__).resolve().parents[2]


def identity(name):
    return unicodedata.normalize("NFC", name.strip()).casefold()


def migrate(db, confirmed=None):
    migration = ROOT / "migrations/0329_people_fields.sql"
    if not db.execute("SELECT 1 FROM d1_migrations WHERE name=?", (migration.name,)).fetchone():
        statement = ""
        for line in migration.read_text().splitlines(True):
            statement += line
            if sqlite3.complete_statement(statement):
                db.execute(statement)
                statement = ""
        db.execute("INSERT INTO d1_migrations(name) VALUES(?)", (migration.name,))
    db.execute("INSERT OR IGNORE INTO peopleField VALUES(?,'translator','Translator',1,?)", (PROJECT, ACTOR))
    db.execute("""INSERT OR IGNORE INTO layerPeopleField
        SELECT projectId,id,'translator',? FROM layer WHERE projectId=?""", (ACTOR, PROJECT))
    # Never merge a foreign contributor's identity solely on a name match.
    # Explicit, reviewed IDs can refer to any available global profile.
    confirmed = confirmed or {}
    for key in confirmed.values():
        if not db.execute("""SELECT 1 FROM person WHERE id=? AND
            (projectId=? OR json_extract(profile,'$.published')=1)""", (key, PROJECT)).fetchone():
            raise ValueError("Unavailable confirmed person")
    profiles = {}
    for key, name in db.execute("SELECT id,json_extract(profile,'$.name.en') FROM person WHERE projectId=?", (PROJECT,)):
        if name:
            profiles.setdefault(identity(name), []).append(key)
    with (ROOT / "scripts/eln/data/2027/books.csv").open(encoding="utf-8-sig") as source:
        current = {row["featureId"]: row["translator"] for row in csv.DictReader(source)}
    books = db.execute("""SELECT a.edition,a.featureId,i.title,fp.value FROM personAppearance a
        JOIN featureI18n i ON i.featureId=a.featureId AND i.locale='en'
        LEFT JOIN featureProperty fp ON fp.featureId=a.featureId AND fp.propertyId='eln_translator'
        WHERE a.projectId=? AND a.role='author' ORDER BY 1,2""", (PROJECT,)).fetchall()
    if len(books) != 37 or len(current) != 9:
        raise ValueError("Review changed ELN inventory")
    for edition, feature, title, raw in books:
        # Jacaranda's old field describes a different English edition.
        credit = current[feature] if edition == "eln-2027" else raw
        if not credit:
            print("No selected credit:", title)
            continue
        if credit != raw:
            raise ValueError((feature, credit, raw))
        if db.execute("""SELECT 1 FROM currentLineup WHERE projectId=? AND edition=? AND featureId=?
                         AND eventId='' AND role='translator'""", (PROJECT, edition, feature)).fetchone():
            continue
        rows = []
        for name in credit.split(" and "):
            linked = confirmed.get(identity(name))
            matches = [linked] if linked else profiles.setdefault(identity(name), [])
            if len(matches) > 1:
                raise ValueError("Ambiguous profile: " + name)
            if not matches:
                key = "eln-translator-" + str(uuid.uuid5(uuid.NAMESPACE_URL, identity(name)))
                profile = dict(name=dict(en=name), bio={}, portrait="", socials={}, published=True)
                db.execute("INSERT INTO person(id,projectId,version,profile,actorId) VALUES(?,?,1,?,?)", (key, PROJECT, json.dumps(profile), ACTOR))
                matches.append(key)
            rows.append(dict(personId=matches[0], overrides=dict(published=True, socials={})))
        db.execute("""INSERT INTO peopleLineup(projectId,edition,featureId,eventId,role,version,members,actorId)
                      VALUES(?,?,?,'','translator',1,?,?)""", (PROJECT, edition, feature, json.dumps(rows), ACTOR))
    counts = db.execute("""SELECT count(DISTINCT featureId),count(*),count(DISTINCT personId)
        FROM currentAppearance WHERE projectId=? AND role='translator' AND eventId=''""", (PROJECT,)).fetchone()
    print("Books, credits, people:", counts)
    if counts != (30, 33, 32):
        raise ValueError("Review translator inventory")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("database", type=Path)
    parser.add_argument("--person-map", type=Path, help="Reviewed JSON object mapping credited names to global person IDs")
    parser.add_argument("--apply-with-backup", type=Path)
    args = parser.parse_args()
    confirmed = {}
    if args.person_map:
        for name, key in json.loads(args.person_map.read_text()).items():
            if identity(name) in confirmed or not isinstance(key, str) or not key:
                raise ValueError("Invalid or duplicate confirmed name")
            confirmed[identity(name)] = key
    db = sqlite3.connect(args.database.resolve(strict=True).as_uri() + "?mode=rw", uri=True)
    db.execute("PRAGMA foreign_keys=ON")
    backup = args.apply_with_backup
    if backup:
        backup.touch(mode=0o600, exist_ok=False)
        with sqlite3.connect(backup) as copy:
            db.backup(copy)
            if copy.execute("PRAGMA quick_check").fetchone() != ("ok",):
                raise ValueError("Invalid backup")
    db.execute("BEGIN IMMEDIATE")
    before = dict(db.execute("SELECT id,profile FROM person"))
    migrate(db, confirmed)
    changes = db.total_changes
    migrate(db, confirmed)
    if db.total_changes != changes or not before.items() <= dict(db.execute("SELECT id,profile FROM person")).items():
        raise ValueError("Replay or preservation failure")
    print("Changes:", changes, "preserved profiles:", len(before))
    db.commit() if backup else db.rollback()
