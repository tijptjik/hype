-- Refs #195 #196 #197. Append a snapshot and advance its projections in one D1 batch.
CREATE TABLE eventRevision (
 id TEXT PRIMARY KEY NOT NULL,
 projectId TEXT NOT NULL REFERENCES project(id) ON DELETE RESTRICT,
 kind TEXT NOT NULL CHECK(kind IN ('event','policy','schedule','attendance')),
 resourceId TEXT NOT NULL,
 previousRevisionId TEXT REFERENCES eventRevision(id),
 changeSetId TEXT NOT NULL REFERENCES revisionChangeSet(id),
 schemaVersion INTEGER NOT NULL DEFAULT 1 CHECK(schemaVersion=1),
 content TEXT NOT NULL CHECK(json_valid(content))
);
CREATE UNIQUE INDEX eventRevision_successor ON eventRevision(projectId,kind,resourceId,ifnull(previousRevisionId,''));
CREATE INDEX eventRevision_changes ON eventRevision(changeSetId);
CREATE TRIGGER eventRevision_chain BEFORE INSERT ON eventRevision WHEN NEW.previousRevisionId IS NOT NULL BEGIN
 SELECT RAISE(ABORT,'Invalid revision parent') WHERE NOT EXISTS(
 SELECT 1 FROM eventRevision WHERE id=NEW.previousRevisionId AND projectId=NEW.projectId AND kind=NEW.kind AND resourceId=NEW.resourceId);
END;
CREATE TRIGGER eventRevision_no_edit BEFORE UPDATE ON eventRevision BEGIN SELECT RAISE(ABORT,'Immutable event history'); END;
CREATE TRIGGER eventRevision_no_delete BEFORE DELETE ON eventRevision BEGIN SELECT RAISE(ABORT,'Immutable event history'); END;

CREATE TABLE eventPolicy (
 projectId TEXT NOT NULL REFERENCES project(id),
 scope TEXT NOT NULL CHECK(scope IN ('project','layer','feature')),
 ownerId TEXT NOT NULL,
 exclusive INTEGER CHECK(exclusive IN (0,1)),
 revisionId TEXT NOT NULL REFERENCES eventRevision(id),
 PRIMARY KEY(projectId,scope,ownerId)
);
CREATE TABLE eventSchedule (
 id TEXT PRIMARY KEY NOT NULL,
 projectId TEXT NOT NULL REFERENCES project(id),
 locationId TEXT REFERENCES location(id),
 revisionId TEXT NOT NULL REFERENCES eventRevision(id),
 content TEXT NOT NULL CHECK(json_valid(content))
);
CREATE INDEX eventSchedule_project ON eventSchedule(projectId);
CREATE TABLE event (
 id TEXT PRIMARY KEY NOT NULL,
 projectId TEXT NOT NULL REFERENCES project(id),
 parentId TEXT REFERENCES event(id),
 revisionId TEXT NOT NULL REFERENCES eventRevision(id),
 scheduleId TEXT REFERENCES eventSchedule(id),
 serviceDay TEXT,
 slotKey TEXT,
 type TEXT NOT NULL CHECK(type IN ('event','programme','programmeSlot','pickupWindow','dropoffWindow')),
 status TEXT NOT NULL CHECK(status IN ('draft','published','cancelled','archived')),
 start TEXT NOT NULL,
 end TEXT NOT NULL CHECK(end>start),
 capacity INTEGER CHECK(capacity>0),
 content TEXT NOT NULL CHECK(json_valid(content)),
 CHECK((parentId IS NOT NULL)=(type='programmeSlot')),
 CHECK((scheduleId IS NULL AND serviceDay IS NULL AND slotKey IS NULL) OR
       (scheduleId IS NOT NULL AND serviceDay IS NOT NULL AND slotKey IS NOT NULL)),
 CHECK(type!='pickupWindow' OR capacity IS 1),
 CHECK(type!='dropoffWindow' OR capacity IS NULL),
 UNIQUE(scheduleId,serviceDay,slotKey)
);
CREATE INDEX event_window ON event(projectId,status,start,end);
CREATE INDEX event_children ON event(parentId);
CREATE TABLE eventFeature (
 eventId TEXT NOT NULL REFERENCES event(id),
 featureId TEXT NOT NULL REFERENCES feature(id),
 PRIMARY KEY(eventId,featureId)
);
CREATE INDEX eventFeature_venue ON eventFeature(featureId,eventId);
CREATE TABLE eventProperty (
 eventId TEXT NOT NULL REFERENCES event(id),
 propertyId TEXT NOT NULL REFERENCES property(id),
 dataType TEXT NOT NULL,
 value TEXT NOT NULL CHECK(json_valid(value)),
 PRIMARY KEY(eventId,propertyId)
);
CREATE TABLE eventAttendance (
 eventId TEXT NOT NULL REFERENCES event(id),
 userId TEXT NOT NULL REFERENCES user(id),
 revisionId TEXT NOT NULL REFERENCES eventRevision(id),
 claimed INTEGER NOT NULL CHECK(claimed IN (0,1)),
 hasAttended INTEGER CHECK(hasAttended IN (0,1)),
 rank INTEGER NOT NULL CHECK(rank>=0),
 PRIMARY KEY(eventId,userId)
);
CREATE INDEX eventAttendance_user ON eventAttendance(userId,claimed,rank);
-- A programme groups its venues. Its timed children reserve them.
CREATE VIEW eventBooking AS
 SELECT e.id,e.start,e.end,e.projectId,ef.featureId,
 coalesce(json_extract(e.content,'$.exclusive'),fp.exclusive,lp.exclusive,pp.exclusive,0) AS exclusive
 FROM eventFeature ef JOIN event e ON e.id=ef.eventId JOIN feature f ON f.id=ef.featureId
 LEFT JOIN eventPolicy fp ON fp.projectId=e.projectId AND fp.scope='feature' AND fp.ownerId=f.id
 LEFT JOIN eventPolicy lp ON lp.projectId=e.projectId AND lp.scope='layer' AND lp.ownerId=f.layerId
 LEFT JOIN eventPolicy pp ON pp.projectId=e.projectId AND pp.scope='project' AND pp.ownerId=e.projectId
 WHERE e.status='published' AND e.type!='programme'
 AND (e.parentId IS NULL OR EXISTS(SELECT 1 FROM event parent WHERE parent.id=e.parentId AND parent.status='published'));
