-- Operator-defined venue areas. Retain all Location guards, indexes and generated columns.
PRAGMA defer_foreign_keys=ON;

CREATE TABLE __location_draft_copy AS SELECT "id","ssId","ownerOrganisationId","state","sourceAvailability","redirectTargetId","redirect","createdAt","kind","class","lastManualMatchAttemptAt" FROM location;

DROP TABLE location;

CREATE TABLE "location" (
  id TEXT PRIMARY KEY NOT NULL,
  ssId TEXT UNIQUE,
  ownerOrganisationId TEXT REFERENCES organisation(id) ON DELETE RESTRICT,
  state TEXT NOT NULL CHECK(state IN ('linked','unresolved','manual','redirect')),
  sourceAvailability TEXT NOT NULL DEFAULT 'current' CHECK(sourceAvailability IN ('current','missing','review')),
  redirectTargetId TEXT REFERENCES "location"(id) ON DELETE RESTRICT,
  redirect TEXT CHECK(redirect IS NULL OR (json_valid(redirect)
    AND json_extract(redirect,'$.sourceLocationId') IS id
    AND json_extract(redirect,'$.targetLocationId') IS redirectTargetId
    AND redirectTargetId IS NOT NULL AND redirectTargetId!=id
    AND json_type(redirect,'$.id') IS 'text' AND json_type(redirect,'$.reviewId') IS 'text'
    AND COALESCE(length(trim(json_extract(redirect,'$.actorId')))>0,0)
    AND COALESCE(length(trim(json_extract(redirect,'$.reason'))) BETWEEN 1 AND 2000,0)
    AND json_type(redirect,'$.createdAt') IS 'text')),
  createdAt TEXT NOT NULL DEFAULT(strftime('%Y-%m-%dT%H:%M:%fZ','now')), kind TEXT NOT NULL DEFAULT 'unknown'
 CHECK(kind IN ('unknown','built','geographic','operational','address')), class TEXT
 CHECK((kind='operational' AND class IS NOT NULL AND class IN ('establishment','service_point','area')) OR (kind!='operational' AND class IS NULL) OR (kind='built' AND class IN ('premises','building','building_part','structure','thoroughfare'))
   OR (kind='geographic' AND class IN ('landform','coastal_feature','water_feature'))), matchingType TEXT GENERATED ALWAYS AS
 (CASE WHEN class='thoroughfare' THEN 'street' ELSE COALESCE(class,CASE kind WHEN 'geographic' THEN 'natural' ELSE kind END) END) VIRTUAL, lastManualMatchAttemptAt TEXT,
  CHECK((state='linked' AND ssId IS NOT NULL) OR
    (state='unresolved' AND ssId IS NULL) OR
    (state='manual' AND ssId IS NULL AND ownerOrganisationId IS NOT NULL) OR
    (state='redirect' AND ssId IS NULL))
);

INSERT INTO location("id","ssId","ownerOrganisationId","state","sourceAvailability","redirectTargetId","redirect","createdAt","kind","class","lastManualMatchAttemptAt") SELECT "id","ssId","ownerOrganisationId","state","sourceAvailability","redirectTargetId","redirect","createdAt","kind","class","lastManualMatchAttemptAt" FROM __location_draft_copy;

DROP TABLE __location_draft_copy;

CREATE INDEX location_owner_organisation ON location(ownerOrganisationId,id);

CREATE INDEX location_redirect_destination ON location(redirectTargetId) WHERE redirectTargetId IS NOT NULL;

CREATE UNIQUE INDEX location_redirect_receipt ON location(json_extract(redirect,'$.id')) WHERE redirect IS NOT NULL;

CREATE UNIQUE INDEX location_redirect_review ON location(json_extract(redirect,'$.reviewId')) WHERE redirect IS NOT NULL;

CREATE TRIGGER feature_location_owner_scope BEFORE UPDATE OF ownerOrganisationId ON location
WHEN NEW.state='manual' AND NEW.ownerOrganisationId IS NOT NULL AND EXISTS (
  SELECT 1 FROM featureLocation fp JOIN feature f ON f.id = fp.featureId
  WHERE fp.locationId = OLD.id AND (SELECT organisationId FROM project WHERE id=f.projectId) IS NOT NEW.ownerOrganisationId
)
BEGIN SELECT RAISE(ABORT, 'Feature Location scope mismatch'); END;

