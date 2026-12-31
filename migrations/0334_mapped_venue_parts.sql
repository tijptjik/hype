-- Preserve legacy placement locks. Only mapped revisions may explicitly rebind.
DROP TRIGGER venue_area_revision;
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
 -- The selected physical part must still be a direct, visible member at commit.
 OR (json_extract(NEW.rawSource,'$.partId') IS NOT NULL AND (
   json_extract(NEW.rawSource,'$.geometry') IS NOT NULL OR NOT EXISTS(
    SELECT 1 FROM locationOccupancyHead h JOIN location b ON b.id=h.containerLocationId
    JOIN locationMembershipHead m ON m.parentLocationId=b.id
    JOIN location p ON p.id=m.childLocationId JOIN location a ON a.id=NEW.locationId
    WHERE h.id=json_extract(NEW.rawSource,'$.occupancyId')
      AND p.id=json_extract(NEW.rawSource,'$.partId')
      AND p.class='building_part' AND p.state!='redirect' AND b.class='building' AND b.state!='redirect'
      AND (p.ownerOrganisationId IS NULL OR p.ownerOrganisationId=a.ownerOrganisationId)
      AND (b.ownerOrganisationId IS NULL OR b.ownerOrganisationId=a.ownerOrganisationId)
      AND (SELECT max(version) FROM locationRevision WHERE locationId=p.id)=json_extract(NEW.rawSource,'$.partVersion')
      AND m.assertionState='asserted' AND m.membershipState='current'
      AND (m.effectiveFrom IS NULL OR m.effectiveFrom<=date('now'))
      AND (m.effectiveTo IS NULL OR m.effectiveTo>date('now'))
      AND (m.scopeOrganisationId=a.ownerOrganisationId OR (m.scopeOrganisationId IS NULL AND NOT EXISTS(
        SELECT 1 FROM locationMembershipHead x WHERE x.relationshipId=m.relationshipId AND x.scopeOrganisationId=a.ownerOrganisationId)))
  )))
 -- Moving a mapped Area requires both the prior mapping and a fresh target.
 OR (NEW.version>1 AND EXISTS(SELECT 1 FROM venueArea x WHERE x.areaId=NEW.locationId AND x.occupancyId IS NOT NULL
   AND NOT (json_extract(NEW.rawSource,'$.partId') IS NOT NULL AND json_extract(x.rawSource,'$.partId') IS NOT NULL
    AND json_extract(NEW.rawSource,'$.previousPartId') IS json_extract(x.rawSource,'$.partId') AND NEW.version=x.version+1)
   AND (x.placed=0 OR x.occupancyId IS NOT json_extract(NEW.rawSource,'$.occupancyId'))))
 THEN RAISE(ABORT,'Invalid venue area or expired occupancy') END;
END;
