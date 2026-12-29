-- Layer membership and presentation are independent.
ALTER TABLE layer ADD COLUMN memberType TEXT NOT NULL DEFAULT 'feature' CHECK(memberType IN ('feature','event'));
ALTER TABLE layer ADD COLUMN displayMode TEXT NOT NULL DEFAULT 'standard' CHECK(displayMode IN ('standard','time'));
CREATE TABLE eventLocation(eventId TEXT NOT NULL REFERENCES event(id),locationId TEXT NOT NULL REFERENCES location(id),PRIMARY KEY(eventId,locationId));
CREATE INDEX eventLocation_reverse ON eventLocation(locationId,eventId);
CREATE TABLE eventLayer(eventId TEXT NOT NULL REFERENCES event(id),layerId TEXT NOT NULL REFERENCES layer(id),PRIMARY KEY(eventId,layerId));
CREATE INDEX eventLayer_reverse ON eventLayer(layerId,eventId);
CREATE TRIGGER layer_members BEFORE UPDATE OF memberType,projectId ON layer BEGIN
 SELECT RAISE(ABORT,'Layer membership mismatch') WHERE
 (NEW.memberType='event' AND EXISTS(SELECT 1 FROM feature WHERE layerId=OLD.id))
 OR ((NEW.memberType!='event' OR NEW.projectId!=OLD.projectId) AND EXISTS(SELECT 1 FROM eventLayer WHERE layerId=OLD.id));
END;
CREATE TRIGGER feature_member_insert BEFORE INSERT ON feature WHEN EXISTS(SELECT 1 FROM layer WHERE id=NEW.layerId AND memberType='event') BEGIN SELECT RAISE(ABORT,'Event layer'); END;
CREATE TRIGGER feature_member_update BEFORE UPDATE OF layerId ON feature WHEN EXISTS(SELECT 1 FROM layer WHERE id=NEW.layerId AND memberType='event') BEGIN SELECT RAISE(ABORT,'Event layer'); END;

-- Only current shared source points can be used for public placement.
CREATE VIEW eventVenue AS
 SELECT l.id,coalesce((SELECT coalesce(nullif(name,''),displayAddress) FROM locationRevisionI18n WHERE revisionId=r.id ORDER BY locale='en' DESC,locale LIMIT 1),l.id) name,
 json_extract(r.facts,'$.common.location.geometry.coordinates[0]') lng,
 json_extract(r.facts,'$.common.location.geometry.coordinates[1]') lat
 FROM location l JOIN locationRevision r ON r.locationId=l.id AND r.version=(SELECT max(version) FROM locationRevision WHERE locationId=l.id)
 WHERE l.state='linked' AND l.sourceAvailability='current' AND l.ownerOrganisationId IS NULL AND l.redirectTargetId IS NULL
 AND NOT EXISTS(SELECT 1 FROM locationDeletion d WHERE d.locationId=l.id)
 AND r.origin='saanseoi' AND r.ssId=l.ssId AND json_extract(r.facts,'$.common.location.geometry.type')='Point'
 AND typeof(lng) IN ('real','integer') AND typeof(lat) IN ('real','integer') AND lng BETWEEN -180 AND 180 AND lat BETWEEN -90 AND 90;
CREATE TRIGGER event_location_valid BEFORE INSERT ON eventLocation WHEN NOT EXISTS(SELECT 1 FROM eventVenue WHERE id=NEW.locationId) BEGIN SELECT RAISE(ABORT,'Ineligible venue'); END;
CREATE TRIGGER event_layer_valid BEFORE INSERT ON eventLayer WHEN NOT EXISTS(SELECT 1 FROM layer l JOIN event e ON e.projectId=l.projectId WHERE e.id=NEW.eventId AND l.id=NEW.layerId AND l.memberType='event') BEGIN SELECT RAISE(ABORT,'Invalid event layer'); END;
CREATE TRIGGER event_links_insert AFTER INSERT ON event BEGIN
 DELETE FROM eventLocation WHERE eventId=NEW.id;
 DELETE FROM eventLayer WHERE eventId=NEW.id;
 INSERT INTO eventLocation SELECT NEW.id,value FROM json_each(NEW.content,'$.locationIds');
 INSERT INTO eventLayer SELECT NEW.id,value FROM json_each(NEW.content,'$.layerIds');
END;
CREATE TRIGGER event_links_update AFTER UPDATE OF content ON event BEGIN
 DELETE FROM eventLocation WHERE eventId=NEW.id;
 DELETE FROM eventLayer WHERE eventId=NEW.id;
 INSERT INTO eventLocation SELECT NEW.id,value FROM json_each(NEW.content,'$.locationIds');
 INSERT INTO eventLayer SELECT NEW.id,value FROM json_each(NEW.content,'$.layerIds');
END;
DROP VIEW eventPublic;
CREATE VIEW eventPublic AS
 SELECT e.id FROM event e JOIN project p ON p.id=e.projectId
 WHERE e.status='published' AND p.isPublished AND NOT p.isArchived
 AND (e.parentId IS NULL OR EXISTS(SELECT 1 FROM event parent WHERE parent.id=e.parentId AND parent.status='published'))
 AND NOT EXISTS(SELECT 1 FROM eventFeature ef JOIN feature f ON f.id=ef.featureId JOIN layer l ON l.id=f.layerId
 WHERE (ef.eventId=e.id OR ef.eventId=e.parentId) AND (f.projectId<>e.projectId OR l.projectId<>e.projectId OR NOT f.isPublished OR f.isArchived OR f.isDraft OR NOT l.isPublished OR l.isArchived))
 AND NOT EXISTS(SELECT 1 FROM eventLocation el LEFT JOIN eventVenue v ON v.id=el.locationId WHERE el.eventId IN (e.id,e.parentId) AND v.id IS NULL)
 AND NOT EXISTS(SELECT 1 FROM eventLayer el JOIN layer l ON l.id=el.layerId WHERE el.eventId IN (e.id,e.parentId) AND (NOT l.isPublished OR l.isArchived OR l.projectId<>e.projectId))
 AND (e.projectId!='hypeIndex001' OR (
 EXISTS(SELECT 1 FROM organisation WHERE id=p.organisationId AND isPublished AND NOT isArchived)
 AND EXISTS(SELECT 1 FROM eventLocation WHERE eventId=coalesce(e.parentId,e.id))
 AND EXISTS(SELECT 1 FROM eventLayer WHERE eventId=coalesce(e.parentId,e.id))));
CREATE VIEW indexOwner AS SELECT r.resourceId id,c.actorId owner FROM eventRevision r JOIN revisionChangeSet c ON c.id=r.changeSetId WHERE r.projectId='hypeIndex001' AND r.kind='event' AND r.previousRevisionId IS NULL;
