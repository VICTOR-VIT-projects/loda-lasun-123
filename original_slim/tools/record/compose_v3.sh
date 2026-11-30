#!/bin/bash
# Composes the v3 demo video (1920x720, 30 fps). Run from tools/record after record_v3.mjs.
set -e
FB="fontfile='C\:/Windows/Fonts/arialbd.ttf'"
FR="fontfile='C\:/Windows/Fonts/arial.ttf'"
BG=0x0b0f14; TEAL=0x2dd4bf
SRC=../../data/raw/stock/pexels_7578546.mp4
ENC="-c:v libx264 -pix_fmt yuv420p -crf 18 -r 30"

chrome() { # $1 title  $2 right-tag  $3 footer
  echo "drawbox=x=0:y=0:w=1920:h=90:color=0x111923:t=fill,drawbox=x=0:y=630:w=1920:h=90:color=0x111923:t=fill,drawbox=x=0:y=88:w=1920:h=3:color=$TEAL@0.8:t=fill,drawtext=$FB:text='$1':fontcolor=white:fontsize=38:x=40:y=26,drawtext=$FR:text='$2':fontcolor=$TEAL:fontsize=26:x=w-tw-40:y=32,drawtext=$FR:text='$3':fontcolor=0xaab6c8:fontsize=26:x=40:y=658"
}
label() { # $1 text $2 x
  echo "drawbox=x=$2:y=102:w=$3:h=40:color=black@0.6:t=fill,drawtext=$FB:text='$1':fontcolor=white:fontsize=22:x=$2+14:y=111"
}

# ---- title card
ffmpeg -v error -y -f lavfi -i "color=c=$BG:s=1920x720:r=30:d=4" -vf "drawbox=x=160:y=300:w=6:h=120:color=$TEAL:t=fill,drawtext=$FB:text='VORTEX':fontcolor=white:fontsize=110:x=200:y=240,drawtext=$FR:text='Walkthrough video to 3D model':fontcolor=0xdbe4f0:fontsize=44:x=200:y=380,drawtext=$FR:text='Free stock test clip  -  RTX 3050 laptop  -  6 GB GPU':fontcolor=0x8b9bb0:fontsize=28:x=200:y=450,fade=t=in:st=0:d=0.6,fade=t=out:st=3.4:d=0.6" $ENC title.mp4

# ---- A: original vs point cloud (same camera pose)
ffmpeg -v error -y -i $SRC -framerate 30 -i v3/cloud/f%05d.jpg -filter_complex "
[0:v]setpts=PTS/1.75,fps=30,scale=960:540,trim=duration=12,setpts=PTS-STARTPTS[o];
[1:v]scale=960:540,setpts=PTS-STARTPTS[r];
color=c=$BG:s=1920x720:r=30:d=12[bg];
[bg][o]overlay=0:90[t1];[t1][r]overlay=960:90[t2];
[t2]$(chrome '1   3D RECONSTRUCTION' 'point cloud, 33M points' 'VGGT-1B  |  128 keyframes at 700 px  |  33M points  |  peak GPU memory 3.7 GB'),drawbox=x=958:y=90:w=4:h=540:color=black:t=fill,$(label 'ORIGINAL VIDEO' 20 230),$(label 'RECONSTRUCTED - SAME CAMERA POSE' 980 450)[out]" -map "[out]" -t 12 $ENC segA.mp4

# ---- B: original vs mesh
ffmpeg -v error -y -i $SRC -framerate 30 -i v3/mesh/f%05d.jpg -filter_complex "
[0:v]setpts=PTS/1.75,fps=30,scale=960:540,trim=duration=12,setpts=PTS-STARTPTS[o];
[1:v]scale=960:540,setpts=PTS-STARTPTS[r];
color=c=$BG:s=1920x720:r=30:d=12[bg];
[bg][o]overlay=0:90[t1];[t1][r]overlay=960:90[t2];
[t2]$(chrome '2   SURFACE FUSION' 'TSDF mesh' 'Depth maps fused into a surface  |  2 cm voxels  |  474k triangles  |  empty areas = never seen by the camera'),drawbox=x=958:y=90:w=4:h=540:color=black:t=fill,$(label 'ORIGINAL VIDEO' 20 230),$(label 'MESH - SAME CAMERA POSE' 980 340)[out]" -map "[out]" -t 12 $ENC segB.mp4

# ---- C: dollhouse orbit
ffmpeg -v error -y -framerate 30 -i v3/orbit/f%05d.jpg -filter_complex "
color=c=$BG:s=1920x720:r=30:d=10[bg];[0:v]setpts=PTS-STARTPTS[r];[bg][r]overlay=0:90[t]; [t]$(chrome '3   DOLLHOUSE VIEW' 'capture path replayed' 'Teal line = walking path from the solved camera poses  |  yellow = camera  |  ceiling removed for viewing')[out]" -map "[out]" -t 10 $ENC segC.mp4

# ---- results card
ffmpeg -v error -y -f lavfi -i "color=c=$BG:s=1920x720:r=30:d=7" -vf "drawtext=$FB:text='What this run shows':fontcolor=white:fontsize=60:x=120:y=90,drawbox=x=120:y=170:w=140:h=5:color=$TEAL:t=fill,drawtext=$FR:text='128 views reconstructed in about 4 minutes on a 6 GB laptop GPU':fontcolor=0xdbe4f0:fontsize=36:x=120:y=230,drawtext=$FR:text='Rendered from the solved camera poses, the 3D lines up with the original footage':fontcolor=0xdbe4f0:fontsize=36:x=120:y=300,drawtext=$FR:text='Pillars, beams, floor, stairs and windows are recovered in one consistent 3D model':fontcolor=0xdbe4f0:fontsize=36:x=120:y=370,drawtext=$FB:text='Known limits':fontcolor=0xfbbf24:fontsize=34:x=120:y=470,drawtext=$FR:text='Forward-only walk leaves side areas unseen  -  thin furniture is lost  -  absolute scale unverified on stock footage':fontcolor=0xaab6c8:fontsize=28:x=120:y=525,drawtext=$FR:text='Next  -  own capture to the SOP with tape-measured distances for a real accuracy number':fontcolor=0xaab6c8:fontsize=28:x=120:y=575,fade=t=in:st=0:d=0.6,fade=t=out:st=6.4:d=0.6" $ENC outro.mp4

printf "file title.mp4\nfile segA.mp4\nfile segB.mp4\nfile segC.mp4\nfile outro.mp4\n" > list3.txt
ffmpeg -v error -y -f concat -safe 0 -i list3.txt -c copy ../../docs/demo_pipeline_v3.mp4
ls -la ../../docs/demo_pipeline_v3.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../../docs/demo_pipeline_v3.mp4
