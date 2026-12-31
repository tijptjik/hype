-- Refs #195. Register the renderer everywhere. Only the reviewed ELN catalogue
-- inherits the project default. Never replace a later choice or a layer override.
INSERT INTO cardStyle(code) VALUES('book-readings') ON CONFLICT(code) DO NOTHING;

CREATE TABLE _bookReadingRun(projectId TEXT PRIMARY KEY, oldHead TEXT, token TEXT);
INSERT INTO _bookReadingRun
SELECT p.id,h.currentRevisionId,'eln-book-readings-v1'
FROM project p JOIN projectRevisionHead h ON h.projectId=p.id
JOIN projectRevision r ON r.id=h.currentRevisionId AND r.projectId=p.id
WHERE p.id='vGBvWfSZNELM' AND p.code='eln' AND p.cardStyleCode='full'
 AND json_extract(r.content,'$.record.cardStyleCode')=p.cardStyleCode
 AND NOT EXISTS(SELECT 1 FROM revisionChangeSet WHERE id='eln-book-readings-v1')
 AND (SELECT count(*) FROM feature WHERE projectId=p.id AND featureType='reading'
   AND layerId IN ('lvWu_dCwiVZt','0bf1RYWdpaAt','vli8hfmD-XEZ','zJJawV9ay56p'))=37
 AND NOT EXISTS(SELECT 1 FROM layer WHERE projectId=p.id AND
   (id NOT IN ('lvWu_dCwiVZt','0bf1RYWdpaAt','vli8hfmD-XEZ','zJJawV9ay56p')
   OR json_extract(metadata,'$.cardStyleCode') IS NOT NULL));

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
 SELECT token,'eln-import','migration','Book Readings card for European Literature Night',strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM _bookReadingRun;
INSERT INTO projectRevisionWrite(projectId,token,revisionId,baselineRevisionId)
 SELECT projectId,token,token,oldHead FROM _bookReadingRun;
UPDATE project SET cardStyleCode='book-readings',modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 WHERE id IN (SELECT projectId FROM _bookReadingRun);
INSERT INTO projectRevision(id,projectId,previousRevisionId,changeSetId,content)
 SELECT u.token,u.projectId,u.oldHead,u.token,json_set(r.content,'$.record.cardStyleCode','book-readings')
 FROM _bookReadingRun u JOIN projectRevision r ON r.id=u.oldHead;
UPDATE projectRevisionHead SET currentRevisionId=u.token,generation=generation+1
 FROM _bookReadingRun u WHERE projectRevisionHead.projectId=u.projectId AND currentRevisionId=u.oldHead;
DELETE FROM projectRevisionWrite WHERE token IN (SELECT token FROM _bookReadingRun);
DROP TABLE _bookReadingRun;
