#!/bin/bash
# 3-way split (original | point map | rendered mesh, synced, 12 s) then the full-map flythrough recorded from the real app (16 s). 1920x720, 30 fps.
set -e
FB="fontfile='C\:/Windows/Fonts/arialbd.ttf'"
FR="fontfile='C\:/Windows/Fonts/arial.ttf'"
BG=0x07090d; AC=0x5b8cff
SRC=../../data/raw/stock/pexels_7578546.mp4
ENC="-c:v libx264 -pix_fmt yuv420p -crf 18 -r 30"
tag() { echo "drawbox=x=$2:y=100:w=$3:h=34:color=black@0.65:t=fill,drawtext=$FB:text='$1':fontcolor=white:fontsize=20:x=$2+12:y=107"; }

ffmpeg -v error -y -i $SRC -framerate 30 -i v6/cloud/f%05d.jpg -framerate 30 -i v6/mesh/f%05d.jpg -filter_complex "
[0:v]setpts=PTS/1.75,fps=30,scale=960:540,crop=640:540,trim=duration=12,setpts=PTS-STARTPTS[o];
[1:v]setpts=PTS-STARTPTS[c];
[2:v]setpts=PTS-STARTPTS[m];
color=c=$BG:s=1920x720:r=30:d=12[bg];
[bg][o]overlay=0:90[a];[a][c]overlay=640:90[b];[b][m]overlay=1280:90[d];
[d]drawbox=x=0:y=0:w=1920:h=90:color=0x0c1020:t=fill,drawbox=x=0:y=88:w=1920:h=2:color=$AC:t=fill,
drawtext=$FB:text='NAMMA SPACE':fontcolor=white:fontsize=34:x=28:y=24,
drawtext=$FR:text='one walkthrough video  to  a navigable 3D model  -  all three views play in sync':fontcolor=0xaab6c8:fontsize=24:x=290:y=31,
drawbox=x=638:y=90:w=4:h=540:color=$BG:t=fill,drawbox=x=1278:y=90:w=4:h=540:color=$BG:t=fill,
$(tag '1  ORIGINAL VIDEO' 12 230),$(tag '2  POINT MAP  (VGGT-1B)' 652 270),$(tag '3  RENDERED MESH' 1292 230),
drawbox=x=0:y=630:w=1920:h=90:color=0x0c1020:t=fill,
drawtext=$FR:text='Point map and mesh are rendered from the solved camera poses  |  empty areas were never seen by the camera  |  stock clip, scale estimated':fontcolor=0xaab6c8:fontsize=22:x=28:y=650,
drawtext=$FB:text='Next  full-map flythrough':fontcolor=0x5b8cff:fontsize=22:x=28:y=686,
drawbox=x=0:y=626:w='1920*t/12':h=4:color=$AC:t=fill,fade=t=in:st=0:d=0.5[out]" -map "[out]" -t 12 $ENC seg3way.mp4

ffmpeg -v error -y -framerate 30 -i fly/f%05d.jpg -vf "fade=t=in:st=0:d=0.5,fade=t=out:st=15.4:d=0.6" $ENC segfly.mp4
printf "file seg3way.mp4\nfile segfly.mp4\n" > list6.txt
ffmpeg -v error -y -f concat -safe 0 -i list6.txt -c copy ../../docs/demo_3way_flythrough.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../../docs/demo_3way_flythrough.mp4
