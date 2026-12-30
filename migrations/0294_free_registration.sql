-- Physical limits belong to shared space. Operational limits belong to a particular setup.
CREATE TABLE locationCapacity(locationId TEXT PRIMARY KEY REFERENCES location(id), capacity INTEGER NOT NULL CHECK(capacity>=0));
CREATE TABLE featureCapacity(featureId TEXT PRIMARY KEY REFERENCES feature(id), capacity INTEGER NOT NULL CHECK(capacity>=0));
CREATE VIEW registrationEvent AS
 SELECT e.id,e.projectId,e.revisionId,e.type,e.status,e.start,e.end,e.capacity,
 coalesce(e.parentId,s.programmeId) programmeId,
 coalesce(json_extract(e.content,'$.accessMode'),'registration') mode
 FROM event e LEFT JOIN eventSchedule s ON s.id=e.scheduleId;
CREATE VIEW registrationState AS
 SELECT a.eventId,a.userId,a.revisionId,a.claimed,r.rowid position,r.content,
 coalesce(json_extract(r.content,'$.waitlisted'),0) waiting
 FROM eventAttendance a JOIN eventRevision r ON r.id=a.revisionId;
-- A programme pass grants access to all sessions or an explicit stable set, even after a move.
CREATE VIEW registrationCovers AS
 SELECT e.id eventId,a.userId FROM registrationEvent e JOIN registrationState a ON a.eventId=e.programmeId
 WHERE a.claimed AND (json_type(a.content,'$.sessions') IS NULL OR EXISTS(
 SELECT 1 FROM json_each(a.content,'$.sessions') WHERE value=e.id));
-- UNION deduplicates the same room reached directly and through several Features.
CREATE VIEW registrationSpace AS
 SELECT ef.eventId,'feature' kind,c.featureId space,c.capacity FROM eventFeature ef JOIN featureCapacity c ON c.featureId=ef.featureId
 UNION SELECT ef.eventId,'location',c.locationId,c.capacity FROM eventFeature ef JOIN featureLocation fl ON fl.featureId=ef.featureId JOIN locationCapacity c ON c.locationId=fl.locationId
 UNION SELECT ep.eventId,'location',c.locationId,c.capacity FROM eventPlacement ep JOIN locationCapacity c ON c.locationId=ep.locationId;
CREATE VIEW registrationUse AS
 SELECT s.*,t.startUtc,t.endUtc,(SELECT count(*) FROM eventAttendance WHERE eventId=e.id AND claimed) seats
 FROM registrationSpace s JOIN event e ON e.id=s.eventId JOIN eventInstant t ON t.id=e.id
 WHERE e.type!='programme' AND e.status NOT IN ('cancelled','archived');
-- Occupancy can increase only at a start boundary. Adjacent intervals never overlap.
CREATE VIEW registrationPeak AS
 SELECT b.kind,b.space,b.startUtc,b.capacity,sum(u.seats) used
 FROM (SELECT DISTINCT kind,space,startUtc,capacity FROM registrationUse) b
 JOIN registrationUse u ON u.kind=b.kind AND u.space=b.space AND u.startUtc<=b.startUtc AND b.startUtc<u.endUtc
 GROUP BY b.kind,b.space,b.startUtc,b.capacity;
CREATE VIEW registrationFull AS
 SELECT e.id FROM event e WHERE e.capacity IS NOT NULL AND e.capacity<=(SELECT count(*) FROM eventAttendance WHERE eventId=e.id AND claimed)
 UNION SELECT u.eventId FROM registrationUse u JOIN registrationPeak p ON p.kind=u.kind AND p.space=u.space
 AND p.startUtc>=u.startUtc AND p.startUtc<u.endUtc AND p.used>=p.capacity;
CREATE VIEW registrationOverbooked AS SELECT 1 FROM registrationPeak WHERE used>capacity LIMIT 1;

-- Admission applies equally to normal claims, older attendance commands and promotions.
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
 WHERE c.id=json_extract(NEW.content,'$.eventId') AND e.type NOT IN ('pickupWindow','dropoffWindow')));
END;
CREATE TRIGGER registration_seat_insert AFTER INSERT ON eventAttendance WHEN NEW.claimed BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
CREATE TRIGGER registration_seat_update AFTER UPDATE OF claimed ON eventAttendance WHEN NEW.claimed AND NOT OLD.claimed BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
-- Withdrawal cancels dependent seats and queue entries with separate immutable revisions.
CREATE TRIGGER registration_withdraw BEFORE INSERT ON eventRevision WHEN NEW.kind='attendance'
 AND NOT json_extract(NEW.content,'$.claimed') AND NOT coalesce(json_extract(NEW.content,'$.waitlisted'),0)
 AND EXISTS(SELECT 1 FROM event WHERE id=json_extract(NEW.content,'$.eventId') AND type='programme') BEGIN
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),e.projectId,'attendance',e.id||':'||a.userId,a.revisionId,NEW.changeSetId,
 json_set(a.content,'$.eventRevisionId',e.revisionId,'$.claimed',json('false'),'$.waitlisted',json('false'),'$.outcome','programmeWithdrawal')
 FROM registrationEvent e JOIN registrationState a ON a.eventId=e.id WHERE e.programmeId=json_extract(NEW.content,'$.eventId')
 AND e.mode='reservation' AND a.userId=json_extract(NEW.content,'$.userId') AND (a.claimed OR a.waiting);
