-- On a converted database, install the accepted-revision writer before the numbered SQL.
CREATE VIEW IF NOT EXISTS _0282AcceptedLocation(featureId,revisionId,association) AS
SELECT id,currentRevisionId,NULL FROM feature;

CREATE TRIGGER IF NOT EXISTS _0282AppendLocation INSTEAD OF INSERT ON _0282AcceptedLocation
BEGIN
  INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,schemaVersion,content,recordState,sequence)
  SELECT '0282:'||id,featureId,id,'0282-field-research-location-association',schemaVersion,
    json_set(content,'$.placement.location',json(NEW.association)),recordState,sequence+1
  FROM featureRevision WHERE id=NEW.revisionId AND featureId=NEW.featureId;
  UPDATE feature SET currentRevisionId='0282:'||NEW.revisionId,
    revisionVersion=revisionVersion+1,modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE id=NEW.featureId;
END;
