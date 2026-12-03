-- On a converted database, install the accepted-revision writer before the numbered SQL.
CREATE VIEW IF NOT EXISTS _0281AcceptedGeometry(featureId,revisionId,geometry) AS
SELECT id,currentRevisionId,NULL FROM feature;

CREATE TRIGGER IF NOT EXISTS _0281AppendGeometry INSTEAD OF INSERT ON _0281AcceptedGeometry
BEGIN
  INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,schemaVersion,content,recordState,sequence)
  SELECT '0281:'||id,featureId,id,'0281-field-research-location-geometry',schemaVersion,
    json_set(content,'$.placement.geometry',json(NEW.geometry)),recordState,sequence+1
  FROM featureRevision WHERE id=NEW.revisionId AND featureId=NEW.featureId;
  UPDATE feature SET geometry=NEW.geometry,currentRevisionId='0281:'||NEW.revisionId,
    revisionVersion=revisionVersion+1,modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now')
  WHERE id=NEW.featureId;
END;
