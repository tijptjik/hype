-- Existing local timestamps are Hong Kong wall times. Preserve all source identities and history.
ALTER TABLE project ADD COLUMN timeZone TEXT NOT NULL DEFAULT 'Asia/Hong_Kong';
CREATE VIEW eventInstant AS
 SELECT id,coalesce(json_extract(content,'$.clock.startUtc'),unixepoch(start||'+08:00')) startUtc,
 coalesce(json_extract(content,'$.clock.endUtc'),unixepoch(end||'+08:00')) endUtc FROM event;
DROP VIEW eventClaimable;
CREATE VIEW eventClaimable AS SELECT t.id FROM eventInstant t JOIN eventPublic p ON p.id=t.id WHERE t.endUtc>unixepoch('now');
-- Project the authored override into project wall time for calendar, parent and booking checks.
DROP TRIGGER eventRevision_project;
CREATE TRIGGER eventRevision_project AFTER INSERT ON eventRevision WHEN NEW.kind='event' BEGIN
 SELECT RAISE(ABORT,'Pickup claim changed') WHERE json_extract(NEW.content,'$.reportClaim') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM eventAttendance a JOIN revisionChangeSet c ON c.id=NEW.changeSetId AND c.actorId=a.userId
 JOIN eventPublic v ON v.id=a.eventId
 WHERE a.eventId=NEW.resourceId AND a.claimed AND a.hasAttended IS NULL AND a.revisionId=json_extract(NEW.content,'$.reportClaim'));
 INSERT INTO event(id,projectId,parentId,revisionId,scheduleId,serviceDay,slotKey,type,status,start,end,capacity,content)
 SELECT NEW.resourceId,NEW.projectId,json_extract(NEW.content,'$.parentId'),NEW.id,
 json_extract(NEW.content,'$.source.scheduleId'),json_extract(NEW.content,'$.source.day'),json_extract(NEW.content,'$.source.key'),
 json_extract(NEW.content,'$.type'),json_extract(NEW.content,'$.status'),
 coalesce(json_extract(NEW.content,'$.clock.start'),json_extract(NEW.content,'$.start')),coalesce(json_extract(NEW.content,'$.clock.end'),json_extract(NEW.content,'$.end')),json_extract(NEW.content,'$.capacity'),NEW.content WHERE true
 ON CONFLICT(id) DO UPDATE SET revisionId=excluded.revisionId,parentId=excluded.parentId,
 type=excluded.type,status=excluded.status,start=excluded.start,end=excluded.end,
 capacity=excluded.capacity,content=excluded.content
 WHERE event.projectId=NEW.projectId AND event.revisionId=NEW.previousRevisionId;
 SELECT RAISE(ABORT,'Stale event') WHERE NOT EXISTS(SELECT 1 FROM event WHERE id=NEW.resourceId AND revisionId=NEW.id);
 SELECT RAISE(ABORT,'Schedule changed') WHERE NEW.previousRevisionId IS NULL AND json_extract(NEW.content,'$.source.scheduleId') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM eventSchedule s WHERE s.id=json_extract(NEW.content,'$.source.scheduleId') AND s.projectId=NEW.projectId
 AND s.revisionId=json_extract(NEW.content,'$.source.revisionId'));
 DELETE FROM eventFeature WHERE eventId=NEW.resourceId;
 INSERT INTO eventFeature SELECT NEW.resourceId,value FROM json_each(NEW.content,'$.featureIds');
 DELETE FROM eventProperty WHERE eventId=NEW.resourceId;
 INSERT INTO eventProperty SELECT NEW.resourceId,key,json_extract(value,'$.dataType'),value -> 'value'
 FROM json_each(NEW.content,'$.properties');
END;

CREATE TRIGGER event_source_identity BEFORE UPDATE ON event WHEN
 OLD.scheduleId IS NOT json_extract(NEW.content,'$.source.scheduleId') OR
 OLD.serviceDay IS NOT json_extract(NEW.content,'$.source.day') OR
 OLD.slotKey IS NOT json_extract(NEW.content,'$.source.key')
 BEGIN SELECT RAISE(ABORT,'Occurrence identity changed'); END;
