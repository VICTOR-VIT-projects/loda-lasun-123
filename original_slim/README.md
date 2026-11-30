# Namma Space

Phone-style walkthrough video -> 3D model -> web app where you walk the space, search for a room or object, jump to it,
and get an obstacle-aware route. Routes that cross floor the camera never saw are flagged, not hidden.

## Layout
- `pipeline/` Python: reconstruction (VGGT, windowed + loop closure), refinement (consistency, plane snapping, optional
  detail depth), nav grid with observed/predicted/blocked/unknown cells, POI detection, benchmarks (`bench/`)
- `web/` Vite + Three.js viewer (`npm run dev`, `npm test`, `npm run build`); scene data in `web/public/scenes/<id>/`
- `docs/` SOP v2, benchmark, credits, demo videos; `tools/record` deterministic demo recorders

## Run the viewer
```
cd web && npm install && npm run dev      # http://localhost:5173  (?scene=house8)
npm test && npm run build                 # 13 tests; static site in dist/ (any static host)
```

## Build a scene from a video (Windows, Python 3.11, NVIDIA GPU with 6 GB+)
```
cd pipeline && python -m venv .venv && .venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
pip install -r requirements.txt transformers ultralytics
set PYTHONPATH=.
python -m bench.harness --clip my.mp4 --backend vggt --n-keyframes 128 --camera-height 1.35 --save-views --out ..\data\work\run1
python -m vortex2.refine_run --src ..\data\work\run1 --dst ..\web\public\scenes\mine --name "My space" --cloud-voxel 0.045
```
Capture rules are in `docs/SOP_v2.md`. Measured accuracy and limits are in `docs/BENCHMARK.md`.
