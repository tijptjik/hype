-- Project-owned identities, independent of authentication. Each appearance covers all readings of one stop.
CREATE TABLE person (
 id TEXT PRIMARY KEY, projectId TEXT NOT NULL REFERENCES project(id),
 version INTEGER NOT NULL CHECK(version>0), profile TEXT NOT NULL CHECK(json_valid(profile)),
 actorId TEXT NOT NULL, UNIQUE(projectId,id)
);
CREATE INDEX person_project ON person(projectId);
CREATE TABLE personAppearance (
 projectId TEXT NOT NULL, edition TEXT NOT NULL, featureId TEXT NOT NULL REFERENCES feature(id), role TEXT NOT NULL CHECK(role IN ('author','reader','performer')),
 personId TEXT REFERENCES person(id), version INTEGER NOT NULL CHECK(version>0),
 overrides TEXT NOT NULL CHECK(json_valid(overrides)), actorId TEXT NOT NULL,
 PRIMARY KEY(edition,featureId,role), FOREIGN KEY(projectId,personId) REFERENCES person(projectId,id)
);
CREATE INDEX person_appearance_profile ON personAppearance(projectId,personId);
CREATE TABLE personHistory (
 projectId TEXT NOT NULL, resource TEXT NOT NULL, role TEXT NOT NULL, version INTEGER NOT NULL,
 actorId TEXT NOT NULL, personId TEXT, content TEXT NOT NULL, createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(projectId,resource,role,version)
);
CREATE TRIGGER person_history_update BEFORE UPDATE ON personHistory BEGIN SELECT raise(ABORT,'Immutable Person history'); END;
CREATE TRIGGER person_history_delete BEFORE DELETE ON personHistory BEGIN SELECT raise(ABORT,'Immutable Person history'); END;
CREATE TRIGGER person_guard BEFORE UPDATE ON person
 WHEN NEW.id<>OLD.id OR NEW.projectId<>OLD.projectId OR NEW.version<>OLD.version+1
 BEGIN SELECT raise(ABORT,'Invalid Person update'); END;
CREATE TRIGGER appearance_guard BEFORE UPDATE ON personAppearance
 WHEN NEW.edition<>OLD.edition OR NEW.featureId<>OLD.featureId OR NEW.role<>OLD.role OR NEW.projectId<>OLD.projectId OR NEW.version<>OLD.version+1
 BEGIN SELECT raise(ABORT,'Invalid appearance update'); END;
CREATE TRIGGER person_created AFTER INSERT ON person BEGIN
 INSERT INTO personHistory(projectId,resource,role,version,actorId,personId,content) VALUES(NEW.projectId,NEW.id,'profile',NEW.version,NEW.actorId,NEW.id,NEW.profile);
END;
CREATE TRIGGER person_edited AFTER UPDATE ON person BEGIN
 INSERT INTO personHistory(projectId,resource,role,version,actorId,personId,content) VALUES(NEW.projectId,NEW.id,'profile',NEW.version,NEW.actorId,NEW.id,NEW.profile);
END;
CREATE TRIGGER appearance_created AFTER INSERT ON personAppearance BEGIN
 SELECT raise(ABORT,'Wrong project') WHERE NOT EXISTS(SELECT 1 FROM feature WHERE id=NEW.featureId AND projectId=NEW.projectId);
 INSERT INTO personHistory(projectId,resource,role,version,actorId,personId,content) VALUES(NEW.projectId,NEW.edition||':'||NEW.featureId,NEW.role,NEW.version,NEW.actorId,NEW.personId,NEW.overrides);
END;
CREATE TRIGGER appearance_edited AFTER UPDATE ON personAppearance BEGIN
 SELECT raise(ABORT,'Wrong project') WHERE NOT EXISTS(SELECT 1 FROM feature WHERE id=NEW.featureId AND projectId=NEW.projectId);
 INSERT INTO personHistory(projectId,resource,role,version,actorId,personId,content) VALUES(NEW.projectId,NEW.edition||':'||NEW.featureId,NEW.role,NEW.version,NEW.actorId,NEW.personId,NEW.overrides);
END;
