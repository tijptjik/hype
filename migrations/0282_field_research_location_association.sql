-- Resolve accepted revisions using the publication and private capture ledgers from the numbered migrations.
CREATE VIEW IF NOT EXISTS _0282AcceptedLocation(featureId,revisionId,association) AS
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

CREATE TRIGGER IF NOT EXISTS _0282AppendLocation INSTEAD OF INSERT ON _0282AcceptedLocation
BEGIN
  INSERT INTO featureRevision(id,featureId,previousRevisionId,changeSetId,schemaVersion,content)
  SELECT '0282:'||id,featureId,id,'0282-field-research-location-association',schemaVersion,
    json_set(content,'$.placement.location',json(NEW.association))
  FROM featureRevision WHERE id=NEW.revisionId AND featureId=NEW.featureId;

  -- Private edits retain the publication generation. Published edits advance it with a receipt.
  INSERT INTO featurePrivateCapture(featureId,revisionId,generation)
  SELECT featureId,'0282:'||NEW.revisionId,generation FROM featureRevisionHead
  WHERE featureId=NEW.featureId AND publishedRevisionId IS NULL;
  UPDATE featureRevisionHead SET publishedRevisionId='0282:'||NEW.revisionId,generation=generation+1
  WHERE featureId=NEW.featureId AND publishedRevisionId=NEW.revisionId;
  INSERT INTO featureRevisionPublication(id,featureId,previousRevisionId,revisionId,generation,changeSetId)
  SELECT '0282:'||NEW.revisionId,featureId,NEW.revisionId,publishedRevisionId,generation,'0282-field-research-location-association'
  FROM featureRevisionHead WHERE featureId=NEW.featureId AND publishedRevisionId='0282:'||NEW.revisionId;
  UPDATE feature SET modifiedAt=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=NEW.featureId;
END;


DROP TRIGGER feature_location_scope_insert;
CREATE TRIGGER feature_location_scope_insert BEFORE INSERT ON featureLocation
WHEN NOT EXISTS (
  SELECT 1 FROM feature f JOIN location p ON p.id = NEW.locationId
  WHERE f.id = NEW.featureId AND (f.isDraft=0 OR (NEW.version GLOB 'recorder:*' AND EXISTS (
      SELECT 1 FROM featureOrigin o WHERE o.featureId=f.id AND o.origin='field_research'))) AND p.state != 'redirect'
    AND (p.state!='manual' OR p.ownerOrganisationId = (SELECT organisationId FROM project WHERE id=f.projectId))
)
BEGIN SELECT RAISE(ABORT, 'Feature Location scope mismatch'); END;

DROP TRIGGER feature_location_scope_update;
CREATE TRIGGER feature_location_scope_update BEFORE UPDATE ON featureLocation
WHEN NOT EXISTS (
  SELECT 1 FROM feature f JOIN location p ON p.id = NEW.locationId
  WHERE f.id = NEW.featureId AND (f.isDraft=0 OR (NEW.version GLOB 'recorder:*' AND EXISTS (
      SELECT 1 FROM featureOrigin o WHERE o.featureId=f.id AND o.origin='field_research'))) AND p.state != 'redirect'
    AND (p.state!='manual' OR p.ownerOrganisationId = (SELECT organisationId FROM project WHERE id=f.projectId))
)
BEGIN SELECT RAISE(ABORT, 'Feature Location scope mismatch'); END;

DROP TRIGGER feature_location_feature_scope;
CREATE TRIGGER feature_location_feature_scope BEFORE UPDATE OF projectId, isDraft ON feature
WHEN EXISTS (
  SELECT 1 FROM featureLocation fp JOIN location p ON p.id = fp.locationId
  WHERE fp.featureId = OLD.id AND
    ((NEW.isDraft!=0 AND NOT (fp.version GLOB 'recorder:*' AND EXISTS (
      SELECT 1 FROM featureOrigin o WHERE o.featureId=OLD.id AND o.origin='field_research'))) OR (p.state='manual' AND p.ownerOrganisationId IS NOT (SELECT organisationId FROM project WHERE id=NEW.projectId)))
)
BEGIN SELECT RAISE(ABORT, 'Feature Location scope mismatch'); END;

