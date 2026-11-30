#!/bin/bash
# Composes the v4 demo video (1920x720, 30 fps). Run from tools/record after record_v4.mjs.
set -e
FB="fontfile='C\:/Windows/Fonts/arialbd.ttf'"
FR="fontfile='C\:/Windows/Fonts/arial.ttf'"
BG=0x0b0f14; TEAL=0x2dd4bf; AMB=0xfbbf24
SRC=../../data/raw/stock/pexels_7578546.mp4
SCENE=${1:-house7}
PY=../../pipeline/.venv/Scripts/python.exe
ENC="-c:v libx264 -pix_fmt yuv420p -crf 18 -r 30"

# numbers come from the exported files, not typed in by hand
read NPOI ROUTE NAVF NAVB NAVP NAVU PLANES PRED <<< "$($PY -c "
import json
i=json.load(open('../../web/public/scenes/$SCENE/info.json')); n=json.load(open('v4/nav_info.json'))
nv=i.get('nav',{})
print(n.get('pois',0), n.get('length_m',0), nv.get('free_pct',0), nv.get('blocked_pct',0), nv.get('predicted_pct',0), nv.get('unknown_pct',0), len(i.get('planes',[])), i.get('predicted_points',0))")"
TO=$($PY -c "import json;print(' then '.join(json.load(open('v4/nav_info.json')).get('to',[])))")
echo "pois=$NPOI route=$ROUTE free=$NAVF blocked=$NAVB predicted=$NAVP unknown=$NAVU to=$TO"

chrome() { # $1 title  $2 right-tag  $3 footer
  echo "drawbox=x=0:y=0:w=1920:h=90:color=0x111923:t=fill,drawbox=x=0:y=630:w=1920:h=90:color=0x111923:t=fill,drawbox=x=0:y=88:w=1920:h=3:color=$TEAL@0.8:t=fill,drawtext=$FB:text='$1':fontcolor=white:fontsize=38:x=40:y=26,drawtext=$FR:text='$2':fontcolor=$TEAL:fontsize=26:x=w-tw-40:y=32,drawtext=$FR:text='$3':fontcolor=0xaab6c8:fontsize=26:x=40:y=658"
}
label() { echo "drawbox=x=$2:y=102:w=$3:h=40:color=black@0.6:t=fill,drawtext=$FB:text='$1':fontcolor=white:fontsize=22:x=$2+14:y=111"; }

# ---- title
ffmpeg -v error -y -f lavfi -i "color=c=$BG:s=1920x720:r=30:d=4" -vf "drawbox=x=160:y=290:w=6:h=150:color=$TEAL:t=fill,drawtext=$FB:text='VORTEX v2':fontcolor=white:fontsize=110:x=200:y=240,drawtext=$FR:text='Walkthrough video to a navigable 3D model':fontcolor=0xdbe4f0:fontsize=44:x=200:y=380,drawtext=$FR:text='Loop closure  -  navigation grid with predicted-floor states  -  semantic POIs':fontcolor=0x8b9bb0:fontsize=28:x=200:y=450,fade=t=in:st=0:d=0.6,fade=t=out:st=3.4:d=0.6" $ENC title.mp4

# ---- A / B: original vs reconstruction, same camera pose
for SEG in A:cloud:'1   3D RECONSTRUCTION':'point cloud':'VGGT-1B  |  518 px  |  16-frame windows  |  128 keyframes  |  peak GPU memory 4.2 GB':'RECONSTRUCTED - SAME CAMERA POSE':450 B:mesh:'2   SURFACE FUSION':'TSDF mesh':'Depth maps fused into one surface  |  plane snapping  |  empty areas = never seen by the camera':'MESH - SAME CAMERA POSE':340; do
  IFS=: read ID MODE T1 T2 FOOT LAB W <<< "$SEG"
  ffmpeg -v error -y -i $SRC -framerate 30 -i v4/$MODE/f%05d.jpg -filter_complex "
  [0:v]setpts=PTS/1.75,fps=30,scale=960:540,trim=duration=12,setpts=PTS-STARTPTS[o];
  [1:v]scale=960:540,setpts=PTS-STARTPTS[r];
  color=c=$BG:s=1920x720:r=30:d=12[bg];
  [bg][o]overlay=0:90[t1];[t1][r]overlay=960:90[t2];
  [t2]$(chrome "$T1" "$T2" "$FOOT"),drawbox=x=958:y=90:w=4:h=540:color=black:t=fill,$(label 'ORIGINAL VIDEO' 20 230),$(label "$LAB" 980 $W)[out]" -map "[out]" -t 12 $ENC seg$ID.mp4
