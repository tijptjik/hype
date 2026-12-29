-- Stable identities. A conflicting reserved code must be reconciled before rollout.
INSERT INTO organisation(id,code,isPublished) VALUES('hypeOrg00001','hype',1);
INSERT INTO organisationI18n(organisationId,locale,name,nameShort) VALUES('hypeOrg00001','en','Hype','Hype');
INSERT INTO project(id,organisationId,code,isPublished) VALUES('hypeIndex001','hypeOrg00001','index',1);
INSERT INTO projectI18n(projectId,locale,name,nameShort) VALUES('hypeIndex001','en','Hype Index','Index');
INSERT INTO layer(id,organisationId,projectId,isPublished,memberType,displayMode) VALUES('hypeNight001','hypeOrg00001','hypeIndex001',1,'event','time');
INSERT INTO layerI18n(layerId,locale,name,nameShort) VALUES('hypeNight001','en','Nightlife','Nightlife');