CREATE VIEW eventOverlap AS
 SELECT a.projectId,a.id,a.featureId FROM eventBooking a JOIN eventBooking b
 ON a.featureId=b.featureId AND a.id<>b.id AND a.start<b.end AND b.start<a.end
 WHERE a.exclusive OR b.exclusive;
CREATE TRIGGER eventFeature_validate AFTER INSERT ON eventFeature BEGIN
 SELECT RAISE(ABORT,'Venue outside project') WHERE NOT EXISTS(
 SELECT 1 FROM event e JOIN feature f ON f.projectId=e.projectId WHERE e.id=NEW.eventId AND f.id=NEW.featureId);
 SELECT RAISE(ABORT,'Exclusive venue conflict') WHERE EXISTS(
 SELECT 1 FROM eventOverlap WHERE id=NEW.eventId AND featureId=NEW.featureId);
END;
CREATE TRIGGER eventPolicy_new AFTER INSERT ON eventPolicy BEGIN
 SELECT RAISE(ABORT,'Policy conflicts with existing bookings') WHERE EXISTS(SELECT 1 FROM eventOverlap WHERE projectId=NEW.projectId);
END;
CREATE TRIGGER eventPolicy_edit AFTER UPDATE ON eventPolicy BEGIN
 SELECT RAISE(ABORT,'Policy conflicts with existing bookings') WHERE EXISTS(SELECT 1 FROM eventOverlap WHERE projectId=NEW.projectId);
END;
CREATE TRIGGER eventProperty_validate BEFORE INSERT ON eventProperty BEGIN
 SELECT RAISE(ABORT,'Property outside project or invalid value') WHERE NOT EXISTS(
 SELECT 1 FROM property p JOIN event e ON e.projectId=p.projectId
 WHERE p.id=NEW.propertyId AND e.id=NEW.eventId AND p.dataType=NEW.dataType
 AND (p.dataType!='number' OR ((p.min IS NULL OR json_extract(NEW.value,'$')>=p.min)
 AND (p.max IS NULL OR json_extract(NEW.value,'$')<=p.max))));
END;
-- New and edited events pass through the same validation before projecting venue links.
CREATE TRIGGER event_validate_insert AFTER INSERT ON event BEGIN
 SELECT RAISE(ABORT,'Invalid programme slot') WHERE NEW.parentId IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM event p WHERE p.id=NEW.parentId AND p.projectId=NEW.projectId AND p.type='programme'
 AND p.start<=NEW.start AND p.end>=NEW.end);
