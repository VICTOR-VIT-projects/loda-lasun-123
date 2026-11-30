#!/bin/bash
# Full video: title | original + point map + merged mesh (3-way, synced) | GTA-style segmentation. 1920x1080, 30 fps.
set -e
FB="fontfile='C\:/Windows/Fonts/arialbd.ttf'"
ENC="-c:v libx264 -pix_fmt yuv420p -crf 18 -r 30"
sed -e "s/Next  full-map flythrough/Next  AI segmentation/" -e '/^ffmpeg -v error -y -framerate 30 -i fly/,$d' compose_v6.sh > _c6.sh
bash _c6.sh
ffmpeg -v error -y -i seg3way.mp4 -vf "pad=1920:1080:0:180:0x07090d" $ENC seg3way_1080.mp4
ffmpeg -v error -y -f lavfi -i color=c=0x07090d:s=1920x1080:r=30:d=3 -vf "drawtext=$FB:text='NAMMA SPACE':fontcolor=white:fontsize=120:x=(w-text_w)/2:y=380,drawtext=$FB:text='1 Original video   2 Point map   3 Merged mesh   4 Segmentation':fontcolor=0x9fb4d8:fontsize=34:x=(w-text_w)/2:y=550,fade=t=in:st=0:d=0.5,fade=t=out:st=2.5:d=0.5" $ENC segintro.mp4
ffmpeg -v error -y -framerate 30 -i gta/f%05d.jpg -vf "fade=t=in:st=0:d=0.4,fade=t=out:st=30.2:d=0.5" $ENC seggta.mp4
printf "file segintro.mp4\nfile seg3way_1080.mp4\nfile seggta.mp4\n" > list_full.txt
ffmpeg -v error -y -f concat -safe 0 -i list_full.txt -c copy ../../docs/demo_full_gta.mp4
ffprobe -v error -show_entries format=duration -of csv=p=0 ../../docs/demo_full_gta.mp4
