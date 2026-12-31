-- Publish building discovery only on the just-migrated ELN project. Respect later edits,
-- independent station and complex settings, and all layer presentation overrides.
CREATE TABLE _elnBuildingMapRun(projectId TEXT PRIMARY KEY, oldHead TEXT, token TEXT);
INSERT INTO _elnBuildingMapRun
SELECT p.id,h.currentRevisionId,'eln-wyndham-map-v1'
FROM project p JOIN projectRevisionHead h ON h.projectId=p.id
JOIN projectRevision r ON r.id=h.currentRevisionId AND r.projectId=p.id
WHERE p.id='vGBvWfSZNELM' AND p.code='eln' AND p.cardStyleCode='book-readings'
 AND h.currentRevisionId='eln-book-readings-v1'
 AND json_type(p.flags,'$.showBuildingInteriorMaps')='false'
 AND json_type(r.content,'$.record.flags.showBuildingInteriorMaps')='false'
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-wyndham-map-v1');

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,'eln-import','migration','Enable ELN building maps for Wyndham Social',strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM _elnBuildingMapRun;
INSERT INTO projectRevisionWrite(projectId,token,revisionId,baselineRevisionId)
 SELECT projectId,token,token,oldHead FROM _elnBuildingMapRun;
UPDATE project SET flags=json_set(flags,'$.showBuildingInteriorMaps',json('true')),modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE id IN (SELECT projectId FROM _elnBuildingMapRun);
INSERT INTO projectRevision(id,projectId,previousRevisionId,changeSetId,content)
 SELECT u.token,u.projectId,u.oldHead,u.token,json_set(r.content,'$.record.flags.showBuildingInteriorMaps',json('true'))
 FROM _elnBuildingMapRun u JOIN projectRevision r ON r.id=u.oldHead;
UPDATE projectRevisionHead SET currentRevisionId=u.token,generation=generation+1
 FROM _elnBuildingMapRun u WHERE projectRevisionHead.projectId=u.projectId AND currentRevisionId=u.oldHead;
DELETE FROM projectRevisionWrite WHERE token IN (SELECT token FROM _elnBuildingMapRun);
DROP TABLE _elnBuildingMapRun;
