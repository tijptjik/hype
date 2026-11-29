-- Append-only calibration for an exact published plan and exterior asset.
CREATE TABLE locationPlanCalibration (
  locationId TEXT NOT NULL REFERENCES location(id) ON DELETE RESTRICT,
  mapId TEXT NOT NULL REFERENCES premisesMap(id) ON DELETE RESTRICT,
  hash TEXT NOT NULL,
  assetId TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision > 0),
  calibration TEXT NOT NULL CHECK(json_valid(calibration)),
  actorId TEXT NOT NULL,
  savedAt TEXT NOT NULL,
  PRIMARY KEY(locationId, mapId, hash, assetId, revision)
);