-- Pin the accepted Location evidence while preserving all capture content and existing editorial decisions.
CREATE TABLE _0282Links(featureId TEXT PRIMARY KEY, previousId TEXT NOT NULL, association TEXT NOT NULL);
INSERT INTO _0282Links
WITH RECURSIVE selected(featureId,locationId) AS (
  SELECT featureId,coalesce(CASE WHEN json_extract(pin,'$.realm')='interior' AND json_extract(pin,'$.unitId') IS NOT NULL
    THEN json_extract(pin,'$.unitLocationId') END,locationId)
  FROM fieldResearchRecord WHERE featureId IS NOT NULL AND locationId IS NOT NULL
  UNION SELECT s.featureId,l.redirectTargetId FROM selected s JOIN location l ON l.id=s.locationId WHERE l.redirectTargetId IS NOT NULL
)
SELECT f.id,r.id,json_object(
  'locationId',l.id,'associationVersion','recorder:0282:'||r.id,
  'factsRevisionId',lr.id,'locationRevisionId',lr.id,'acceptedOverrides',json(coalesce(org.overrides,'{}')),
  'factsOrganisationRevision',org.id,'locationOrganisationRevision',org.id,
  'occupancyRevisionId',NULL,'addressRevisionId',NULL,'membershipRevisionIds',json('[]'),
  'placementOverrides',json('{}'),'acceptedGeometry',json(CASE WHEN json_extract(f.geometry,'$.type')='Point' THEN f.geometry END),
  'acceptancePolicy',json_object('nameMode','independent','factsSharedRevision',sh.id,'locationSharedRevision',sh.id),
  'acceptanceProposalId',NULL,'memberships',json(CASE WHEN l.matchingType IN ('building','premises')
    THEN json_array(json_object('containerLocationId',l.id,'role',l.matchingType,'bindingVersion','recorder:0282:'||r.id,
      'occupancyRevisionId',NULL,'membershipRevisionId',NULL)) ELSE '[]' END))
FROM selected s JOIN feature f ON f.id=s.featureId
JOIN featureOrigin origin ON origin.featureId=f.id AND origin.origin='field_research'
JOIN fieldResearchRecord receipt ON receipt.featureId=f.id AND receipt.sessionId=origin.originId
JOIN fieldResearchSession session ON session.id=receipt.sessionId AND session.organisationId=f.organisationId AND session.projectId=f.projectId
JOIN location l ON l.id=s.locationId AND l.state!='redirect' AND (l.ownerOrganisationId IS NULL OR l.ownerOrganisationId=f.organisationId)
JOIN locationRevision lr ON lr.id=(SELECT id FROM locationRevision WHERE locationId=l.id AND (l.state!='linked' OR origin='saanseoi') ORDER BY version DESC LIMIT 1)
JOIN _0282AcceptedLocation head ON head.featureId=f.id JOIN featureRevision r ON r.id=head.revisionId AND r.featureId=f.id
LEFT JOIN organisationLocationHead org ON org.locationId=l.id AND org.organisationId=session.organisationId
LEFT JOIN locationSharedHead sh ON sh.locationId=l.id
WHERE json_extract(r.content,'$.placement.location') IS NULL AND f.localLocationBrands IS NULL
  AND NOT EXISTS (SELECT 1 FROM featureLocation WHERE featureId=f.id)
  AND NOT EXISTS (SELECT 1 FROM featureLocationHistory WHERE featureId=f.id)
  AND NOT EXISTS (SELECT 1 FROM featureIdentityOperationMember i WHERE i.featureId=f.id AND i.role='input'
    AND NOT EXISTS (SELECT 1 FROM featureIdentityOperationMember o WHERE o.operationId=i.operationId AND o.featureId=i.featureId AND o.role='output'));

INSERT INTO revisionChangeSet(id,actorId,origin,reason,createdAt)
SELECT '0282-field-research-location-association','migration:0282','migration','Associate field captures with their selected Locations',
  strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE EXISTS (SELECT 1 FROM _0282Links);
INSERT INTO featureRevisionWriteScope(featureId,token) SELECT featureId,'migration:0282' FROM _0282Links;
INSERT INTO featureLocation(featureId,locationId,version,actorId,factsRevisionId,locationRevisionId,acceptedOverrides,
  factsOrganisationRevision,locationOrganisationRevision,acceptedGeometry,acceptancePolicy)
SELECT featureId,json_extract(association,'$.locationId'),json_extract(association,'$.associationVersion'),'migration:0282',
  json_extract(association,'$.factsRevisionId'),json_extract(association,'$.locationRevisionId'),json_extract(association,'$.acceptedOverrides'),
  json_extract(association,'$.factsOrganisationRevision'),json_extract(association,'$.locationOrganisationRevision'),
  json_extract(association,'$.acceptedGeometry'),json_extract(association,'$.acceptancePolicy') FROM _0282Links;
INSERT INTO _0282AcceptedLocation(featureId,revisionId,association) SELECT featureId,previousId,association FROM _0282Links;
UPDATE revisionEditWindow SET closedAt=CAST(strftime('%s','now') AS INTEGER)*1000
WHERE resource='feature' AND closedAt IS NULL AND revisionId IN (SELECT previousId FROM _0282Links);
DELETE FROM featureRevisionWriteScope WHERE token='migration:0282';
DROP TABLE _0282Links;
DROP VIEW _0282AcceptedLocation;
