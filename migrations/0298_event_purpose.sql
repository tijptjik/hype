-- Keep 0285's checked storage discriminator and all incoming foreign keys in place.
-- Only the projection adapter uses programmeSlot for a non-null parent.
ALTER TABLE event RENAME COLUMN type TO legacyType;
ALTER TABLE event ADD COLUMN type TEXT GENERATED ALWAYS AS
 (CASE WHEN legacyType='programme' THEN 'programme' ELSE 'event' END) VIRTUAL;
ALTER TABLE event ADD COLUMN purpose TEXT GENERATED ALWAYS AS
 (CASE WHEN legacyType IN ('pickupWindow','dropoffWindow') THEN legacyType
 ELSE json_extract(content,'$.purpose') END) VIRTUAL
 CHECK(purpose IS NULL OR (type='event' AND purpose IN ('pickupWindow','dropoffWindow')
 AND (CASE purpose WHEN 'pickupWindow' THEN capacity IS 1 ELSE capacity IS NULL END)));

DROP VIEW IF EXISTS eventDelivery;
CREATE VIEW eventDelivery AS
 SELECT d.id AS destination,p.id AS pickup,da.hasAttended,
 json_extract(p.content,'$.expectedAmount') AS expected,
 json_extract(p.content,'$.collectedAmount') AS collected
 FROM event d JOIN eventAttendance da ON da.eventId=d.id AND da.claimed
 JOIN eventAttendance pa ON pa.userId=da.userId AND pa.claimed
 JOIN event p ON p.id=pa.eventId AND p.projectId=d.projectId AND substr(p.start,1,10)=substr(d.start,1,10)
 WHERE d.purpose='dropoffWindow' AND p.purpose='pickupWindow' AND p.status='published'
 AND d.status='published' AND pa.hasAttended IS NOT 0;

DROP VIEW IF EXISTS eventDuplicateDestination;
CREATE VIEW eventDuplicateDestination AS
 SELECT a.userId,e.projectId,substr(e.start,1,10) AS day FROM eventAttendance a JOIN event e ON e.id=a.eventId
 WHERE e.purpose='dropoffWindow' AND a.claimed AND e.status='published'
 GROUP BY a.userId,e.projectId,substr(e.start,1,10) HAVING count(*)>1;

DROP TRIGGER IF EXISTS eventDestination_edit;
CREATE TRIGGER eventDestination_edit AFTER UPDATE ON event WHEN NEW.purpose='dropoffWindow' BEGIN
 SELECT RAISE(ABORT,'Duplicate destination') WHERE EXISTS(SELECT 1 FROM eventDuplicateDestination WHERE projectId=NEW.projectId AND day=substr(NEW.start,1,10));
END;

DROP VIEW IF EXISTS registrationEvent;
CREATE VIEW registrationEvent AS
 SELECT e.id,e.projectId,e.revisionId,e.type,e.purpose,e.status,e.start,e.end,e.capacity,
 CASE WHEN e.purpose IS NULL THEN coalesce(e.parentId,s.programmeId) END programmeId,
 coalesce(json_extract(e.content,'$.accessMode'),'registration') mode
 FROM event e LEFT JOIN eventSchedule s ON s.id=e.scheduleId;

DROP TRIGGER IF EXISTS registration_validate;
CREATE TRIGGER registration_validate BEFORE INSERT ON eventRevision WHEN NEW.kind='attendance'
 AND (json_extract(NEW.content,'$.claimed') OR json_extract(NEW.content,'$.waitlisted')) BEGIN
 SELECT RAISE(ABORT,'Admission unavailable') WHERE NOT EXISTS(
 SELECT 1 FROM registrationEvent e WHERE e.id=json_extract(NEW.content,'$.eventId') AND e.projectId=NEW.projectId
 AND (e.mode='registration' OR (e.mode='reservation' AND EXISTS(
 SELECT 1 FROM registrationCovers c WHERE c.eventId=e.id AND c.userId=json_extract(NEW.content,'$.userId')))));
 SELECT RAISE(ABORT,'Invalid registration scope') WHERE json_type(NEW.content,'$.sessions') IS NOT NULL AND
 (json_array_length(NEW.content,'$.sessions')=0 OR EXISTS(SELECT 1 FROM json_each(NEW.content,'$.sessions') j
 WHERE NOT EXISTS(SELECT 1 FROM registrationEvent e WHERE e.id=j.value AND e.programmeId=json_extract(NEW.content,'$.eventId'))));
 SELECT RAISE(ABORT,'Waitlist unavailable') WHERE json_extract(NEW.content,'$.waitlisted') AND
 (json_extract(NEW.content,'$.claimed') OR NOT EXISTS(SELECT 1 FROM eventClaimable c JOIN registrationFull f ON c.id=f.id JOIN event e ON e.id=c.id
 WHERE c.id=json_extract(NEW.content,'$.eventId') AND e.purpose IS NULL));
END;

