-- Refs #195. One transaction. Retire assignments, never definitions, source values or Feature history.
-- Check the binding audit before rollout. Unlinked readings cannot inherit a venue.
INSERT INTO projectRevisionWrite(projectId,token,revisionId,baselineRevisionId)
SELECT p.id,'eln-location-fields-v1','eln-location-fields-v1',h.currentRevisionId
FROM project p JOIN projectRevisionHead h ON h.projectId=p.id
WHERE p.id='vGBvWfSZNELM' AND p.code='eln'
AND NOT EXISTS (SELECT 1 FROM revisionChangeSet WHERE id='eln-location-fields-v1')
-- The direct 2027 import has only Grade. Earlier imports also assigned all three venue fields.
AND EXISTS (SELECT 1 FROM projectProperty WHERE projectId=p.id AND propertyId='gPropGrade01')
AND (SELECT count(*) FROM projectProperty pp JOIN property prop ON prop.id=pp.propertyId
 WHERE pp.projectId=p.id AND ((prop.id='gPropGrade01' AND prop.key='grade')
 OR (prop.projectId=p.id AND prop.id='eln_'||prop.key AND prop.key IN ('room','venueName','venueAddress')))) IN (1,4)
AND NOT EXISTS (SELECT 1 FROM layer l LEFT JOIN layerRevisionHead lh ON lh.layerId=l.id
 WHERE l.projectId=p.id AND lh.currentRevisionId IS NULL);

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
SELECT token,'eln-import','migration','Use linked Locations for ELN venues and remove Grade from ELN',datetime('now')
FROM projectRevisionWrite WHERE token='eln-location-fields-v1';

-- Scope each participating layer independently so existing archived editions retain their own heads.
INSERT INTO layerRevisionWrite(layerId,token,revisionId,baselineRevisionId)
SELECT l.id,w.token,w.token||'-'||l.id,h.currentRevisionId
FROM projectRevisionWrite w JOIN layer l ON l.projectId=w.projectId JOIN layerRevisionHead h ON h.layerId=l.id
WHERE w.token='eln-location-fields-v1' AND EXISTS (
 SELECT 1 FROM layerProperty lp WHERE lp.layerId=l.id
 AND lp.propertyId IN ('gPropGrade01','eln_room','eln_venueName','eln_venueAddress'));

-- A disabled assignment is required to override the inherited default for global Grade.
UPDATE projectProperty SET isEnabled=0,isDefaultEnabled=0
WHERE projectId IN (SELECT projectId FROM projectRevisionWrite WHERE token='eln-location-fields-v1')
AND propertyId IN ('gPropGrade01','eln_room','eln_venueName','eln_venueAddress');
DELETE FROM layerProperty WHERE layerId IN (SELECT layerId FROM layerRevisionWrite WHERE token='eln-location-fields-v1')
AND propertyId IN ('gPropGrade01','eln_room','eln_venueName','eln_venueAddress');

INSERT INTO projectRevision(id,projectId,previousRevisionId,changeSetId,content)
SELECT w.revisionId,w.projectId,r.id,w.token,CASE WHEN json_type(r.content,'$.properties.eln_room') IS NULL
 THEN json_patch(r.content,'{"properties":{"gPropGrade01":{"isEnabled":false,"isDefaultEnabled":false}}}')
 ELSE json_patch(r.content,
 '{"properties":{"gPropGrade01":{"isEnabled":false,"isDefaultEnabled":false},"eln_room":{"isEnabled":false,"isDefaultEnabled":false},"eln_venueName":{"isEnabled":false,"isDefaultEnabled":false},"eln_venueAddress":{"isEnabled":false,"isDefaultEnabled":false}}}') END
FROM projectRevisionWrite w JOIN projectRevision r ON r.id=w.baselineRevisionId AND r.projectId=w.projectId
WHERE w.token='eln-location-fields-v1';
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
SELECT w.revisionId,w.layerId,r.id,w.token,json_remove(r.content,'$.properties.gPropGrade01',
 '$.properties.eln_room','$.properties.eln_venueName','$.properties.eln_venueAddress')
FROM layerRevisionWrite w JOIN layerRevision r ON r.id=w.baselineRevisionId AND r.layerId=w.layerId
WHERE w.token='eln-location-fields-v1';
UPDATE projectRevisionHead SET currentRevisionId=w.revisionId,generation=generation+1
FROM projectRevisionWrite w WHERE w.token='eln-location-fields-v1' AND projectRevisionHead.projectId=w.projectId;
UPDATE layerRevisionHead SET currentRevisionId=w.revisionId,generation=generation+1
FROM layerRevisionWrite w WHERE w.token='eln-location-fields-v1' AND layerRevisionHead.layerId=w.layerId;
DELETE FROM layerRevisionWrite WHERE token='eln-location-fields-v1';
DELETE FROM projectRevisionWrite WHERE token='eln-location-fields-v1';
