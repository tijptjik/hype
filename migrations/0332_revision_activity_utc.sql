-- SQLite datetime('now') already records UTC. Make it explicit without shifting
-- the clock. Keep all six fractional digits on Python's UTC import receipts.
DROP TRIGGER IF EXISTS revisionChangeSet_immutable_update;
UPDATE revisionChangeSet
SET createdAt = CASE
 WHEN createdAt LIKE '%+00:00' THEN substr(createdAt,1,length(createdAt)-6)||'Z'
 ELSE strftime('%Y-%m-%dT%H:%M:%fZ',createdAt)
END
WHERE (createdAt GLOB '????-??-?? ??:??:??' OR createdAt GLOB '????-??-??T??:??:??.??????+00:00')
 AND strftime('%Y-%m-%dT%H:%M:%fZ',createdAt) IS NOT NULL;
CREATE TRIGGER revisionChangeSet_immutable_update BEFORE UPDATE ON revisionChangeSet
BEGIN SELECT RAISE(ABORT,'revisionChangeSet is immutable'); END;

-- Preserve the publication workflow from 0325 with explicit UTC attribution.
DROP TRIGGER IF EXISTS feature_event_publication;
CREATE TRIGGER feature_event_publication AFTER UPDATE OF isPublished,isDraft,isArchived ON feature
 WHEN (OLD.isPublished AND NOT OLD.isDraft AND NOT OLD.isArchived)
 <> (NEW.isPublished AND NOT NEW.isDraft AND NOT NEW.isArchived)
 BEGIN
 INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT 'feature-publication:'||revisionId,'system','system','Follow publication of feature '||NEW.id,strftime('%Y-%m-%dT%H:%M:%fZ','now')
 FROM eventFeaturePublication WHERE featureId=NEW.id;
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),projectId,'event',id,revisionId,'feature-publication:'||revisionId,
 json_set(json_remove(content,'$.reportClaim'),'$.status',target)
 FROM eventFeaturePublication WHERE featureId=NEW.id;
END;