CREATE TRIGGER feature_name_location_scope AFTER UPDATE OF state,ownerOrganisationId ON location BEGIN
 UPDATE featureI18n SET title=(SELECT title FROM featureComputedName n WHERE n.featureId=featureI18n.featureId AND n.locale=featureI18n.locale)
 WHERE featureId IN (SELECT featureId FROM featureLocation WHERE locationId=NEW.id);
END;

CREATE TRIGGER location_composition_kind_update BEFORE UPDATE OF kind,class ON location
WHEN OLD.matchingType='building' AND coalesce(NEW.class,NEW.kind)!='building'
 AND EXISTS(SELECT 1 FROM locationMembershipHead m JOIN location p ON p.id=m.parentLocationId
   JOIN location c ON c.id=m.childLocationId WHERE (p.id=OLD.id OR c.id=OLD.id)
   AND p.matchingType='building' AND c.matchingType='building' AND m.assertionState='asserted' AND m.membershipState='current')
BEGIN SELECT RAISE(ABORT,'Reconcile physical building composition before changing Location kind'); END;

CREATE TRIGGER location_linked_shared_insert BEFORE INSERT ON location
 WHEN NEW.state='linked' AND NEW.ownerOrganisationId IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'Source-linked Locations must be shared'); END;

CREATE TRIGGER location_linked_shared_update BEFORE UPDATE ON location
 WHEN NEW.state='linked' AND NEW.ownerOrganisationId IS NOT NULL
 BEGIN SELECT RAISE(ABORT,'Source-linked Locations must be shared'); END;

CREATE TRIGGER location_redirect_no_delete BEFORE DELETE ON location WHEN OLD.redirect IS NOT NULL
BEGIN SELECT RAISE(ABORT,'Location redirects are immutable'); END;

CREATE TRIGGER location_redirect_no_initial BEFORE INSERT ON location
WHEN NEW.state='redirect' OR NEW.redirect IS NOT NULL OR NEW.redirectTargetId IS NOT NULL
BEGIN SELECT RAISE(ABORT,'Location redirects must retain an existing identity'); END;

CREATE TRIGGER location_redirect_no_reactivate BEFORE UPDATE ON location WHEN OLD.state='redirect'
BEGIN SELECT RAISE(ABORT,'Redirected Location identities are immutable'); END;

CREATE TRIGGER location_redirect_state BEFORE UPDATE OF state ON location
WHEN NEW.state='redirect' AND (
  EXISTS(SELECT 1 FROM featureLocation WHERE locationId=NEW.id)
  OR ((NEW.redirect IS NULL OR NEW.redirectTargetId IS NULL) AND NOT (
    NEW.redirect IS NULL AND NEW.redirectTargetId IS NULL
    AND EXISTS(SELECT 1 FROM locationDeletion WHERE locationId=NEW.id))))
BEGIN SELECT RAISE(ABORT,'Location retirement requires a deletion receipt or a reviewed redirect'); END;

CREATE TRIGGER location_redirect_target_immutable BEFORE UPDATE OF redirectTargetId ON location
WHEN OLD.redirect IS NOT NULL AND NEW.redirectTargetId IS NOT OLD.redirectTargetId
BEGIN SELECT RAISE(ABORT,'Location redirects are immutable'); END;

CREATE TRIGGER location_redirect_valid BEFORE UPDATE OF redirect,redirectTargetId ON location
WHEN NEW.redirect IS NOT OLD.redirect AND (OLD.redirect IS NOT NULL OR OLD.state='redirect'
  OR NOT EXISTS(SELECT 1 FROM location WHERE id=NEW.redirectTargetId AND state!='redirect')
  OR NOT EXISTS(SELECT 1 FROM locationIdentityReview r,json_each(r.mergeReviews) m
    WHERE json_extract(m.value,'$.id')=json_extract(NEW.redirect,'$.reviewId') AND r.rejection IS NULL
      AND json_extract(m.value,'$.sourceLocationId')=NEW.id AND r.locationId=NEW.redirectTargetId))
BEGIN SELECT RAISE(ABORT,'Location redirect requires an unrejected review and two current identities'); END;

