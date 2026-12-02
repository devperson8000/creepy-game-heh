#!/usr/bin/env bash
# Cuts the Bacteria sounds out of the supplied sources. Edit the START/END seconds, re-run, done.
# usage: cut-bacteria-audio.sh <long-clips.mp3> <chase-source.mp3> <knock-source.mp3>
set -e
OUT=public/audio/monochrome2/bacteria; mkdir -p $OUT
LONG=$1; CHASE=$2; KNOCK=$3
# jumpscare: one loud screech from the long file (3.0 s), snapped in and out
ffmpeg -y -loglevel error -ss 41.8 -to 44.8 -i "$LONG" -af "afade=t=in:d=0.01,afade=t=out:st=2.7:d=0.3,loudnorm=I=-12:TP=-1" -ac 2 -b:a 128k $OUT/jumpscare.mp3
# chase: the continuous 9 s growl bed, looped by the game with a crossfade
ffmpeg -y -loglevel error -ss 0.4 -to 9.1 -i "$CHASE" -af "afade=t=in:d=0.15,afade=t=out:st=8.4:d=0.3" -ac 2 -b:a 112k $OUT/chase.mp3
# knock: the seven knocks plus their tail
ffmpeg -y -loglevel error -ss 0 -to 1.6 -i "$KNOCK" -af "afade=t=out:st=1.4:d=0.2" -ac 2 -b:a 128k $OUT/knock.mp3
# notice: a short sting from the long file, played when it first sees you
ffmpeg -y -loglevel error -ss 63.2 -to 65.2 -i "$LONG" -af "afade=t=in:d=0.01,afade=t=out:st=1.7:d=0.3" -ac 2 -b:a 112k $OUT/notice.mp3
