-- Discrete operational levels are independent of address units and physical floor inventory.
CREATE TABLE venueLevelRevision (
  venueId TEXT NOT NULL REFERENCES location(id),
  organisationId TEXT REFERENCES organisation(id),
  version INTEGER NOT NULL CHECK(version>0),
  levels TEXT NOT NULL CHECK(json_valid(levels) AND json_type(levels)='array'),
  actorId TEXT NOT NULL REFERENCES user(id),
  createdAt TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE UNIQUE INDEX venueLevelVersion ON venueLevelRevision(venueId,coalesce(organisationId,''),version);
CREATE TRIGGER venueLevelScope BEFORE INSERT ON venueLevelRevision
WHEN NOT EXISTS (SELECT 1 FROM location WHERE id=NEW.venueId AND class='establishment'
  AND state!='redirect' AND (ownerOrganisationId IS NULL OR ownerOrganisationId=NEW.organisationId))
  OR NEW.version != (SELECT coalesce(max(version),0)+1 FROM venueLevelRevision
    WHERE venueId=NEW.venueId AND organisationId IS NEW.organisationId)
BEGIN SELECT RAISE(ABORT,'Invalid venue level scope or version'); END;
