-- Check the immutable author again inside the revision transaction, including slot creation.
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
 (e.parentId IS NOT json_extract(NEW.content,'$.parentId') OR e.type IS NOT json_extract(NEW.content,'$.type')));
END;
