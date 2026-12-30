"""Minimal shared storage for concurrent booking rehearsals."""

from pathlib import Path


def prepare(db):
    db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE revisionChangeSet(id TEXT PRIMARY KEY,actorId);
    CREATE TABLE organisation(id,isPublished,isArchived);
    CREATE TABLE project(id TEXT PRIMARY KEY,organisationId,isPublished,isArchived);
    CREATE TABLE layer(id TEXT PRIMARY KEY,projectId,isPublished,isArchived);
    CREATE TABLE feature(id TEXT PRIMARY KEY,projectId,layerId,isPublished,isArchived,isDraft,geometry);
    CREATE TABLE featureLocation(featureId PRIMARY KEY,locationId);
    CREATE TABLE featureI18n(featureId,title,locale,description,displayAddress);
    CREATE TABLE location(id TEXT PRIMARY KEY,state,sourceAvailability,ssId,ownerOrganisationId,redirectTargetId);
    CREATE TABLE locationRevision(id,locationId,version,origin,ssId,facts);
    CREATE TABLE locationRevisionI18n(revisionId,name,displayAddress,locale);
    CREATE TABLE locationDeletion(locationId);
    CREATE TABLE property(id TEXT PRIMARY KEY,projectId,dataType,min,max,audience);
    CREATE TABLE user(id TEXT PRIMARY KEY);
    INSERT INTO organisation VALUES('o',1,0);
    INSERT INTO project VALUES('p','o',1,0);
    INSERT INTO layer VALUES('1msQMcuqfHrP','p',1,0);
    INSERT INTO feature VALUES('donor','p','1msQMcuqfHrP',1,0,0,'{"type":"Point","coordinates":[114,22]}');
    INSERT INTO user VALUES('alice'),('bob');
    INSERT INTO revisionChangeSet VALUES('planner','planner'),('edit','planner'),('move','planner'),('cancel','planner');
    """)
    for number in (285, 286, 288, 289, 292, 293, 294, 295, 298):
        script = next(Path("migrations").glob(f"{number:04}_*.sql")).read_text()
        if number == 288:
            script = (
                "CREATE VIEW eventPlacement"
                + script.split("CREATE VIEW eventPlacement")[1]
            )
        db.executescript(script)
    db.execute("UPDATE layer SET displayMode='time'")
