# Director character models

The director editor is adapted from [aigc_line](https://github.com/zhangtuo723/aigc_line/tree/main/src/features/director), whose source-code MIT notice is preserved in [aigc-line-LICENSE.txt](aigc-line-LICENSE.txt).

This build uses the user-supplied UE skeletal mannequin as `director-rig-v1`, served from `/models/director/ue-mannequin-retopology.glb`. The GLB contains 67 joints, skinning and embedded textures. Historical `lightweight-v1` scene documents remain accepted and are normalized to the current skeletal model without changing their scene anchors or shot data.

`UE Mannequin (Retopology)` is by William Luque, [original source](https://sketchfab.com/3d-models/ue-mannequin-retopology-5394d9f894374a2ab7c57a21929ce4c2). Its embedded asset metadata specifies a separate Sketchfab Standard License. The MIT source-code notice does not replace this model's license. The user-provided source and retained attribution are recorded in [ue-mannequin-model.txt](ue-mannequin-model.txt).

The editor and authenticated Agent resource API share the same pose controls, body scalings, bone adjustments, geometry and lighting. `GET /api/workbench/agent/resources` returns the current GLB URL, SHA-256, hierarchy and render description; the skill fetches these definitions from the server instead of carrying a model copy or reading repository source. `scripts/sync-director-model-manifest.mjs` refreshes metadata after an intentional GLB replacement.
