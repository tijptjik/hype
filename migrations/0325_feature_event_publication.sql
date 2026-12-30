-- Refs #195. Use the same single-feature boundary as the Event index.
-- Public eligibility (including parent, project, layers and venues) remains in eventPublic.
CREATE VIEW eventFeaturePublication AS
 SELECT e.id,e.projectId,e.revisionId,e.content,f.id featureId,
 CASE WHEN f.isPublished AND NOT f.isDraft AND NOT f.isArchived THEN 'published' ELSE 'draft' END target
 FROM eventFeature ef JOIN event e ON e.id=ef.eventId JOIN feature f ON f.id=ef.featureId AND f.projectId=e.projectId
 WHERE e.type='event' AND e.status IN ('published','draft')
 AND NOT EXISTS(SELECT 1 FROM eventFeature other WHERE other.eventId=e.id AND other.featureId<>ef.featureId)
 AND e.status<>CASE WHEN f.isPublished AND NOT f.isDraft AND NOT f.isArchived THEN 'published' ELSE 'draft' END;

-- Append successors through the ordinary revision projection. A deterministic change set
-- per predecessor keeps attribution stable across multi-row feature updates.
CREATE TRIGGER feature_event_publication AFTER UPDATE OF isPublished,isDraft,isArchived ON feature
 WHEN (OLD.isPublished AND NOT OLD.isDraft AND NOT OLD.isArchived)
 <> (NEW.isPublished AND NOT NEW.isDraft AND NOT NEW.isArchived)
 BEGIN
 INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT 'feature-publication:'||revisionId,'system','system','Follow publication of feature '||NEW.id,datetime('now')
 FROM eventFeaturePublication WHERE featureId=NEW.id;
 INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),projectId,'event',id,revisionId,'feature-publication:'||revisionId,
 json_set(json_remove(content,'$.reportClaim'),'$.status',target)
 FROM eventFeaturePublication WHERE featureId=NEW.id;
END;

-- Review eventFeaturePublication on a rehearsal copy before rollout. Drafts under
-- published features can become public, subject to the existing eligibility gates.
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT 'feature-publication:'||revisionId,'system','migration','Adopt publication of feature '||featureId,datetime('now')
 FROM eventFeaturePublication;
INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
 SELECT lower(hex(randomblob(16))),projectId,'event',id,revisionId,'feature-publication:'||revisionId,
 json_set(json_remove(content,'$.reportClaim'),'$.status',target)
 FROM eventFeaturePublication;
