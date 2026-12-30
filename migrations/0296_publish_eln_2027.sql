-- Refs #195. Apply as one transaction after the reviewed ELN import.
-- Only acquire the layer write scope for the complete, unchanged import.
INSERT INTO layerRevisionWrite(layerId,token,revisionId,baselineRevisionId)
SELECT l.id,'publish-eln-2027','publish-eln-2027',h.currentRevisionId
FROM layer l JOIN layerRevisionHead h ON h.layerId=l.id
JOIN project p ON p.id=l.projectId JOIN organisation org ON org.id=p.organisationId
JOIN event e ON e.projectId=p.id AND e.id='eln-2027'
JOIN programmeLayer pl ON pl.programmeId=e.id AND pl.layerId=l.id
WHERE p.id='vGBvWfSZNELM' AND p.code='eln' AND p.isPublished AND NOT p.isArchived AND NOT org.isArchived
 AND l.id='zJJawV9ay56p' AND NOT l.isPublished AND NOT l.isArchived AND l.displayMode='time'
 AND h.currentRevisionId='eln-2027-books-v1' AND e.revisionId='initial-eln-2027'
 AND e.status='draft' AND e.start='2027-02-20T18:00' AND e.end='2027-02-20T22:10'
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='publish-eln-2027')
 AND NOT EXISTS(SELECT 1 FROM feature WHERE layerId=l.id AND (isPublished OR localIsPublished))
 AND (SELECT count(*) FROM event WHERE parentId=e.id)=81
 AND (SELECT count(*) FROM eventSchedule WHERE programmeId=e.id)=9
 AND (SELECT count(*) FROM feature f JOIN eventSchedule s ON s.id='reading-'||f.id
   WHERE f.layerId=l.id AND f.projectId=p.id AND f.id IN
    ('eln2027BookCZ','eln2027BookDE','eln2027Slot02','eln2027Slot04','eln2027Slot05',
     'eln2027Slot06','eln2027Slot07','eln2027Slot08','eln2027Slot09')
   AND f.currentRevisionId='eln-2027-books-v1-'||f.id AND NOT f.isArchived AND NOT f.isPendingReview AND NOT f.isDraft
   AND NOT EXISTS(SELECT 1 FROM featureImage WHERE featureId=f.id)
   AND NOT EXISTS(SELECT 1 FROM featureRevisionImage WHERE featureRevisionId=f.currentRevisionId)
   AND s.projectId=p.id AND s.programmeId=e.id AND s.revisionId='initial-'||s.id
   AND json_extract(s.content,'$.featureIds')=json_array(f.id)
   AND json_extract(s.content,'$.active') AND NOT json_extract(s.content,'$.publish')
   AND json_extract(s.content,'$.purpose')='event' AND json_array_length(s.content,'$.starts')=9
   AND (SELECT count(DISTINCT r.start) FROM event r JOIN eventFeature ef ON ef.eventId=r.id
     JOIN json_each(s.content,'$.starts') j ON r.slotKey=json_extract(j.value,'$.key')
     WHERE ef.featureId=f.id AND r.parentId=e.id AND r.scheduleId=s.id AND r.status='draft'
     AND r.revisionId='initial-'||r.id AND r.projectId=p.id AND r.serviceDay='2027-02-20'
     AND r.start=json_extract(j.value,'$.start') AND unixepoch(r.end)-unixepoch(r.start)=600
     AND json_extract(r.content,'$.source.revisionId')=s.revisionId)=9)=9;

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
SELECT token,'eln-import','migration','Publish reviewed ELN 2027 programme',datetime('now')
FROM layerRevisionWrite WHERE token='publish-eln-2027';

-- Keep the unrelated tenth Feature and all media outside the publication.
INSERT INTO featureRevisionWriteScope(featureId,token)
SELECT f.id,w.token FROM layerRevisionWrite w JOIN feature f ON f.layerId=w.layerId
JOIN eventSchedule s ON s.id='reading-'||f.id AND s.programmeId='eln-2027'
WHERE w.token='publish-eln-2027';

UPDATE layer SET isPublished=1,localIsPublished=1,publishedAt=datetime('now')
WHERE id IN (SELECT layerId FROM layerRevisionWrite WHERE token='publish-eln-2027');
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
SELECT w.revisionId,l.id,r.id,w.token,json_set(r.content,'$.record.isPublished',json('true'),
 '$.record.localIsPublished',json('true'),'$.record.publishedAt',l.publishedAt)
FROM layerRevisionWrite w JOIN layer l ON l.id=w.layerId JOIN layerRevision r ON r.id=w.baselineRevisionId
WHERE w.token='publish-eln-2027';
UPDATE layerRevisionHead SET currentRevisionId='publish-eln-2027',generation=generation+1
WHERE layerId IN (SELECT layerId FROM layerRevisionWrite WHERE token='publish-eln-2027');

INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,content,recordState,sequence)
SELECT w.token||'-'||f.id,f.id,r.id,w.token,r.content,
 json_set(r.recordState,'$.isPublished',json('true'),'$.localIsPublished',json('true')),f.revisionVersion+1
FROM featureRevisionWriteScope w JOIN feature f ON f.id=w.featureId JOIN featureRevision r ON r.id=f.currentRevisionId
WHERE w.token='publish-eln-2027';
UPDATE feature SET currentRevisionId='publish-eln-2027-'||id,revisionVersion=revisionVersion+1,
 isPublished=1,localIsPublished=1,publishedAt=datetime('now')
WHERE id IN (SELECT featureId FROM featureRevisionWriteScope WHERE token='publish-eln-2027');
DELETE FROM featureRevisionWriteScope WHERE token='publish-eln-2027';

-- Append successors in dependency order. Retain the original source of each claim.
INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
SELECT w.token||'-'||e.id,e.projectId,'event',e.id,e.revisionId,w.token,json_set(e.content,'$.status','published')
FROM event e JOIN layerRevisionWrite w ON w.token='publish-eln-2027' WHERE e.id='eln-2027';
INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
SELECT w.token||'-'||s.id,s.projectId,'schedule',s.id,s.revisionId,w.token,json_set(s.content,'$.publish',json('true'))
FROM eventSchedule s JOIN layerRevisionWrite w ON w.token='publish-eln-2027' WHERE s.programmeId='eln-2027';
INSERT INTO eventRevision(id,projectId,kind,resourceId,previousRevisionId,changeSetId,content)
SELECT w.token||'-'||e.id,e.projectId,'event',e.id,e.revisionId,w.token,json_set(e.content,'$.status','published')
FROM event e JOIN layerRevisionWrite w ON w.token='publish-eln-2027' WHERE e.parentId='eln-2027';
DELETE FROM layerRevisionWrite WHERE token='publish-eln-2027';
