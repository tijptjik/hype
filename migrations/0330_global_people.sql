-- The original project remains immutable provenance for history and uploads.
-- Snapshot custody once, including positional INSERTs from historical importers.
CREATE TABLE personCustody(
 personId TEXT PRIMARY KEY NOT NULL REFERENCES person(id),
 organisationId TEXT NOT NULL REFERENCES organisation(id)
);
CREATE INDEX person_custodian ON personCustody(organisationId);
INSERT INTO personCustody SELECT id,(SELECT organisationId FROM project WHERE id=p.projectId) FROM person p;
CREATE TRIGGER person_custodian_created AFTER INSERT ON person BEGIN
 INSERT INTO personCustody VALUES(NEW.id,(SELECT organisationId FROM project WHERE id=NEW.projectId));
END;
CREATE TRIGGER person_custodian_update BEFORE UPDATE ON personCustody BEGIN
 SELECT raise(ABORT,'Immutable Person custody');
END;
CREATE TRIGGER person_custodian_delete BEFORE DELETE ON personCustody BEGIN
 SELECT raise(ABORT,'Immutable Person custody');
END;

-- Keep the feature/project guards and history triggers. Copy before reinstalling
-- triggers so no duplicate history or computed-name changes are generated.
CREATE TABLE _appearance0330 AS SELECT * FROM personAppearance;
DROP TABLE personAppearance;
CREATE TABLE personAppearance (
 projectId TEXT NOT NULL, edition TEXT NOT NULL, featureId TEXT NOT NULL REFERENCES feature(id), role TEXT NOT NULL CHECK(role IN ('author','reader','performer')),
 personId TEXT REFERENCES person(id), version INTEGER NOT NULL CHECK(version>0),
 overrides TEXT NOT NULL CHECK(json_valid(overrides)), actorId TEXT NOT NULL,
 PRIMARY KEY(edition,featureId,role)
);
INSERT INTO personAppearance SELECT * FROM _appearance0330;
DROP TABLE _appearance0330;
CREATE INDEX person_appearance_profile ON personAppearance(projectId,personId);
CREATE TRIGGER appearance_guard BEFORE UPDATE ON personAppearance
 WHEN NEW.edition<>OLD.edition OR NEW.featureId<>OLD.featureId OR NEW.role<>OLD.role OR NEW.projectId<>OLD.projectId OR NEW.version<>OLD.version+1
 BEGIN SELECT raise(ABORT,'Invalid appearance update'); END;
CREATE TRIGGER appearance_created AFTER INSERT ON personAppearance BEGIN
 SELECT raise(ABORT,'Wrong project') WHERE NOT EXISTS(SELECT 1 FROM feature WHERE id=NEW.featureId AND projectId=NEW.projectId);
 INSERT INTO personHistory(projectId,resource,role,version,actorId,personId,content) VALUES(NEW.projectId,NEW.edition||':'||NEW.featureId,NEW.role,NEW.version,NEW.actorId,NEW.personId,NEW.overrides);
END;
CREATE TRIGGER appearance_edited AFTER UPDATE ON personAppearance BEGIN
 SELECT raise(ABORT,'Wrong project') WHERE NOT EXISTS(SELECT 1 FROM feature WHERE id=NEW.featureId AND projectId=NEW.projectId);
 INSERT INTO personHistory(projectId,resource,role,version,actorId,personId,content) VALUES(NEW.projectId,NEW.edition||':'||NEW.featureId,NEW.role,NEW.version,NEW.actorId,NEW.personId,NEW.overrides);
