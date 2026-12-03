-- Resolve accepted revisions using the publication and private capture ledgers from the numbered migrations.
CREATE VIEW IF NOT EXISTS _0281AcceptedGeometry(featureId,revisionId,geometry) AS
SELECT h.featureId,coalesce(h.publishedRevisionId,
  (SELECT revisionId FROM featurePrivateCapture WHERE featureId=h.featureId AND generation=h.generation ORDER BY sequence DESC LIMIT 1),
  (SELECT previousRevisionId FROM featureRevisionPublication WHERE featureId=h.featureId AND generation=h.generation),
  (SELECT r.id FROM featureRevision r JOIN featureRevisionPublication p ON p.featureId=r.featureId AND p.changeSetId=r.changeSetId
   WHERE r.featureId=h.featureId AND p.generation=0 AND r.previousRevisionId IS NULL)),NULL
FROM featureRevisionHead h WHERE h.state='active'
  AND NOT EXISTS (SELECT 1 FROM featureInitialRevision i WHERE i.featureId=h.featureId AND i.mode='contribution'
    AND NOT EXISTS (SELECT 1 FROM featureRevisionProposal p WHERE p.id=i.proposalId AND p.status='accepted'))
  AND NOT EXISTS (SELECT 1 FROM featureIdentityReservation r WHERE r.featureId=h.featureId
    AND NOT EXISTS (SELECT 1 FROM featureIdentityProposalDecision d WHERE d.proposalId=r.proposalId AND d.outcome='accepted'));

CREATE TRIGGER IF NOT EXISTS _0281AppendGeometry INSTEAD OF INSERT ON _0281AcceptedGeometry
BEGIN
  INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,schemaVersion,content)
  SELECT '0281:'||id,featureId,id,'0281-field-research-location-geometry',schemaVersion,
    json_set(content,'$.placement.geometry',json(NEW.geometry))
  FROM featureRevision WHERE id=NEW.revisionId AND featureId=NEW.featureId;

  -- Private edits retain the publication generation. Published edits advance it with a receipt.
  INSERT INTO featurePrivateCapture(featureId,revisionId,generation)
  SELECT featureId,'0281:'||NEW.revisionId,generation FROM featureRevisionHead
  WHERE featureId=NEW.featureId AND publishedRevisionId IS NULL;
  UPDATE featureRevisionHead SET publishedRevisionId='0281:'||NEW.revisionId,generation=generation+1
  WHERE featureId=NEW.featureId AND publishedRevisionId=NEW.revisionId;
  INSERT INTO featureRevisionPublication(id,featureId,previousRevisionId,revisionId,generation,changeSetId)
  SELECT '0281:'||NEW.revisionId,featureId,NEW.revisionId,publishedRevisionId,generation,'0281-field-research-location-geometry'
  FROM featureRevisionHead WHERE featureId=NEW.featureId AND publishedRevisionId='0281:'||NEW.revisionId;
  UPDATE feature SET geometry=NEW.geometry,modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.featureId;
END;

