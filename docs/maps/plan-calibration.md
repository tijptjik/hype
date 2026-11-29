# Building plan calibration

Open **Admin → Locations → building → Interior → Calibrate plan and model**. The editor
uses the currently published drawing, even if a newer extraction draft exists. Editing
requires a super administrator.

1. Choose a reference floor and government footprint. Review the north-up overlay: blue
   is the footprint, pink is the floor boundary.
2. Set north clockwise from the original page top. Existing inferred orientations and
   geographic registrations are proposals, not newly verified values.
3. **Suggest scale and centre** provides an approximate starting point. Adjust metres
   per pixel and east/north offsets against the footprint. Check position and scale
   verification only after reviewing the correspondence.
4. Crossfade the 3D model and floor stack. Drag the model to compare headings.
   Optionally override the stack height; blank uses the model bounds. Floors are
   uniformly spaced, not individually surveyed.
5. Confirm the heading review and save. Refresh the Recorder session to receive the
   calibration. Heading-only saves deliberately do not claim geographic scale.

Saves append attributed revisions in `locationPlanCalibration`, scoped to the Location,
map ID, published release hash and exterior asset. Concurrent edits and source
replacement reject stale saves. Replacement plans or models require a new review.
Calibration never rewrites floor geometry or existing Recorder pins. Legacy
registration/orientation files remain fallbacks until an administrator saves
calibration. An explicit heading-only calibration supersedes those fallbacks.

Migration `0279_location_plan_calibration.sql` must be applied before serving the
updated session projection. The table is applied locally; remote rollout remains
separate. No building is marked verified by installing these controls.
