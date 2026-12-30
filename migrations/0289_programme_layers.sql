-- Presentation is independent of marker membership.
CREATE TABLE programmeLayer(programmeId TEXT NOT NULL REFERENCES event(id),layerId TEXT NOT NULL REFERENCES layer(id),PRIMARY KEY(programmeId,layerId));
CREATE INDEX programmeLayer_reverse ON programmeLayer(layerId,programmeId);
CREATE TRIGGER programme_layer_scope BEFORE INSERT ON programmeLayer WHEN NOT EXISTS(
 SELECT 1 FROM event e JOIN layer l ON e.projectId=l.projectId WHERE e.type='programme' AND e.id=NEW.programmeId AND l.id=NEW.layerId)
 BEGIN SELECT RAISE(ABORT,'Invalid programme layer'); END;
CREATE TRIGGER programme_layer_move BEFORE UPDATE OF projectId ON layer WHEN OLD.projectId<>NEW.projectId AND EXISTS(SELECT 1 FROM programmeLayer WHERE layerId=OLD.id)
 BEGIN SELECT RAISE(ABORT,'Programme layer in use'); END;
CREATE TRIGGER programme_links_insert AFTER INSERT ON event BEGIN
 INSERT INTO programmeLayer SELECT NEW.id,value FROM json_each(NEW.content,'$.programmeLayerIds');
END;
CREATE TRIGGER programme_links_update AFTER UPDATE OF content ON event BEGIN
 DELETE FROM programmeLayer WHERE programmeId=NEW.id;
 INSERT INTO programmeLayer SELECT NEW.id,value FROM json_each(NEW.content,'$.programmeLayerIds');
END;
-- As in eventPublic and project read policy, use the effective project publication flag.
CREATE VIEW timedFeature AS
 SELECT f.id,f.layerId,f.projectId,json_extract(f.geometry,'$.coordinates[0]') lng,json_extract(f.geometry,'$.coordinates[1]') lat,
 coalesce((SELECT title FROM featureI18n WHERE featureId=f.id ORDER BY locale='en' DESC LIMIT 1),f.id) name
 FROM feature f JOIN layer l ON l.id=f.layerId AND l.projectId=f.projectId JOIN project p ON p.id=f.projectId
 JOIN organisation o ON o.id=p.organisationId
 WHERE l.memberType='feature' AND l.displayMode='time' AND l.isPublished AND NOT l.isArchived AND f.isPublished AND NOT f.isDraft AND NOT f.isArchived
 AND p.isPublished AND NOT p.isArchived AND NOT o.isArchived AND json_extract(f.geometry,'$.type')='Point'
 AND lng BETWEEN -180 AND 180 AND lat BETWEEN -90 AND 90;