END;
-- A cancellation releases seats without running the promotion command.
CREATE TRIGGER registration_cancel AFTER UPDATE OF status ON event WHEN NEW.status IN ('cancelled','archived') AND OLD.status!=NEW.status
 AND NEW.type NOT IN ('pickupWindow','dropoffWindow') BEGIN
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),e.projectId,'attendance',e.id||':'||a.userId,a.revisionId,r.changeSetId,
 json_set(a.content,'$.eventRevisionId',e.revisionId,'$.claimed',json('false'),'$.waitlisted',json('false'),
 '$.outcome',CASE WHEN NEW.type='programme' THEN 'programmeCancelled' ELSE 'sessionCancelled' END)
 FROM registrationEvent e JOIN registrationState a ON a.eventId=e.id JOIN eventRevision r ON r.id=NEW.revisionId
 WHERE (e.id=NEW.id OR e.programmeId=NEW.id) AND (a.claimed OR a.waiting);
END;
-- Explicit FIFO promotion, rechecking the current scope, publication, clock and all limits.
CREATE VIEW registrationPromotion AS SELECT id eventId,NULL changeSetId FROM event WHERE 0;
CREATE TRIGGER registration_promote INSTEAD OF INSERT ON registrationPromotion BEGIN
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),e.projectId,'attendance',e.id||':'||a.userId,a.revisionId,NEW.changeSetId,
 json_set(a.content,'$.eventRevisionId',e.revisionId,'$.claimed',json('true'),'$.waitlisted',json('false'),'$.outcome','promoted')
 FROM registrationState a JOIN registrationEvent e ON e.id=a.eventId JOIN eventClaimable c ON c.id=e.id
 WHERE a.waiting AND e.id=NEW.eventId AND NOT EXISTS(SELECT 1 FROM registrationFull WHERE id=e.id)
 AND (e.mode='registration' OR (e.mode='reservation' AND EXISTS(SELECT 1 FROM registrationCovers WHERE eventId=e.id AND userId=a.userId)))
 ORDER BY a.position LIMIT 1;
END;
CREATE TRIGGER locationCapacity_limit_INSERT AFTER INSERT ON locationCapacity WHEN EXISTS(SELECT 1 FROM locationCapacity) OR EXISTS(SELECT 1 FROM featureCapacity) BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
CREATE TRIGGER locationCapacity_limit_UPDATE AFTER UPDATE ON locationCapacity WHEN EXISTS(SELECT 1 FROM locationCapacity) OR EXISTS(SELECT 1 FROM featureCapacity) BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
CREATE TRIGGER featureCapacity_limit_INSERT AFTER INSERT ON featureCapacity WHEN EXISTS(SELECT 1 FROM locationCapacity) OR EXISTS(SELECT 1 FROM featureCapacity) BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
CREATE TRIGGER featureCapacity_limit_UPDATE AFTER UPDATE ON featureCapacity WHEN EXISTS(SELECT 1 FROM locationCapacity) OR EXISTS(SELECT 1 FROM featureCapacity) BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
CREATE TRIGGER featureLocation_limit_INSERT AFTER INSERT ON featureLocation WHEN EXISTS(SELECT 1 FROM locationCapacity) OR EXISTS(SELECT 1 FROM featureCapacity) BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
CREATE TRIGGER featureLocation_limit_UPDATE AFTER UPDATE ON featureLocation WHEN EXISTS(SELECT 1 FROM locationCapacity) OR EXISTS(SELECT 1 FROM featureCapacity) BEGIN
 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
END;
-- Validate the completed projection so a multi-link move cannot transiently double-count a room.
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

 SELECT RAISE(ABORT,'Space capacity exceeded') WHERE EXISTS(SELECT 1 FROM registrationOverbooked);
 SELECT RAISE(ABORT,'Registration policy conflict') WHERE EXISTS(
 SELECT 1 FROM registrationEvent e JOIN registrationState a ON a.eventId=e.id WHERE e.id=NEW.resourceId AND (a.claimed OR a.waiting)
 AND (e.mode IN ('walkIn','included') OR (e.mode='reservation' AND NOT EXISTS(
 SELECT 1 FROM registrationCovers WHERE eventId=e.id AND userId=a.userId))));
END;