CREATE TRIGGER location_relationship_kind_update BEFORE UPDATE OF kind, class ON location
WHEN NEW.kind IS NOT OLD.kind OR NEW.class IS NOT OLD.class
BEGIN
 SELECT CASE WHEN
  COALESCE(NEW.class,CASE NEW.kind WHEN 'geographic' THEN 'natural' ELSE NEW.kind END)='building_part'
  OR COALESCE(OLD.class,CASE OLD.kind WHEN 'geographic' THEN 'natural' ELSE OLD.kind END)='building_part'
  OR EXISTS(SELECT 1 FROM locationOccupancyHead o JOIN location host ON host.id=o.containerLocationId
    WHERE o.establishmentLocationId=NEW.id AND o.assertionState='asserted' AND o.occupancyState='current'
    AND (NEW.kind!='operational' OR NEW.class NOT IN ('establishment','service_point')
      OR (host.matchingType='establishment' AND NEW.class!='service_point')))
  OR (NEW.kind!='operational' AND EXISTS(SELECT 1 FROM locationOccupancyHead
    WHERE establishmentLocationId=NEW.id AND assertionState='asserted' AND occupancyState='current'))
  OR EXISTS(SELECT 1 FROM locationOccupancyHead o JOIN location occupant ON occupant.id=o.establishmentLocationId
    WHERE o.containerLocationId=NEW.id AND o.assertionState='asserted' AND o.occupancyState='current'
    AND NOT ((NEW.kind='built' AND NEW.class IN ('building','premises','structure'))
      OR (NEW.kind='operational' AND NEW.class='establishment' AND occupant.matchingType='service_point')))
  OR (COALESCE(NEW.class,NEW.kind) NOT IN ('building','premises') AND EXISTS(SELECT 1 FROM locationMembershipHead WHERE childLocationId=NEW.id AND assertionState='asserted' AND membershipState='current'))
  OR (COALESCE(NEW.class,NEW.kind)!='premises' AND EXISTS(SELECT 1 FROM locationMembershipHead WHERE parentLocationId=NEW.id AND assertionState='asserted' AND membershipState='current'))
 THEN RAISE(ABORT,'Reconcile current relationships before changing Location kind') END;
END;

-- Restore the maintenance guards on databases initialized before or after revision deployment.
CREATE TABLE IF NOT EXISTS _revisionDeployment(singleton INTEGER PRIMARY KEY CHECK(singleton=1),planHash TEXT NOT NULL,nextGroup INTEGER NOT NULL,phase TEXT NOT NULL CHECK(phase IN ('paused','verified','active')),writable INTEGER NOT NULL CHECK(writable IN (0,1)),previousHash TEXT,irreversible INTEGER NOT NULL DEFAULT 0,schemaBoundary INTEGER NOT NULL DEFAULT 0);
CREATE TRIGGER "revision_deploy_location_DELETE" BEFORE DELETE ON "location"
      WHEN EXISTS(SELECT 1 FROM _revisionDeployment WHERE singleton=1 AND phase<>'active' AND writable=0)
      BEGIN SELECT RAISE(ABORT,'REVISION_DEPLOYMENT_MAINTENANCE'); END;

CREATE TRIGGER "revision_deploy_location_INSERT" BEFORE INSERT ON "location"
      WHEN EXISTS(SELECT 1 FROM _revisionDeployment WHERE singleton=1 AND phase<>'active' AND writable=0)
      BEGIN SELECT RAISE(ABORT,'REVISION_DEPLOYMENT_MAINTENANCE'); END;

CREATE TRIGGER "revision_deploy_location_UPDATE" BEFORE UPDATE ON "location"
      WHEN EXISTS(SELECT 1 FROM _revisionDeployment WHERE singleton=1 AND phase<>'active' AND writable=0)
      BEGIN SELECT RAISE(ABORT,'REVISION_DEPLOYMENT_MAINTENANCE'); END;

