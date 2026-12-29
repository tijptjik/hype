-- Refs #196 #199. Preserve effective visibility and all donor content.
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT 'breadline-donor-time-v1','breadline-import','migration','Show pickup availability',datetime('now')
 FROM layer WHERE id='1msQMcuqfHrP' AND projectId='UMsz5DHb29Lx' AND memberType='feature' AND displayMode='standard';
INSERT INTO layerRevisionWrite(layerId,token,revisionId,baselineRevisionId)
 SELECT l.id,c.id,c.id,h.currentRevisionId FROM layer l JOIN layerRevisionHead h ON h.layerId=l.id
 JOIN revisionChangeSet c ON c.id='breadline-donor-time-v1' WHERE l.id='1msQMcuqfHrP' AND l.projectId='UMsz5DHb29Lx';
UPDATE layer SET displayMode='time' WHERE id IN (SELECT layerId FROM layerRevisionWrite WHERE token='breadline-donor-time-v1');
INSERT INTO layerRevision(id,layerId,previousRevisionId,changeSetId,content)
 SELECT w.revisionId,w.layerId,r.id,w.token,json_set(r.content,'$.record.memberType','feature','$.record.displayMode','time')
 FROM layerRevisionWrite w JOIN layerRevision r ON r.id=w.baselineRevisionId WHERE w.token='breadline-donor-time-v1';
UPDATE layerRevisionHead SET currentRevisionId='breadline-donor-time-v1',generation=generation+1 WHERE layerId IN
 (SELECT layerId FROM layerRevisionWrite WHERE token='breadline-donor-time-v1');
DELETE FROM layerRevisionWrite WHERE token='breadline-donor-time-v1';