END;
CREATE TRIGGER event_validate_update AFTER UPDATE ON event BEGIN
 SELECT RAISE(ABORT,'Exclusive venue conflict') WHERE NEW.type='programme' AND NEW.status='published'
 AND EXISTS(SELECT 1 FROM eventOverlap o JOIN event child ON o.id=child.id WHERE child.parentId=NEW.id);
 SELECT RAISE(ABORT,'Invalid programme slot') WHERE NEW.parentId IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM event p WHERE p.id=NEW.parentId AND p.projectId=NEW.projectId AND p.type='programme'
 AND p.start<=NEW.start AND p.end>=NEW.end);
 SELECT RAISE(ABORT,'Programme would orphan slots') WHERE EXISTS(
 SELECT 1 FROM event c WHERE c.parentId=NEW.id AND (NEW.type!='programme' OR c.start<NEW.start OR c.end>NEW.end));
 SELECT RAISE(ABORT,'Capacity below claims') WHERE NEW.capacity<(SELECT count(*) FROM eventAttendance WHERE eventId=NEW.id AND claimed);
END;
CREATE VIEW eventPublic AS
 SELECT e.id FROM event e JOIN project p ON p.id=e.projectId
 WHERE e.status='published' AND p.isPublished AND NOT p.isArchived
 AND (e.parentId IS NULL OR EXISTS(SELECT 1 FROM event parent WHERE parent.id=e.parentId AND parent.status='published'))
 AND NOT EXISTS(SELECT 1 FROM eventFeature ef JOIN feature f ON f.id=ef.featureId JOIN layer l ON l.id=f.layerId
 WHERE (ef.eventId=e.id OR ef.eventId=e.parentId) AND (f.projectId<>e.projectId OR l.projectId<>e.projectId OR NOT f.isPublished OR f.isArchived OR f.isDraft OR NOT l.isPublished OR l.isArchived));
CREATE VIEW eventClaimable AS
 SELECT e.id FROM event e JOIN eventPublic v ON v.id=e.id
 WHERE e.end>strftime('%Y-%m-%dT%H:%M','now','+8 hours');
CREATE TRIGGER eventAttendance_add AFTER INSERT ON eventAttendance WHEN NEW.claimed BEGIN
 SELECT RAISE(ABORT,'Event unavailable') WHERE NOT EXISTS(SELECT 1 FROM eventClaimable WHERE id=NEW.eventId);
 SELECT RAISE(ABORT,'Event full') WHERE (SELECT capacity FROM event WHERE id=NEW.eventId)<
 (SELECT count(*) FROM eventAttendance WHERE eventId=NEW.eventId AND claimed);
END;
CREATE TRIGGER eventAttendance_reclaim AFTER UPDATE ON eventAttendance WHEN NEW.claimed AND NOT OLD.claimed BEGIN
 SELECT RAISE(ABORT,'Event unavailable') WHERE NOT EXISTS(SELECT 1 FROM eventClaimable WHERE id=NEW.eventId);
 SELECT RAISE(ABORT,'Event full') WHERE (SELECT capacity FROM event WHERE id=NEW.eventId)<
 (SELECT count(*) FROM eventAttendance WHERE eventId=NEW.eventId AND claimed);
END;
-- The projection is advanced by the same statement as the immutable snapshot.
CREATE TRIGGER eventRevision_project AFTER INSERT ON eventRevision WHEN NEW.kind='event' BEGIN
 SELECT RAISE(ABORT,'Pickup claim changed') WHERE json_extract(NEW.content,'$.reportClaim') IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM eventAttendance a JOIN revisionChangeSet c ON c.id=NEW.changeSetId AND c.actorId=a.userId
 JOIN eventPublic v ON v.id=a.eventId
 WHERE a.eventId=NEW.resourceId AND a.claimed AND a.hasAttended IS NULL AND a.revisionId=json_extract(NEW.content,'$.reportClaim'));
 INSERT INTO event(id,projectId,parentId,revisionId,scheduleId,serviceDay,slotKey,type,status,start,end,capacity,content)
 SELECT NEW.resourceId,NEW.projectId,json_extract(NEW.content,'$.parentId'),NEW.id,
 json_extract(NEW.content,'$.source.scheduleId'),json_extract(NEW.content,'$.source.day'),json_extract(NEW.content,'$.source.key'),
 json_extract(NEW.content,'$.type'),json_extract(NEW.content,'$.status'),
 json_extract(NEW.content,'$.start'),json_extract(NEW.content,'$.end'),json_extract(NEW.content,'$.capacity'),NEW.content WHERE true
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
CREATE TRIGGER eventRevision_schedule AFTER INSERT ON eventRevision WHEN NEW.kind='schedule' BEGIN
 SELECT RAISE(ABORT,'Schedule outside project') WHERE EXISTS(
 SELECT 1 FROM json_each(NEW.content,'$.featureIds') j WHERE NOT EXISTS(
 SELECT 1 FROM feature f WHERE f.id=j.value AND f.projectId=NEW.projectId));
 INSERT INTO eventSchedule(id,projectId,locationId,revisionId,content)
 VALUES(NEW.resourceId,NEW.projectId,json_extract(NEW.content,'$.locationId'),NEW.id,NEW.content)
 ON CONFLICT(id) DO UPDATE SET revisionId=NEW.id,content=NEW.content,locationId=excluded.locationId
 WHERE eventSchedule.projectId=NEW.projectId AND eventSchedule.revisionId=NEW.previousRevisionId
 AND json_extract(eventSchedule.content,'$.purpose')=json_extract(NEW.content,'$.purpose');
 SELECT RAISE(ABORT,'Invalid schedule update') WHERE NOT EXISTS(SELECT 1 FROM eventSchedule WHERE id=NEW.resourceId AND revisionId=NEW.id);
