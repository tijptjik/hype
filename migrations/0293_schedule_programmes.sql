-- Programme owns the lineup. Layer presentation is optional.
ALTER TABLE eventSchedule ADD COLUMN programmeId TEXT REFERENCES event(id);
CREATE INDEX eventSchedule_programme ON eventSchedule(programmeId,id);
CREATE TRIGGER schedule_programme_validate BEFORE UPDATE OF programmeId ON eventSchedule WHEN NEW.programmeId IS NOT NULL
 AND NOT EXISTS(SELECT 1 FROM event WHERE id=NEW.programmeId AND projectId=NEW.projectId AND type='programme')
 BEGIN SELECT RAISE(ABORT,'Invalid schedule programme'); END;
CREATE TRIGGER schedule_programme_insert AFTER INSERT ON eventSchedule BEGIN
 UPDATE eventSchedule SET programmeId=json_extract(NEW.content,'$.programmeId') WHERE id=NEW.id;
END;
CREATE TRIGGER schedule_programme_update AFTER UPDATE OF content ON eventSchedule BEGIN
 UPDATE eventSchedule SET programmeId=json_extract(NEW.content,'$.programmeId') WHERE id=NEW.id;
END;
CREATE TRIGGER programme_type_guard BEFORE UPDATE OF type,projectId ON event WHEN
 (NEW.type!='programme' OR NEW.projectId!=OLD.projectId) AND EXISTS(SELECT 1 FROM eventSchedule WHERE programmeId=OLD.id)
 BEGIN SELECT RAISE(ABORT,'Invalid schedule programme'); END;
-- Keep schedule membership intact when presentation changes. Only published stops are readable.
CREATE VIEW programmeStop AS
 SELECT s.id scheduleId,s.programmeId,f.id featureId,f.projectId,f.layerId,
 coalesce((SELECT title FROM featureI18n WHERE featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id) name
 FROM eventSchedule s JOIN json_each(s.content,'$.featureIds') j JOIN feature f ON f.id=j.value AND f.projectId=s.projectId
 JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId JOIN eventPublic pub ON pub.id=s.programmeId
 WHERE f.isPublished AND NOT f.isArchived AND NOT f.isDraft AND l.isPublished AND NOT l.isArchived
 AND json_extract(s.content,'$.active') AND json_extract(s.content,'$.publish') AND json_extract(s.content,'$.purpose')='event';
