-- Keep the assigned session identifier independently of the editable Feature title.
ALTER TABLE fieldResearchRecord ADD COLUMN captureTitle TEXT;
