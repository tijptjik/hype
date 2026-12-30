-- Role keys are permanent. Layer membership controls feature use.
CREATE TABLE peopleField(
 projectId TEXT NOT NULL REFERENCES project(id), role TEXT NOT NULL,
 label TEXT NOT NULL, multiple INTEGER NOT NULL CHECK(multiple IN(0,1)),
 actorId TEXT NOT NULL, PRIMARY KEY(projectId,role)
);
CREATE TABLE layerPeopleField(
 projectId TEXT NOT NULL, layerId TEXT NOT NULL REFERENCES layer(id), role TEXT NOT NULL,
 actorId TEXT NOT NULL, PRIMARY KEY(projectId,layerId,role),
 FOREIGN KEY(projectId,role) REFERENCES peopleField(projectId,role)
);
INSERT INTO peopleField SELECT DISTINCT projectId,role,upper(substr(role,1,1))||substr(role,2),1,'migration' FROM personAppearance;
INSERT OR IGNORE INTO peopleField SELECT id,'author','Author',1,'migration' FROM project WHERE id='vGBvWfSZNELM';
INSERT OR IGNORE INTO peopleField SELECT id,'performer','Performer',1,'migration' FROM project WHERE id='vGBvWfSZNELM';
INSERT INTO layerPeopleField SELECT DISTINCT a.projectId,f.layerId,a.role,'migration' FROM personAppearance a JOIN feature f ON f.id=a.featureId;
INSERT OR IGNORE INTO layerPeopleField SELECT l.projectId,l.id,p.role,'migration' FROM layer l JOIN peopleField p ON p.projectId=l.projectId WHERE l.projectId='vGBvWfSZNELM' AND p.role IN ('author','performer');

-- Empty eventId denotes the feature default within an edition. NULL members
-- restores inheritance, [] explicitly suppresses the inherited lineup.
CREATE TABLE peopleLineup(
 projectId TEXT NOT NULL, edition TEXT NOT NULL, featureId TEXT NOT NULL,
 eventId TEXT NOT NULL, role TEXT NOT NULL, version INTEGER NOT NULL,
 members TEXT CHECK(members IS NULL OR json_type(members)='array'),
 actorId TEXT NOT NULL, createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(projectId,edition,featureId,eventId,role,version),
 FOREIGN KEY(projectId,role) REFERENCES peopleField(projectId,role)
);
CREATE TRIGGER lineup_no_update BEFORE UPDATE ON peopleLineup BEGIN SELECT raise(ABORT,'Immutable lineup'); END;
CREATE TRIGGER lineup_no_delete BEFORE DELETE ON peopleLineup BEGIN SELECT raise(ABORT,'Immutable lineup'); END;
CREATE VIEW currentLineup AS
 SELECT projectId,edition,featureId,eventId,role,version,members FROM peopleLineup a
 WHERE NOT EXISTS(SELECT 1 FROM peopleLineup b WHERE (b.projectId,b.edition,b.featureId,b.eventId,b.role)=(a.projectId,a.edition,a.featureId,a.eventId,a.role) AND b.version>a.version)
 UNION ALL
 SELECT projectId,edition,featureId,'',role,version,json_array(json_object('personId',personId,'overrides',json(overrides))) FROM personAppearance a
 WHERE NOT EXISTS(SELECT 1 FROM peopleLineup b WHERE (b.projectId,b.edition,b.featureId,b.eventId,b.role)=(a.projectId,a.edition,a.featureId,'',a.role));
CREATE VIEW currentAppearance AS
 SELECT a.projectId,a.edition,a.featureId,a.eventId,a.role,a.version,j.key position,
 json_extract(j.value,'$.personId') personId,coalesce(json_extract(j.value,'$.overrides'),'{"published":false,"socials":{}}') overrides
 FROM currentLineup a LEFT JOIN json_each(a.members) j WHERE a.members IS NOT NULL;

-- Only persisted readings have an event override. A schedule contributes its default.
CREATE VIEW peopleTarget AS
 SELECT f.projectId,f.layerId,f.id featureId,'layer-'||f.layerId edition,'' eventId
 FROM feature f WHERE NOT f.isArchived
 UNION
 SELECT f.projectId,f.layerId,f.id,coalesce(e.parentId,e.id),''
 FROM eventFeature ef JOIN event e ON e.id=ef.eventId JOIN feature f ON f.id=ef.featureId AND f.projectId=e.projectId
 WHERE NOT f.isArchived AND e.status!='cancelled'
 UNION
 SELECT f.projectId,f.layerId,f.id,e.id,''
 FROM eventSchedule s JOIN event e ON e.id=s.programmeId JOIN json_each(s.content,'$.featureIds') j
 JOIN feature f ON f.id=j.value AND f.projectId=e.projectId WHERE NOT f.isArchived AND e.status!='cancelled'
 UNION
 SELECT e.projectId,'','',coalesce(e.parentId,e.id),e.id FROM event e WHERE e.status!='cancelled'
 UNION
 SELECT f.projectId,f.layerId,f.id,coalesce(e.parentId,e.id),e.id
 FROM eventFeature ef JOIN event e ON e.id=ef.eventId JOIN feature f ON f.id=ef.featureId AND f.projectId=e.projectId
 WHERE NOT f.isArchived AND e.status!='cancelled';