END;
CREATE TRIGGER eln_author_credit AFTER UPDATE ON personAppearance WHEN NEW.projectId='vGBvWfSZNELM' AND NEW.role='author' AND NEW.edition='eln-2027' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=NEW.featureId AND n.locale=featureI18n.locale) WHERE featureId=NEW.featureId;
END;
CREATE TRIGGER eln_author_added AFTER INSERT ON personAppearance WHEN NEW.projectId='vGBvWfSZNELM' AND NEW.role='author' AND NEW.edition='eln-2027' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=NEW.featureId AND n.locale=featureI18n.locale) WHERE featureId=NEW.featureId;
END;
CREATE TRIGGER eln_author_removed AFTER DELETE ON personAppearance WHEN OLD.projectId='vGBvWfSZNELM' AND OLD.role='author' AND OLD.edition='eln-2027' BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=OLD.featureId AND n.locale=featureI18n.locale) WHERE featureId=OLD.featureId;
END;
DROP VIEW featureComputedName;
CREATE VIEW featureComputedName AS
SELECT legacy.featureId,legacy.locale,
 CASE WHEN i.nameOverride IS NOT NULL AND f.nameTemplate IS NOT NULL THEN i.nameOverride
 WHEN f.projectId='vGBvWfSZNELM' AND g.templateId='eln-2027-books-v1' AND g.templateVersion=2 THEN
 g.title||coalesce((SELECT ' by '||nullif(trim(coalesce(json_extract(names,'$."'||i.locale||'"'),json_extract(names,'$.en'))),'')
 FROM (SELECT CASE WHEN json_type(a.overrides,'$.name') IS NULL THEN json_extract(p.profile,'$.name') ELSE json_extract(a.overrides,'$.name') END names
 FROM personAppearance a JOIN person p ON p.id=a.personId
 WHERE a.projectId=f.projectId AND a.featureId=f.id AND a.role='author' AND a.edition='eln-2027'
 AND json_extract(a.overrides,'$.published')=1 AND json_extract(p.profile,'$.published')=1)),'')
 ELSE COALESCE(g.title,legacy.title) END title
FROM featureLegacyComputedName legacy
JOIN feature f ON f.id=legacy.featureId
JOIN featureI18n i ON i.featureId=legacy.featureId AND i.locale=legacy.locale
LEFT JOIN featureDisplayTemplateOutput g ON g.featureId=f.id AND g.locale=i.locale
 AND g.templateId=json_extract(f.nameTemplate,'$.rule.registry.id')
 AND g.templateVersion=json_extract(f.nameTemplate,'$.rule.registry.version')
 AND EXISTS(SELECT 1 FROM displayTemplate t WHERE t.id=g.templateId AND (t.organisationId IS NULL OR t.organisationId=f.organisationId));
DROP TRIGGER eln_author_profile;
CREATE TRIGGER eln_author_profile AFTER UPDATE OF profile ON person BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=featureI18n.featureId AND n.locale=featureI18n.locale)
 WHERE featureId IN(SELECT featureId FROM personAppearance WHERE projectId='vGBvWfSZNELM' AND personId=NEW.id AND role='author' AND edition='eln-2027');
END;

-- An appearance portrait belongs to its editing project, even for a guest.
-- Retain the exact (project, person, revision) publication grant boundary.
CREATE TABLE _grant0330 AS SELECT * FROM personImagePublication;
CREATE TABLE _image0330 AS SELECT * FROM personImage;
DROP TABLE personImagePublication;
DROP TABLE personImage;
CREATE TABLE personImage(
 projectId TEXT NOT NULL,personId TEXT NOT NULL,imageRevisionId TEXT NOT NULL REFERENCES imageRevision(id),
 source TEXT NOT NULL,PRIMARY KEY(projectId,personId,imageRevisionId),
 FOREIGN KEY(projectId) REFERENCES project(id), FOREIGN KEY(personId) REFERENCES person(id));
CREATE TABLE personImagePublication(
 projectId TEXT NOT NULL,personId TEXT NOT NULL,imageRevisionId TEXT NOT NULL,
 changeSetId TEXT NOT NULL REFERENCES revisionChangeSet(id),
 PRIMARY KEY(projectId,personId,imageRevisionId),
 FOREIGN KEY(projectId,personId,imageRevisionId) REFERENCES personImage(projectId,personId,imageRevisionId));

INSERT INTO personImage SELECT * FROM _image0330;
INSERT INTO personImagePublication SELECT * FROM _grant0330;
DROP TABLE _grant0330;
DROP TABLE _image0330;

-- Lineups store JSON references. Allow legacy unlinked rows but reject unknown IDs.
CREATE TRIGGER lineup_person_exists BEFORE INSERT ON peopleLineup
 WHEN EXISTS(SELECT 1 FROM json_each(NEW.members) j
 WHERE json_extract(j.value,'$.personId') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM person WHERE id=json_extract(j.value,'$.personId')))
 BEGIN SELECT raise(ABORT,'Unknown Person'); END;

-- Read the current permission at both authorization and commit time. An absent
-- setting is open; an explicit false follows the organisation revision.
CREATE VIEW personPolicy AS
 SELECT c.personId,c.organisationId,
 coalesce(json_extract(o.settings,'$.permitPeopleEdit'),1)=1 openEdit
 FROM personCustody c JOIN organisation o ON o.id=c.organisationId;