DROP TRIGGER location_revision_content_insert;
CREATE TRIGGER location_revision_content_insert INSTEAD OF INSERT ON locationRevisionContent BEGIN
 SELECT CASE WHEN json_extract(NEW.facts,'$.schemaVersion') IS NOT 1
 OR coalesce(json_extract(NEW.facts,'$.kind') IN ('unknown','premises','establishment','building','building_part','natural','address','infrastructure','street','built','structure','landform','coastal_feature','water_feature','service_point','area','premises_address','cadastral_address','linear_reference'),0)=0
 OR json_type(NEW.facts,'$.i18n') IS NOT 'object'
 OR json_type(NEW.facts,'$.common') IS NOT 'object'
 OR json_type(NEW.facts,'$.common.location') IS NOT 'object'
 OR json_type(NEW.facts,'$.details') IS NOT 'object'
 OR json_type(NEW.facts,'$.common.names') IS NOT NULL
 OR json_type(NEW.facts,'$.common.location.address.fallbackDisplay') IS NOT NULL
 OR json_type(NEW.facts,'$.common.location.address.displayOverrides') IS NOT NULL
 OR json_type(NEW.facts,'$.details.branch') IS NOT NULL
 OR json_type(NEW.facts,'$.details.format') IS NOT NULL
 OR EXISTS(SELECT 1 FROM json_each(NEW.facts,'$.i18n') t WHERE t.type!='object' OR EXISTS(SELECT 1 FROM json_each(t.value) f WHERE f.key NOT IN ('name','branch','format','displayAddress','displayAddressOverride') OR f.type!='text'))
 OR (json_extract(NEW.facts,'$.kind')='establishment' AND (json_type(NEW.facts,'$.details.brands') IS NOT 'array' OR EXISTS(SELECT 1 FROM json_each(NEW.facts,'$.details.brands') b WHERE json_type(b.value,'$.i18n') IS NOT 'object' OR json_type(b.value,'$.names') IS NOT NULL))) THEN RAISE(ABORT,'Location revisions require locale-first i18n input') END;
 INSERT INTO locationRevisionWriteScope VALUES(NEW.id);
 INSERT INTO locationRevision(id,locationId,version,origin,ssId,apiVersion,releaseId,snapshotId,contentHash,rawSource,facts,createdAt) VALUES(NEW.id,NEW.locationId,NEW.version,NEW.origin,NEW.ssId,NEW.apiVersion,NEW.releaseId,NEW.snapshotId,NEW.contentHash,NEW.rawSource,json_remove(NEW.facts,'$.i18n'),coalesce(NEW.createdAt,strftime('%Y-%m-%dT%H:%M:%fZ','now')));
 INSERT INTO locationRevisionI18n SELECT NEW.id,t.key,json_extract(t.value,'$.name'),json_extract(t.value,'$.branch'),json_extract(t.value,'$.format'),json_extract(t.value,'$.displayAddress'),json_extract(t.value,'$.displayAddressOverride') FROM json_each(NEW.facts,'$.i18n') t;
 DELETE FROM locationRevisionWriteScope WHERE revisionId=NEW.id;
END;

DROP TRIGGER locationMembership_kinds;
CREATE TRIGGER locationMembership_kinds BEFORE INSERT ON locationMembership
WHEN NOT (
 ((SELECT matchingType FROM location WHERE id=NEW.childLocationId)='area' AND (SELECT matchingType FROM location WHERE id=NEW.parentLocationId)='establishment') OR
 ((SELECT matchingType FROM location WHERE id=NEW.childLocationId) IN ('building','premises') AND (SELECT matchingType FROM location WHERE id=NEW.parentLocationId)='premises')
 OR ((SELECT matchingType FROM location WHERE id=NEW.childLocationId)='building_part' AND (SELECT matchingType FROM location WHERE id=NEW.parentLocationId) IN ('building','building_part','premises'))
 OR ((SELECT matchingType FROM location WHERE id=NEW.childLocationId)='building' AND (SELECT matchingType FROM location WHERE id=NEW.parentLocationId)='building'
   AND EXISTS(SELECT 1 FROM locationRevision WHERE locationId=NEW.childLocationId AND json_extract(rawSource,'$.kind')='building-export-baseline')
   AND (EXISTS(SELECT 1 FROM locationRevision WHERE locationId=NEW.parentLocationId AND ((version=1 AND rawSource->>'$.kind'='physical-building-member') OR rawSource->>'$.kind'='physical-building-designation'))
     OR EXISTS(SELECT 1 FROM reviewedPhysicalBuilding WHERE locationId=NEW.parentLocationId))))
