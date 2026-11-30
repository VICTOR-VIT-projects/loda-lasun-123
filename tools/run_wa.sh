set -x
cd ~/namma_work/pipeline && . ../venv/bin/activate && export PYTHONPATH=.
id=wa1129
python -m bench.harness --clip ../footage/wa1129.mp4 --backend vggt --n-keyframes 128 --camera-height 1.35 --save-views --out ../data/work/$id 2>&1 | tail -3
python -m vortex2.refine_run --src ../data/work/$id --dst ../scenes/$id --name "WhatsApp 29 Nov" --cloud-voxel 0.015 --no-pois 2>&1 | tail -2
python -m vortex2.semantics --scene ../scenes/$id --views ../data/work/$id/views.pkl 2>&1 | grep -v Warn | tail -4
cd .. && python tools/make_pois.py scenes/$id
echo ALL_DONE
