# Setup on a fresh machine

Needs: NVIDIA GPU (6 GB+), Python 3.11, Node 18+. Two zips:
- `fk u shaan.zip`          code, scenes, demos, footage, docs (this one)
- `fk u shaan - part 2.zip` AI model weights (Hugging Face cache) + TUM benchmark data

## 1. Unzip both
Unzip part 1 anywhere. Unzip part 2 into your home folder: it creates `.cache/huggingface/...` (Windows: `C:\Users\<you>\.cache\huggingface`)
and `namma_work/data/bench/tum/rgbd_dataset_freiburg1_desk`.

## 2. Python
```
cd namma_work
python3.11 -m venv venv && source venv/bin/activate          # Windows: venv\Scripts\activate
pip install torch torchvision --index-url https://download.pytorch.org/whl/cu128   # cu124 for RTX 30/40 is fine too
pip install numpy opencv-python open3d scipy tqdm transformers huggingface_hub safetensors einops imageio imageio-ffmpeg
pip install git+https://github.com/facebookresearch/vggt
```

## 3. Run on a new video
```
cd pipeline && export PYTHONPATH=.        # Windows: set PYTHONPATH=.
python -m bench.harness --clip my.mp4 --backend vggt --n-keyframes 128 --camera-height 1.35 --save-views --out ../data/work/mine
python -m vortex2.refine_run --src ../data/work/mine --dst ../scenes/mine --name "My space" --cloud-voxel 0.015 --no-pois
python -m vortex2.semantics --scene ../scenes/mine --views ../data/work/mine/views.pkl
python ../tools/make_pois.py ../scenes/mine
python ../tools/compose3.py my.mp4 ../scenes/mine ../demos/mine_3panel.mp4      # classroom-style 3-panel video
```

## 4. Web viewer
```
cp -r scenes/mine web/public/scenes/mine
cd web && npm install && npx vite            # http://localhost:5173/?scene=mine   (also: office, rack, fabric, derelict)
npm run build                                # static site in web/dist -> GitHub Pages / Netlify for the Round 2 live link
```

## 5. Benchmark (TUM fr1/desk)
```
cd pipeline && python -m bench.tum_loop ../data/bench/tum/rgbd_dataset_freiburg1_desk 128 ../data/bench/tum/rerun.json
```
Expected: ATE 3.1 cm (no loop) / 2.75 cm (loop).