done

# ---- C: dollhouse
ffmpeg -v error -y -framerate 30 -i v4/orbit/f%05d.jpg -filter_complex "
color=c=$BG:s=1920x720:r=30:d=10[bg];[0:v]setpts=PTS-STARTPTS[r];[bg][r]overlay=0:90[t];[t]$(chrome '3   DOLLHOUSE VIEW' 'capture path replayed' 'Teal line = walking path from the solved camera poses  |  yellow = camera  |  ceiling removed for viewing')[out]" -map "[out]" -t 10 $ENC segC.mp4

# ---- D: navigation
ffmpeg -v error -y -framerate 30 -i v4/nav/f%05d.jpg -filter_complex "
color=c=$BG:s=1920x720:r=30:d=14[bg];[0:v]setpts=PTS-STARTPTS[r];[bg][r]overlay=0:90[t];[t]$(chrome '4   NAVIGATION' 'A-star planner on the scan' "Teal = observed floor ($NAVF pct)  |  amber = predicted ($NAVP pct)  |  red = blocked ($NAVB pct)  |  $NPOI objects detected  |  route $ROUTE m")[out]" -map "[out]" -t 14 $ENC segD.mp4

# ---- results card (measured numbers only)
ffmpeg -v error -y -f lavfi -i "color=c=$BG:s=1920x720:r=30:d=9" -vf "drawtext=$FB:text='Measured results':fontcolor=white:fontsize=58:x=120:y=60,drawbox=x=120:y=135:w=140:h=5:color=$TEAL:t=fill,drawtext=$FB:text='TUM RGB-D fr1/desk  -  real handheld video with motion-capture ground truth':fontcolor=$TEAL:fontsize=28:x=120:y=165,drawtext=$FR:text='Camera error  8.8 cm  to  3.1 cm  to  2.75 cm  (window fix, then loop closure)':fontcolor=0xdbe4f0:fontsize=34:x=120:y=225,drawtext=$FR:text='Depth error 3.0 pct  -  3D surface accuracy 2.7 cm  -  85 pct precision at 5 cm':fontcolor=0xdbe4f0:fontsize=34:x=120:y=285,drawtext=$FR:text='Published MASt3R-SLAM and VGGT-SLAM++ report about 3.0 to 3.6 cm mean  (different protocol)':fontcolor=0x8b9bb0:fontsize=26:x=120:y=340,drawtext=$FB:text='This scan':fontcolor=$TEAL:fontsize=28:x=120:y=400,drawtext=$FR:text='$NPOI objects detected as POIs  -  navigation grid with observed, predicted and blocked cells':fontcolor=0xdbe4f0:fontsize=34:x=120:y=450,drawtext=$FB:text='Known limits':fontcolor=$AMB:fontsize=30:x=120:y=530,drawtext=$FR:text='Forward-only walk leaves side areas unseen  -  thin furniture still smoothed  -  scale on this stock clip is estimated':fontcolor=0xaab6c8:fontsize=26:x=120:y=580,drawtext=$FR:text='Loop closure tested on one TUM sequence only':fontcolor=0xaab6c8:fontsize=26:x=120:y=625,fade=t=in:st=0:d=0.6,fade=t=out:st=8.4:d=0.6" $ENC outro.mp4

printf "file title.mp4\nfile segA.mp4\nfile segB.mp4\nfile segC.mp4\nfile segD.mp4\nfile outro.mp4\n" > list4.txt
ffmpeg -v error -y -f concat -safe 0 -i list4.txt -c copy ../../docs/demo_pipeline_v4.mp4
ls -la ../../docs/demo_pipeline_v4.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../../docs/demo_pipeline_v4.mp4