BEGIN SELECT RAISE(ABORT,'Invalid physical membership kinds'); END;

-- Operator ownership is permanent. Physical occupancy is independently time bounded.
CREATE TRIGGER venue_area_owner BEFORE INSERT ON locationMembership
WHEN (SELECT matchingType FROM location WHERE id=NEW.childLocationId)='area'
 AND (NEW.assertionState!='asserted' OR NEW.membershipState!='current'
   OR NEW.relationshipId!=NEW.id OR NEW.effectiveFrom IS NOT NULL OR NEW.effectiveTo IS NOT NULL
   OR NEW.scopeOrganisationId IS NOT (SELECT ownerOrganisationId FROM location WHERE id=NEW.childLocationId)
   OR EXISTS(SELECT 1 FROM locationMembership WHERE childLocationId=NEW.childLocationId))
BEGIN SELECT RAISE(ABORT,'Area requires one permanent establishment in its own scope'); END;

-- Membership chains cannot replace an Area endpoint with a physical entity.
CREATE TRIGGER venue_area_chain BEFORE INSERT ON locationMembership
WHEN EXISTS(SELECT 1 FROM locationMembership m JOIN location a ON a.id=m.childLocationId
 WHERE m.relationshipId=NEW.relationshipId AND a.class='area')
BEGIN SELECT RAISE(ABORT,'Area ownership is immutable'); END;

CREATE TRIGGER venue_area_identity BEFORE UPDATE OF kind,class,ownerOrganisationId,state ON location
WHEN (OLD.class='area' OR NEW.class='area') AND
 (OLD.class IS NOT NEW.class OR OLD.ownerOrganisationId IS NOT NEW.ownerOrganisationId OR OLD.state!=NEW.state)
BEGIN SELECT RAISE(ABORT,'Area identity cannot be transferred'); END;

-- Bind placement to the original uninterrupted occupancy, never to a replacement tenant.
CREATE VIEW venueArea AS
SELECT m.parentLocationId venueId,m.childLocationId areaId,m.scopeOrganisationId organisationId,
 r.id revisionId,r.version,r.rawSource,r.facts,
 json_extract(r.rawSource,'$.occupancyId') occupancyId,
 CASE WHEN json_extract(r.rawSource,'$.occupancyId') IS NULL THEN 0
 ELSE EXISTS(SELECT 1 FROM locationOccupancyHead o
   WHERE o.id=json_extract(r.rawSource,'$.occupancyId') AND o.establishmentLocationId=m.parentLocationId
    AND o.assertionState='asserted' AND o.occupancyState='current'
    AND (o.effectiveFrom IS NULL OR o.effectiveFrom<=date('now'))
    AND (o.effectiveTo IS NULL OR o.effectiveTo>date('now'))
    AND NOT EXISTS(SELECT 1 FROM locationOccupancyHead override WHERE override.relationshipId=o.relationshipId
      AND override.scopeOrganisationId=m.scopeOrganisationId AND o.scopeOrganisationId IS NULL)) END placed
FROM locationMembershipHead m JOIN location a ON a.id=m.childLocationId AND a.class='area' AND a.state!='redirect'
JOIN location v ON v.id=m.parentLocationId AND v.class='establishment' AND v.state!='redirect'
JOIN locationRevisionContent r ON r.locationId=a.id AND r.version=(SELECT max(version) FROM locationRevision WHERE locationId=a.id)
WHERE m.membershipState='current' AND m.assertionState='asserted';

