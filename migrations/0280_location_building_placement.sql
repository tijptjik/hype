-- Scope and source identity are part of each independent editor revision.
CREATE TABLE locationBuildingPlacement (
  locationId TEXT NOT NULL REFERENCES location(id) ON DELETE RESTRICT,
  scope TEXT NOT NULL,
  sourceKey TEXT NOT NULL CHECK(json_valid(sourceKey)),
  revision INTEGER NOT NULL CHECK(revision > 0),
  placement TEXT NOT NULL CHECK(json_valid(placement)),
  actorId TEXT NOT NULL,
  savedAt TEXT NOT NULL,
  PRIMARY KEY(locationId, scope, sourceKey, revision)
);
