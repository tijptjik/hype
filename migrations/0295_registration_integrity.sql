-- A parent cancellation already releases every child in its own cancellation batch.
DROP TRIGGER registration_withdraw;
CREATE TRIGGER registration_withdraw BEFORE INSERT ON eventRevision WHEN NEW.kind='attendance'
 AND coalesce(json_extract(NEW.content,'$.outcome'),'')!='programmeCancelled'
 AND NOT json_extract(NEW.content,'$.claimed') AND NOT coalesce(json_extract(NEW.content,'$.waitlisted'),0)
 AND EXISTS(SELECT 1 FROM event WHERE id=json_extract(NEW.content,'$.eventId') AND type='programme') BEGIN
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),e.projectId,'attendance',e.id||':'||a.userId,a.revisionId,NEW.changeSetId,
 json_set(a.content,'$.eventRevisionId',e.revisionId,'$.claimed',json('false'),'$.waitlisted',json('false'),'$.outcome','programmeWithdrawal')
 FROM registrationEvent e JOIN registrationState a ON a.eventId=e.id WHERE e.programmeId=json_extract(NEW.content,'$.eventId')
 AND e.mode='reservation' AND a.userId=json_extract(NEW.content,'$.userId') AND (a.claimed OR a.waiting);
END;

-- Keep the schedule and saved sessions under one programme for the lifetime of registrations.
CREATE TRIGGER registration_schedule_scope BEFORE UPDATE OF programmeId ON eventSchedule
 WHEN NEW.programmeId IS NOT OLD.programmeId AND EXISTS(
 SELECT 1 FROM event e WHERE e.scheduleId=OLD.id AND (
 (e.parentId IS NOT NULL AND NEW.programmeId IS NOT e.parentId)
 OR EXISTS(SELECT 1 FROM registrationState a WHERE a.eventId=e.id AND (a.claimed OR a.waiting))))
 BEGIN SELECT RAISE(ABORT,'Invalid schedule programme'); END;
CREATE TRIGGER registration_parent_scope BEFORE INSERT ON eventRevision WHEN NEW.kind='event' AND EXISTS(
 SELECT 1 FROM eventSchedule s WHERE s.id=json_extract(NEW.content,'$.source.scheduleId') AND s.programmeId IS NOT NULL
 AND json_extract(NEW.content,'$.parentId') IS NOT NULL AND json_extract(NEW.content,'$.parentId')<>s.programmeId)
 BEGIN SELECT RAISE(ABORT,'Invalid schedule programme'); END;

-- Saved schedule overrides obey the same parent publication gate as their unsaved siblings.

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
 AND EXISTS(SELECT 1 FROM eventLayer WHERE eventId=coalesce(e.parentId,e.id))))
 AND NOT EXISTS(SELECT 1 FROM eventSchedule s JOIN event parent ON parent.id=s.programmeId
 WHERE s.id=e.scheduleId AND parent.status!='published');