CREATE TRIGGER venue_area_revision BEFORE INSERT ON locationRevision
WHEN (SELECT class FROM location WHERE id=NEW.locationId)='area'
BEGIN
 SELECT CASE WHEN json_extract(NEW.facts,'$.kind') IS NOT 'area'
 OR json_extract(NEW.rawSource,'$.kind') IS NOT 'venue-area'
 OR NOT EXISTS(SELECT 1 FROM locationMembership m WHERE m.childLocationId=NEW.locationId
  AND m.parentLocationId=json_extract(NEW.rawSource,'$.venueId'))
 OR (json_extract(NEW.rawSource,'$.geometry') IS NOT NULL AND json_extract(NEW.rawSource,'$.occupancyId') IS NULL)
 OR (json_extract(NEW.rawSource,'$.occupancyId') IS NOT NULL AND NOT EXISTS(
  SELECT 1 FROM locationOccupancyHead o JOIN location a ON a.id=NEW.locationId
  WHERE o.id=json_extract(NEW.rawSource,'$.occupancyId') AND o.establishmentLocationId=json_extract(NEW.rawSource,'$.venueId')
   AND o.assertionState='asserted' AND o.occupancyState='current'
   AND (o.scopeOrganisationId IS NULL OR o.scopeOrganisationId=a.ownerOrganisationId)
   AND (o.effectiveFrom IS NULL OR o.effectiveFrom<=date('now'))
   AND (o.effectiveTo IS NULL OR o.effectiveTo>date('now'))
   AND NOT EXISTS(SELECT 1 FROM locationOccupancyHead override WHERE override.relationshipId=o.relationshipId
     AND override.scopeOrganisationId=a.ownerOrganisationId AND o.scopeOrganisationId IS NULL)))
 OR (NEW.version>1 AND EXISTS(SELECT 1 FROM venueArea x WHERE x.areaId=NEW.locationId AND x.occupancyId IS NOT NULL
   AND (x.placed=0 OR x.occupancyId IS NOT json_extract(NEW.rawSource,'$.occupancyId'))))
 THEN RAISE(ABORT,'Invalid venue area or expired occupancy') END;
END;

-- Acceptance policy is captured by the existing immutable Feature association history.
CREATE VIEW featureVenueArea AS
SELECT f.featureId,f.locationId venueId,j.value areaId FROM featureLocation f
JOIN json_each(f.acceptancePolicy,'$.areaIds') j;

CREATE TRIGGER feature_venue_area_insert BEFORE INSERT ON featureLocation
WHEN
 (EXISTS(SELECT 1 FROM location WHERE id=NEW.locationId AND class='area')
 OR (json_type(NEW.acceptancePolicy,'$.areaIds') IS NOT NULL AND (
 json_type(NEW.acceptancePolicy,'$.areaIds')!='array'
 OR json_array_length(NEW.acceptancePolicy,'$.areaIds')!=(SELECT count(DISTINCT value) FROM json_each(NEW.acceptancePolicy,'$.areaIds'))
 OR EXISTS(SELECT 1 FROM json_each(NEW.acceptancePolicy,'$.areaIds') j WHERE NOT EXISTS(
   SELECT 1 FROM venueArea a JOIN feature f ON f.id=NEW.featureId JOIN project p ON p.id=f.projectId
   WHERE a.venueId=NEW.locationId AND a.areaId=j.value AND (a.organisationId IS NULL OR a.organisationId=p.organisationId)
    AND (a.occupancyId IS NULL OR a.placed=1))))))
BEGIN SELECT RAISE(ABORT,'Invalid Feature venue area targets'); END;

CREATE TRIGGER feature_venue_area_update BEFORE UPDATE ON featureLocation
WHEN  (NEW.locationId IS NOT OLD.locationId OR json_extract(NEW.acceptancePolicy,'$.areaIds') IS NOT json_extract(OLD.acceptancePolicy,'$.areaIds')) AND
 (EXISTS(SELECT 1 FROM location WHERE id=NEW.locationId AND class='area')
 OR (json_type(NEW.acceptancePolicy,'$.areaIds') IS NOT NULL AND (
 json_type(NEW.acceptancePolicy,'$.areaIds')!='array'
 OR json_array_length(NEW.acceptancePolicy,'$.areaIds')!=(SELECT count(DISTINCT value) FROM json_each(NEW.acceptancePolicy,'$.areaIds'))
 OR EXISTS(SELECT 1 FROM json_each(NEW.acceptancePolicy,'$.areaIds') j WHERE NOT EXISTS(
   SELECT 1 FROM venueArea a JOIN feature f ON f.id=NEW.featureId JOIN project p ON p.id=f.projectId
   WHERE a.venueId=NEW.locationId AND a.areaId=j.value AND (a.organisationId IS NULL OR a.organisationId=p.organisationId)
    AND (a.occupancyId IS NULL OR a.placed=1))))))
BEGIN SELECT RAISE(ABORT,'Invalid Feature venue area targets'); END;
