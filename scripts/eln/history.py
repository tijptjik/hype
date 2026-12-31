"""Revision-backed ELN archive and accepted venue placements. CLI only rehearses copies."""

import json
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from editions import EDITIONS, PROJECT

CHANGE = "eln-history-v1"
ZONE = "Asia/Hong_Kong"
# First local start, count and programme closing time. See history.md for the source discrepancies.
WINDOWS = {
    2024: ("15:30", 6, "18:30"),
    2025: ("18:00", 9, "22:30"),
    2026: ("18:00", 10, "22:40"),
}
# Reuse only a reviewed pin at the same venue, never the other Feature's overrides or Area.
LINKS = {
    "eln2024Spot003": (
        "elnBook00008",
        "g-iFAAvugprR",
        "La Biblioteca Italian Library, R H210, Block B, PMQ, 35 Aberdeen Street, Central",
    ),
    "eln2025Book003": (
        "eln2024Spot004",
        "E1hGYBiAD5YD",
        "La Galerie Paris 1839, G/F, 74 Hollywood Rd, Central, Hong Kong",
    ),
    "eln2025Book004": (
        "elnBook00008",
        "g-iFAAvugprR",
        "La Biblioteca Italian Library Hong Kong, PMQ - Hollywood, Central, Hong Kong",
    ),
    "eln2025Book011": (
        "elnBook00004",
        "fH_D5BSkcrYj",
        "Wyndham Social, G/F, 33 Wyndham St, Central",
    ),
    "eln2027BookDE": (
        "elnBook00003",
        "7FMSUmwdtjla",
        "Print Art Contemporary, SG03-07, Block A, PMQ, 35 Aberdeen St, Central",
    ),
    "eln2027Slot02": (
        "eln2025Book009",
        "NTv1StK02dTr",
        "Parenthèses, 2F, Duke Wellington House, 14-24 Wellington St, Central",
    ),
    "eln2027Slot04": (
        "elnBook00004",
        "fH_D5BSkcrYj",
        "Wyndham Social, Social Commons, G/F, 33 Wyndham St, Central",
    ),
    "eln2027Slot07": (
        "elnBook00004",
        "fH_D5BSkcrYj",
        "Wyndham Social, Exhibition area, G/F, 33 Wyndham St, Central",
    ),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def append(db, key, data, kind="event"):
    """Project new resources through the same revision triggers as the editor."""
    revision = CHANGE + "-" + key
    if kind == "event":
        clock = {key: data[key] for key in ("start", "end")}
        for field in ("start", "end"):
            clock[field + "Utc"] = int(
                datetime.fromisoformat(clock[field])
                .replace(tzinfo=ZoneInfo(ZONE))
                .timestamp()
            )
        data["clock"] = clock
    db.execute(
        """INSERT INTO eventRevision(id,projectId,kind,resourceId,changeSetId,content)
        VALUES(?,?,?,?,?,?)""",
        (revision, PROJECT, kind, key, CHANGE, json.dumps(data)),
    )
    return revision


def archive(db, year):
    layer, day = EDITIONS[year]
    programme = f"eln-{year}"
    first, count, closing = WINDOWS[year]
    start = datetime.fromisoformat(day + "T" + first)
    stops = db.execute(
        """SELECT f.id,i.title FROM feature f JOIN featureI18n i
        ON i.featureId=f.id AND i.locale='en' JOIN layer l ON l.id=f.layerId
        WHERE f.projectId=? AND l.projectId=f.projectId AND l.id=? AND l.isPublished
        AND NOT l.isArchived AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived
        ORDER BY f.id""",
        (PROJECT, layer),
    ).fetchall()
    prefix, total = {
        2024: ("eln2024Spot", 4),
        2025: ("eln2025Book", 13),
        2026: ("elnBook00", 11),
    }[year]
    require(
        [s[0] for s in stops] == [prefix + f"{i:03}" for i in range(1, total + 1)],
        programme,
    )
    require(
        not db.execute(
            """SELECT 1 FROM event e LEFT JOIN programmeLayer pl ON pl.programmeId=e.id
        WHERE e.projectId=? AND (pl.layerId=? OR (e.type='programme' AND substr(e.start,1,4)=?))""",
            (PROJECT, layer, str(year)),
        ).fetchone(),
        "Existing programme: " + programme,
    )
    require(
        not db.execute(
            """SELECT 1 FROM eventSchedule s,json_each(s.content,'$.featureIds') j
        JOIN feature f ON f.id=j.value WHERE s.projectId=? AND f.layerId=?""",
            (PROJECT, layer),
        ).fetchone(),
        "Existing schedules: " + programme,
    )
    old, mode = db.execute(
        """SELECT currentRevisionId,displayMode FROM layerRevisionHead h
        JOIN layer l ON l.id=h.layerId WHERE h.layerId=?""",
        (layer,),
    ).fetchone()
    require(mode in ("standard", "time"), "Unexpected layer mode")
    if mode == "standard":
        revision = CHANGE + "-" + layer
        db.execute(
            "INSERT INTO layerRevisionWrite VALUES(?,?,?,?)",
            (layer, CHANGE, revision, old),
        )
        db.execute("UPDATE layer SET displayMode='time' WHERE id=?", (layer,))
        db.execute(
            """INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
            SELECT ?,layerId,id,?,json_set(content,'$.record.displayMode','time')
            FROM layerRevision WHERE id=?""",
            (revision, CHANGE, old),
        )
        db.execute(
            """UPDATE layerRevisionHead SET currentRevisionId=?,generation=generation+1
            WHERE layerId=? AND currentRevisionId=?""",
            (revision, layer, old),
        )
        db.execute(
            "DELETE FROM layerRevisionWrite WHERE layerId=? AND token=?",
            (layer, CHANGE),
        )
    starts = [
        dict(
            key=f"reading-{i}",
            day=day,
            start=(start + timedelta(minutes=30 * i)).isoformat(timespec="minutes"),
        )
        for i in range(count)
    ]
    base = dict(
        timeZone=ZONE,
        status="published",
        locationIds=[],
        layerIds=[],
        properties={},
        permissions={},
        exclusive=None,
        capacity=None,
        expectedAmount=None,
        collectedAmount=None,
    )
    append(
        db,
        programme,
        dict(
            base,
            type="programme",
            parentId=None,
            programmeLayerIds=[layer],
            featureIds=[],
            source=None,
            micrositeTemplate="books",
            translations={"en": {"title": f"European Literature Night {year}"}},
            start=starts[0]["start"],
            end=day + "T" + closing,
        ),
    )
    for fid, title in stops:
        schedule = "reading-" + fid
        common = dict(
            featureIds=[fid],
            translations={"en": {"title": title}},
            exclusive=None,
            capacity=None,
            permissions={},
        )
        revision = append(
            db,
            schedule,
            dict(
                common,
                programmeId=programme,
                purpose="event",
                active=True,
                publish=True,
                rules=[],
                holidays=[],
                starts=starts,
                exceptions={},
            ),
            "schedule",
        )
        for slot in starts:
            source = dict(
                scheduleId=schedule, revisionId=revision, day=day, key=slot["key"]
            )
            end = datetime.fromisoformat(slot["start"]) + timedelta(minutes=10)
            append(
                db,
                fid + "-" + slot["key"],
                dict(
                    base,
                    **common,
                    type="event",
                    parentId=programme,
                    programmeLayerIds=[],
                    source=source,
                    start=slot["start"],
                    end=end.isoformat(timespec="minutes"),
                ),
            )


def link(db, fid, reference, venue, address):
    """Attach a reviewed location only while both the unlinked pin and venue agree."""
    if db.execute("SELECT 1 FROM featureLocation WHERE featureId=?", (fid,)).fetchone():
        return
    row = db.execute(
        """SELECT f.currentRevisionId,f.revisionVersion,r.content,r.recordState,f.geometry,f.addressMeta
      FROM feature f JOIN featureRevision r ON r.id=f.currentRevisionId
      JOIN featureI18n i ON i.featureId=f.id AND i.locale='en'
      JOIN featureLocationHistory h ON h.featureId=f.id AND h.action='unlink'
      WHERE f.id=? AND f.projectId=? AND f.layerId=? AND i.displayAddress=?
      AND f.isPublished AND NOT f.isArchived AND NOT f.isDraft AND f.associationRelation='locatedAt'
      AND (f.localLocationBrands IS NULL OR json_extract(f.localLocationBrands,'$.brands')='[]')
      AND h.createdAt LIKE '2026-11-24T09:14:%' AND h.geometry=f.geometry
      AND NOT EXISTS(SELECT 1 FROM featureLocationHistory h2 WHERE h2.featureId=f.id AND h2.createdAt>h.createdAt)
      """,
        (fid, PROJECT, EDITIONS[int(fid[3:7])][0], address),
    ).fetchone()
    require(row, "Changed target: " + fid)
    old, sequence, raw, state, old_point, metadata = row
    content = json.loads(raw)
    # The link trigger clears the detached projection. Never discard a real brand.
    require(content["detachedBrands"] in (None, []), "Review detached brands: " + fid)
    content["detachedBrands"] = None
    placement = content["placement"]
    require(
        not placement["location"]
        and placement["geometry"] == json.loads(old_point)
        and placement["addressMeta"] == json.loads(metadata),
        "Changed placement: " + fid,
    )
    pin = db.execute(
        """SELECT f.geometry,f.spatialIndex,fl.locationRevisionId,h.id
        FROM feature f JOIN featureLocation fl ON fl.featureId=f.id
        JOIN locationSharedHead h ON h.locationId=fl.locationId AND h.sourceRevisionId=fl.locationRevisionId
        JOIN eventVenue v ON v.id=fl.locationId
        WHERE f.id=? AND f.projectId=? AND fl.locationId=? AND fl.locationRevisionId=fl.factsRevisionId
        AND json_extract(f.spatialIndex,'$.geometry')=f.geometry
        AND json_extract(f.geometry,'$.coordinates[0]')=coalesce(json_extract(h.corrections,'$.location.choice.value.geometry.coordinates[0]'),v.lng)
        AND json_extract(f.geometry,'$.coordinates[1]')=coalesce(json_extract(h.corrections,'$.location.choice.value.geometry.coordinates[1]'),v.lat)
        """,
        (reference, PROJECT, venue),
    ).fetchone()
    require(pin, "Review venue coordinates: " + fid)
    geometry, index, source, shared = pin
    point = json.loads(geometry)
    revision = CHANGE + "-" + fid
    policy = dict(
        nameMode="independent",
        locationMode="independent",
        factsSharedRevision=shared,
        locationSharedRevision=shared,
    )
    placement["geometry"] = point
    placement["addressMeta"].update(
        zip(("longitude", "latitude"), point["coordinates"])
    )
    placement["location"] = dict(
        locationId=venue,
        associationVersion=revision,
        factsRevisionId=source,
        locationRevisionId=source,
        acceptedOverrides={},
        factsOrganisationRevision=None,
        locationOrganisationRevision=None,
        occupancyRevisionId=None,
        addressRevisionId=None,
        membershipRevisionIds=[],
        placementOverrides={},
        acceptedGeometry=point,
        acceptancePolicy=policy,
        acceptanceProposalId=None,
        memberships=[],
    )
    db.execute("INSERT INTO featureRevisionWriteScope VALUES(?,?)", (fid, CHANGE))
    db.execute(
        """UPDATE feature SET geometry=?,spatialIndex=?,addressMeta=?,mtrStation=NULL,
        mtrExit=NULL,mtrDistance=NULL,mtrResolution=NULL WHERE id=?""",
        (geometry, index, json.dumps(placement["addressMeta"]), fid),
    )
    db.execute(
        """INSERT INTO featureLocation(featureId,locationId,factsRevisionId,locationRevisionId,
        version,actorId,acceptedGeometry,acceptancePolicy) VALUES(?,?,?,?,?,'eln-import',?,?)""",
        (fid, venue, source, source, revision, geometry, json.dumps(policy)),
    )
    db.execute(
        """INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
        VALUES(?,?,?,?,?,?,?)""",
        (revision, fid, old, CHANGE, json.dumps(content), state, sequence + 1),
    )
    db.execute(
        "UPDATE feature SET currentRevisionId=?,revisionVersion=revisionVersion+1 WHERE id=?",
        (revision, fid),
    )
    db.execute(
        "DELETE FROM featureRevisionWriteScope WHERE featureId=? AND token=?",
        (fid, CHANGE),
    )


def verify_durations(db):
    """Reject incomplete or non-ten-minute editions without rewriting editorial heads."""
    for year, expected in ((2024, 24), (2025, 117), (2026, 110), (2027, 81)):
        counts = db.execute(
            """SELECT count(*), sum(i.endUtc-i.startUtc=600 AND unixepoch(e.end)-unixepoch(e.start)=600)
            FROM event e LEFT JOIN eventInstant i ON i.id=e.id
            WHERE e.projectId=? AND e.parentId=?""",
            (PROJECT, f"eln-{year}"),
        ).fetchone()
        require(
            counts == (expected, expected),
            f"Review reading durations for {year}: {counts}",
        )


def migrate(db):
    """Apply one atomic content migration on a dedicated connection."""
    require(not db.in_transaction, "Use a dedicated connection")
    db.execute("PRAGMA foreign_keys=ON")
    with db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute(
            "SELECT 1 FROM revisionChangeSet WHERE id=? AND origin='migration' AND actorId='eln-import'",
            (CHANGE,),
        ).fetchone():
            verify_durations(db)
            return False
        db.execute(
            """INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
            VALUES(?,'eln-import','migration','ELN archive and confirmed venue pins',strftime('%Y-%m-%dT%H:%M:%fZ','now'))""",
            (CHANGE,),
        )
        for year in WINDOWS:
            archive(db, year)
        for fid, record in LINKS.items():
            link(db, fid, *record)
        verify_durations(db)
        require(
            not db.execute("PRAGMA foreign_key_check").fetchone(),
            "Foreign key violation",
        )
    return True


if __name__ == "__main__":
    import sys

    db = sqlite3.connect(":memory:")
    with sqlite3.connect(
        Path(sys.argv[1]).resolve().as_uri() + "?mode=ro", uri=True
    ) as source:
        source.backup(db)
    migrate(db)
    changes = db.total_changes
    require(not migrate(db) and changes == db.total_changes, "Replay changed rows")
    print(
        db.execute(
            "SELECT parentId,count(*) FROM event JOIN eventPublic USING(id) WHERE projectId=? GROUP BY parentId",
            (PROJECT,),
        ).fetchall()
    )
