# NAMMASPACE FINAL — bundle (29 Nov 2026)

## Contents
- `original_slim/`   the Namma Space slim source as emailed (README, docs: SOP v2, BENCHMARK, CREDITS; Next.js app; eval labels; recorders), summary/Jetson PDF, competition brief (Competition_Brief.pdf).
- `pipeline/`        Python pipeline (VGGT reconstruction, refinement, nav grid, semantics/POIs, benchmarks).
                     NOTE: bench/harness.py here has EXPERIMENTAL floor-levelling changes (up-prior, level_by_walk) made for short stock clips.
                     They did not fix those clips; test before using for submission. The original is in the slim source.
- `web/`             Vite + Three.js viewer (search, jump, POI click, A* routing). `npm install && npx vite` -> http://localhost:5173/?scene=<id>
                     Scenes in web/public/scenes: rack, fabric, derelict (stock warehouse clips).
- `scenes/`          reconstructed scenes (mesh.ply, point cloud, navgrid, poses, instances, pois.json).
- `footage/`         stock clips used (Pexels / Pixabay / Mixkit free licences).
- `demos/rack_5panel.mp4`  5-panel comparison video (original | PoseCam placeholders | Namma Space mesh + render).
- `data/bench/tum/rerun_5060.json`  TUM fr1/desk benchmark rerun on RTX 5060: ATE 3.11 cm (no loop), 2.75 cm (loop) — matches BENCHMARK.md.
- `tools/`           compose5.py (5-panel renderer), make_pois.py (instances -> POIs), run_clips.sh, rec/demo.mjs (deterministic browser demo recorder).
- `vortex-capture/`  Vortex Capture Android app source (ARCore poses + IMU + intrinsics + frames, jump/gap checks, verdict, coverage hints, ArUco check, ZIP export).
                     UNBUILT and untested: needs Android SDK + JDK 17 + an ARCore phone. One known fix pending (already applied below if present).

## Status / honest notes
- Stock warehouse clips (8-10 s, little floor visible) reconstruct and label, but levelling/scale and routing are unreliable: routes fail and walk mode is poor. Not submission quality.
- For Round 2 (due 30 Nov 2026) use the real scenes (house8, class1, class2) from namma-space-final.zip (3 GB, other laptop).
- Not included (too large / regenerable): Python venv (8 GB), node_modules, VGGT weights (HF cache), TUM dataset, intermediate views.pkl, demo frame folders.

## Update (29 Nov, afternoon)
- `demos/office_3panel.mp4`  office clip in the classroom-demo style (original | VGGT point map | colour mesh from solved poses), original pipeline settings (128 keyframes, 1.5 cm cloud). `scenes/office128/` is that scene.
- `demos/office_demo.mp4`    web-app demo (search -> jump -> route -> walk) on the office scene.
- `reference/nammaspace_classroom.mp4`  the team's classroom demo (3050 run) for comparison.
- `pipeline/bench/harness.py` is the ORIGINAL again; experimental levelling kept as `harness_experimental.py`.
- `tools/compose3.py` renders the 3-panel video.