-- Resolve the selected Location as Recorder does, including redirects and scoped corrections.
CREATE TABLE _recordLocationPoint (
  featureId TEXT PRIMARY KEY,
  previousId TEXT NOT NULL,
  geometry TEXT NOT NULL
);
INSERT INTO _recordLocationPoint
WITH RECURSIVE selected(featureId, locationId) AS (
  SELECT featureId,locationId FROM fieldResearchRecord WHERE locationId IS NOT NULL AND featureId IS NOT NULL
  UNION
  SELECT s.featureId,l.redirectTargetId FROM selected s JOIN location l ON l.id=s.locationId WHERE l.redirectTargetId IS NOT NULL
), facts AS MATERIALIZED (
  SELECT f.id featureId,r.id previousId,lc.facts,
    json_extract(sh.corrections,'$.location') correction,org.overrides
  FROM selected s
  JOIN location l ON l.id=s.locationId AND l.state!='redirect'
  JOIN feature f ON f.id=s.featureId
  JOIN fieldResearchRecord receipt ON receipt.featureId=f.id
  JOIN fieldResearchSession session ON session.id=receipt.sessionId AND session.organisationId=f.organisationId
  JOIN _0281AcceptedGeometry accepted ON accepted.featureId=f.id
  JOIN featureRevision r ON r.id=accepted.revisionId AND r.featureId=f.id
  LEFT JOIN locationRevisionContent lc ON lc.id=(
    SELECT id FROM locationRevision WHERE locationId=l.id AND (l.state!='linked' OR origin='saanseoi') ORDER BY version DESC LIMIT 1
  )
  LEFT JOIN locationSharedHead sh ON sh.locationId=l.id
  LEFT JOIN organisationLocationHead org ON org.locationId=l.id AND org.organisationId=session.organisationId
  WHERE (l.ownerOrganisationId IS NULL OR l.ownerOrganisationId=session.organisationId)
    AND json_extract(f.geometry,'$.type')='GeometryCollection'
    AND json_type(f.geometry,'$.geometries')='array' AND json_array_length(f.geometry,'$.geometries')=0
    AND json_extract(r.content,'$.placement.geometry.type')='GeometryCollection'
    AND json_type(r.content,'$.placement.geometry.geometries')='array'
    AND json_array_length(r.content,'$.placement.geometry.geometries')=0
    AND json_extract(r.content,'$.placement.location') IS NULL
    AND NOT EXISTS (SELECT 1 FROM featureIdentityOperationMember i WHERE i.featureId=f.id AND i.role='input'
      AND NOT EXISTS (SELECT 1 FROM featureIdentityOperationMember o WHERE o.operationId=i.operationId AND o.featureId=i.featureId AND o.role='output'))
), addresses AS (
  SELECT *,json_set(json_extract(facts,'$.common.location'),'$.address.fallbackDisplay',
    json((SELECT json_group_object(key,json_extract(value,'$.displayAddress')) FROM json_each(facts,'$.i18n')
      WHERE json_type(value,'$.displayAddress')='text'))) address,
    (SELECT json_group_object(key,json_extract(value,'$.displayAddressOverride')) FROM json_each(facts,'$.i18n')
      WHERE json_type(value,'$.displayAddressOverride')='text') displays
  FROM facts
), source AS (
  SELECT *,CASE WHEN json_type(facts,'$.schemaVersion') IS NULL THEN json_extract(facts,'$.location')
    WHEN json_extract(facts,'$.schemaVersion')=1 THEN CASE WHEN displays='{}' THEN address
      ELSE json_set(address,'$.address.displayOverrides',json(displays)) END END position FROM addresses
), shared AS (
  SELECT *,CASE WHEN json_extract(correction,'$.supersededBy') IS NULL THEN
    CASE json_extract(correction,'$.choice.mode') WHEN 'override' THEN json_extract(correction,'$.choice.value')
      WHEN 'clear' THEN NULL ELSE position END ELSE position END sharedPosition FROM source
), effective AS (
  SELECT *,CASE WHEN json_extract(overrides,'$.freshness.location.mode')='follow'
    AND json_extract(overrides,'$.freshness.location.original') IS NOT sharedPosition THEN sharedPosition
    ELSE CASE json_extract(overrides,'$.location.mode') WHEN 'override' THEN json_extract(overrides,'$.location.value')
      WHEN 'clear' THEN NULL ELSE sharedPosition END END effectivePosition FROM shared
), points AS (
  SELECT featureId,previousId,json_extract(effectivePosition,'$.geometry') point FROM effective
)
SELECT featureId,previousId,point FROM points WHERE json_extract(point,'$.type')='Point'
  AND json_type(point,'$.coordinates')='array' AND json_array_length(point,'$.coordinates')=2
  AND json_type(point,'$.coordinates[0]') IN ('integer','real') AND json_extract(point,'$.coordinates[0]') BETWEEN -180 AND 180
  AND json_type(point,'$.coordinates[1]') IN ('integer','real') AND json_extract(point,'$.coordinates[1]') BETWEEN -90 AND 90;

-- Append an attributed revision and advance the editorial projection in the migration transaction.
INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
SELECT '0281-field-research-location-geometry','migration:0281','migration','Inherit selected field session Location coordinates',
  strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE EXISTS (SELECT 1 FROM _recordLocationPoint);
INSERT INTO featureRevisionWriteScope(featureId,token) SELECT featureId,'migration:0281' FROM _recordLocationPoint;
INSERT INTO _0281AcceptedGeometry(featureId,revisionId,geometry) SELECT featureId,previousId,geometry FROM _recordLocationPoint;
UPDATE revisionEditWindow SET closedAt=CAST(strftime('%s','now') AS INTEGER)*1000
WHERE resource='feature' AND closedAt IS NULL AND revisionId IN (SELECT previousId FROM _recordLocationPoint);
DELETE FROM featureRevisionWriteScope WHERE token='migration:0281';
DROP TABLE _recordLocationPoint;
DROP VIEW _0281AcceptedGeometry;