END;
CREATE TRIGGER eventRevision_policy AFTER INSERT ON eventRevision WHEN NEW.kind='policy' BEGIN
 SELECT RAISE(ABORT,'Invalid policy scope') WHERE NOT CASE json_extract(NEW.content,'$.scope')
 WHEN 'project' THEN NEW.projectId=json_extract(NEW.content,'$.ownerId')
 WHEN 'layer' THEN EXISTS(SELECT 1 FROM layer WHERE projectId=NEW.projectId AND id=json_extract(NEW.content,'$.ownerId'))
 WHEN 'feature' THEN EXISTS(SELECT 1 FROM feature WHERE projectId=NEW.projectId AND id=json_extract(NEW.content,'$.ownerId')) ELSE 0 END;
 INSERT INTO eventPolicy VALUES(NEW.projectId,json_extract(NEW.content,'$.scope'),json_extract(NEW.content,'$.ownerId'),json_extract(NEW.content,'$.exclusive'),NEW.id)
 ON CONFLICT(projectId,scope,ownerId) DO UPDATE SET revisionId=NEW.id,exclusive=excluded.exclusive;
END;
-- One destination per volunteer and project service day. Joining confirmed deliveries
-- through the pickup identity counts the quantity only once.
CREATE VIEW eventDelivery AS
 SELECT d.id AS destination,p.id AS pickup,da.hasAttended,
 json_extract(p.content,'$.expectedAmount') AS expected,
 json_extract(p.content,'$.collectedAmount') AS collected
 FROM event d JOIN eventAttendance da ON da.eventId=d.id AND da.claimed
 JOIN eventAttendance pa ON pa.userId=da.userId AND pa.claimed
 JOIN event p ON p.id=pa.eventId AND p.projectId=d.projectId AND substr(p.start,1,10)=substr(d.start,1,10)
 WHERE d.type='dropoffWindow' AND p.type='pickupWindow' AND p.status='published'
 AND d.status='published' AND pa.hasAttended IS NOT 0;
CREATE VIEW eventDuplicateDestination AS
 SELECT a.userId,e.projectId,substr(e.start,1,10) AS day FROM eventAttendance a JOIN event e ON e.id=a.eventId
 WHERE e.type='dropoffWindow' AND a.claimed AND e.status='published'
 GROUP BY a.userId,e.projectId,substr(e.start,1,10) HAVING count(*)>1;
CREATE TRIGGER eventDestination_edit AFTER UPDATE ON event WHEN NEW.type='dropoffWindow' BEGIN
 SELECT RAISE(ABORT,'Duplicate destination') WHERE EXISTS(SELECT 1 FROM eventDuplicateDestination WHERE projectId=NEW.projectId AND day=substr(NEW.start,1,10));
END;
CREATE TRIGGER eventRevision_attendance AFTER INSERT ON eventRevision WHEN NEW.kind='attendance' BEGIN
 SELECT RAISE(ABORT,'Stale event attendance') WHERE NOT EXISTS(
 SELECT 1 FROM event WHERE id=json_extract(NEW.content,'$.eventId') AND projectId=NEW.projectId AND revisionId=json_extract(NEW.content,'$.eventRevisionId'));
 INSERT INTO eventAttendance VALUES(json_extract(NEW.content,'$.eventId'),json_extract(NEW.content,'$.userId'),NEW.id,
 json_extract(NEW.content,'$.claimed'),json_extract(NEW.content,'$.hasAttended'),json_extract(NEW.content,'$.rank'))
 ON CONFLICT(eventId,userId) DO UPDATE SET revisionId=NEW.id,claimed=excluded.claimed,hasAttended=excluded.hasAttended,rank=excluded.rank;
 SELECT RAISE(ABORT,'Duplicate destination') WHERE EXISTS(SELECT 1 FROM eventDuplicateDestination WHERE userId=json_extract(NEW.content,'$.userId') AND projectId=NEW.projectId);
END;
