TRUSTMARK AI — Custom 3D CAD Reference Models (.GLB / .GLTF)
=============================================================

Place your exported Fusion 360 / Blender .GLB models directly in this folder:
  client/public/models/

Recommended Filenames
---------------------
  airpods.glb       -> Apple AirPods Pro (2nd Gen) charging case twin
  sneaker.glb       -> Nike Air Force 1 Low silhouette twin
  smartwatch.glb    -> Apple Watch Ultra 2 (49mm) twin
  scanner-box.glb   -> Custom retail box / inspection packaging twin

How Automatic Override Works
----------------------------
1. When a product in PostgreSQL (ProductCatalog.model3dUrl) points to a file
   such as "/models/airpods.glb" or "/models/sneaker.glb", Viewer3D.tsx
   automatically loads it via @react-three/drei's useGLTF().
2. If the .glb file is NOT present in this folder (or fails to load),
   Viewer3D.tsx seamlessly falls back to the built-in procedural 3D CAD
   model ("airpods", "sneaker", "smartwatch", or "shield") with zero crashes.
3. You can also assign "/models/scanner-box.glb" (or any custom .glb file)
   in server/prisma/seed.ts or via POST /api/products.

Export Checklist (Fusion 360 / Blender -> glTF 2.0)
---------------------------------------------------
1. Format: Binary glTF (.glb), Y-Up enabled.
2. Units & Orientation: Model facing +Z (front view), centered near world origin.
   Viewer3D automatically scales and centers the bounding box to ~2.6 units.
3. Apply Transforms: In Blender, press Ctrl+A -> All Transforms before export.
4. Mesh Naming: Keep sub-assemblies as separate meshes (e.g., lid, hinge,
   sole, swoosh, crown) so "Exploded / Inspection View" separates parts cleanly.
5. Optimization: Keep file size under 5–10 MB per asset (Draco compression
   or decimate high-poly fillets) for instant loading in mobile browsers.
6. Hotspot Coordinates: After replacing a model, tune hotspot [x, y, z]
   positions in server/prisma/seed.ts (ProductCatalog.hotspotsJson) or DEFAULT_HOTSPOTS in Viewer3D.tsx.
