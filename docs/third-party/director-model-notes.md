# Director character models

The director editor is adapted from [aigc_line](https://github.com/zhangtuo723/aigc_line/tree/main/src/features/director), whose source-code MIT notice is preserved in [aigc-line-LICENSE.txt](aigc-line-LICENSE.txt).

This build uses the editor's procedural `lightweight-v1` mannequin. Its poses, body proportions and movement are built with Three.js geometry; no external character model or texture is downloaded at runtime. Historical documents that refer to `director-rig-v1` are normalized to this bundled mannequin.

The reference repository also includes `UE Mannequin (Retopology)` by William Luque, [original source](https://sketchfab.com/3d-models/ue-mannequin-retopology-5394d9f894374a2ab7c57a21929ce4c2). Its [asset notice](https://github.com/zhangtuo723/aigc_line/blob/main/public/models/ue-mannequin-retopology.license.txt) specifies a separate Sketchfab Standard License rather than MIT. The MIT source-code license does not establish permission for separately redistributing that asset. This build does not include that GLB, its loader, or its rig-resource code.
