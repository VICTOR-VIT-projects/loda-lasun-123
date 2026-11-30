#!/bin/bash
# 4-up split screen (1920x1080, 30 fps): original | point cloud | mesh render | search + path. All synced to the same 12 s.
set -e
FB="fontfile='C\:/Windows/Fonts/arialbd.ttf'"
FR="fontfile='C\:/Windows/Fonts/arial.ttf'"
BG=0x0b0f14; TEAL=0x2dd4bf
SRC=../../data/raw/stock/pexels_7578546.mp4
ENC="-c:v libx264 -pix_fmt yuv420p -crf 18 -r 30"
ROUTE=$(../../pipeline/.venv/Scripts/python.exe -c "import json;print(json.load(open('v5/nav_info.json'))['length_m'])")
TO=$(../../pipeline/.venv/Scripts/python.exe -c "import json;print(' then '.join(json.load(open('v5/nav_info.json'))['to']))")
tag() { echo "drawbox=x=$2:y=$3:w=$4:h=34:color=black@0.65:t=fill,drawtext=$FB:text='$1':fontcolor=white:fontsize=20:x=$2+12:y=$3+7"; }

ffmpeg -v error -y -i $SRC -framerate 30 -i v5/cloud/f%05d.jpg -framerate 30 -i v5/mesh/f%05d.jpg -framerate 30 -i v5/nav/f%05d.jpg -filter_complex "
[0:v]setpts=PTS/1.75,fps=30,scale=960:540,crop=960:492,trim=duration=12,setpts=PTS-STARTPTS[o];
[1:v]scale=960:540,crop=960:492,setpts=PTS-STARTPTS[c];
[2:v]scale=960:540,crop=960:492,setpts=PTS-STARTPTS[m];
[3:v]scale=960:540,crop=960:492,setpts=PTS-STARTPTS[n];
color=c=$BG:s=1920x1080:r=30:d=12[bg];
[bg][o]overlay=0:56[a];[a][c]overlay=960:56[b];[b][m]overlay=0:548[d];[d][n]overlay=960:548[e];
[e]drawbox=x=0:y=0:w=1920:h=56:color=0x111923:t=fill,drawbox=x=0:y=54:w=1920:h=2:color=$TEAL:t=fill,
drawtext=$FB:text='NAMMA SPACE':fontcolor=white:fontsize=28:x=24:y=13,
drawtext=$FR:text='one walkthrough video  to  navigable 3D  -  all four views play in sync':fontcolor=0xaab6c8:fontsize=22:x=250:y=17,
drawbox=x=958:y=56:w=4:h=984:color=$BG:t=fill,drawbox=x=0:y=546:w=1920:h=4:color=$BG:t=fill,
$(tag '1  ORIGINAL VIDEO' 14 66 250),$(tag '2  POINT MAP  (VGGT-1B, same camera)' 974 66 420),
$(tag '3  RENDERED MESH  (same camera)' 14 558 380),$(tag "4  SEARCH + PATH  (A-star, $ROUTE m)" 974 558 420),
drawbox=x=0:y=1040:w=1920:h=40:color=0x111923:t=fill,
drawtext=$FR:text='Path planned on the scan from capture start to $TO  |  teal = observed floor, amber = predicted, red = blocked  |  stock clip, scale estimated':fontcolor=0xaab6c8:fontsize=20:x=24:y=1051,
drawbox=x=0:y=1036:w='1920*t/12':h=4:color=$TEAL:t=fill[out]" -map "[out]" -t 12 $ENC seg4up.mp4

ffmpeg -v error -y -f lavfi -i "color=c=$BG:s=1920x1080:r=30:d=3" -vf "drawbox=x=300:y=440:w=6:h=140:color=$TEAL:t=fill,drawtext=$FB:text='Namma Space':fontcolor=white:fontsize=100:x=340:y=410,drawtext=$FR:text='Original  -  point map  -  rendered mesh  -  search and path finding':fontcolor=0xdbe4f0:fontsize=38:x=340:y=540,fade=t=in:st=0:d=0.5,fade=t=out:st=2.5:d=0.5" $ENC title4.mp4
printf "file title4.mp4\nfile seg4up.mp4\n" > list5.txt
ffmpeg -v error -y -f concat -safe 0 -i list5.txt -c copy ../../docs/demo_4up.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../../docs/demo_4up.mp4