DROP TRIGGER IF EXISTS registration_cancel;
CREATE TRIGGER registration_cancel AFTER UPDATE OF status ON event WHEN NEW.status IN ('cancelled','archived') AND OLD.status!=NEW.status
 AND NEW.purpose IS NULL BEGIN
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),e.projectId,'attendance',e.id||':'||a.userId,a.revisionId,r.changeSetId,
 json_set(a.content,'$.eventRevisionId',e.revisionId,'$.claimed',json('false'),'$.waitlisted',json('false'),
 '$.outcome',CASE WHEN NEW.type='programme' THEN 'programmeCancelled' ELSE 'sessionCancelled' END)
 FROM registrationEvent e JOIN registrationState a ON a.eventId=e.id JOIN eventRevision r ON r.id=NEW.revisionId
 WHERE (e.id=NEW.id OR e.programmeId=NEW.id) AND (a.claimed OR a.waiting);
END;

DROP TRIGGER IF EXISTS index_revision_owner;
CREATE TRIGGER index_revision_owner BEFORE INSERT ON eventRevision
WHEN NEW.projectId='hypeIndex001' AND NEW.kind='event'
BEGIN
 SELECT RAISE(ABORT,'Listing owner required') WHERE NOT EXISTS(
 SELECT 1 FROM revisionChangeSet c WHERE c.id=NEW.changeSetId AND length(trim(c.actorId))>0
 AND (NEW.previousRevisionId IS NULL OR EXISTS(SELECT 1 FROM indexOwner WHERE id=NEW.resourceId AND owner=c.actorId))
 AND (json_extract(NEW.content,'$.parentId') IS NULL OR EXISTS(
 SELECT 1 FROM indexOwner o JOIN event p ON p.id=o.id WHERE o.id=json_extract(NEW.content,'$.parentId')
 AND o.owner=c.actorId AND p.type='programme' AND (p.status IN ('draft','published') OR json_extract(NEW.content,'$.status')='cancelled'))));
 SELECT RAISE(ABORT,'Invalid listing edit') WHERE EXISTS(SELECT 1 FROM event e WHERE e.id=NEW.resourceId AND
 (e.parentId IS NOT json_extract(NEW.content,'$.parentId') OR e.type IS NOT CASE json_extract(NEW.content,'$.type') WHEN 'programmeSlot' THEN 'event' ELSE json_extract(NEW.content,'$.type') END));
END;

DROP TRIGGER IF EXISTS eventRevision_project;
CREATE TRIGGER eventRevision_project AFTER INSERT ON eventRevision WHEN NEW.kind='event' BEGIN
 SELECT RAISE(ABORT,'Pickup claim changed') WHERE json_extract(NEW.content,'$.reportClaim') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM eventAttendance a JOIN revisionChangeSet c ON c.id=NEW.changeSetId AND c.actorId=a.userId
 JOIN eventPublic v ON v.id=a.eventId
 WHERE a.eventId=NEW.resourceId AND a.claimed AND a.hasAttended IS NULL AND a.revisionId=json_extract(NEW.content,'$.reportClaim'));
 INSERT INTO event(id,projectId,parentId,revisionId,scheduleId,serviceDay,slotKey,legacyType,status,start,end,capacity,content)
 SELECT NEW.resourceId,NEW.projectId,json_extract(NEW.content,'$.parentId'),NEW.id,
 json_extract(NEW.content,'$.source.scheduleId'),json_extract(NEW.content,'$.source.day'),json_extract(NEW.content,'$.source.key'),
 CASE WHEN json_extract(NEW.content,'$.type')='event' AND json_extract(NEW.content,'$.parentId') IS NOT NULL
 THEN 'programmeSlot' ELSE json_extract(NEW.content,'$.type') END,json_extract(NEW.content,'$.status'),
 coalesce(json_extract(NEW.content,'$.clock.start'),json_extract(NEW.content,'$.start')),coalesce(json_extract(NEW.content,'$.clock.end'),json_extract(NEW.content,'$.end')),json_extract(NEW.content,'$.capacity'),NEW.content WHERE true
 ON CONFLICT(id) DO UPDATE SET revisionId=excluded.revisionId,parentId=excluded.parentId,
 legacyType=excluded.legacyType,status=excluded.status,start=excluded.start,end=excluded.end,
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

 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
 SELECT RAISE(ABORT,'Registration policy conflict') WHERE EXISTS(
 SELECT 1 FROM registrationEvent e JOIN registrationState a ON a.eventId=e.id WHERE e.id=NEW.resourceId AND (a.claimed OR a.waiting)
 AND (e.mode IN ('walkIn','included') OR (e.mode='reservation' AND NOT EXISTS(
 SELECT 1 FROM registrationCovers WHERE eventId=e.id AND userId=a.userId))));
END;


-- A claim cannot be converted to a different attendance or delivery workflow.
CREATE TRIGGER event_identity_guard BEFORE UPDATE ON event
 WHEN OLD.type IS NOT NEW.type OR OLD.purpose IS NOT NEW.purpose
 BEGIN SELECT RAISE(ABORT,'Event type or purpose cannot change'); END;
