// Generated from a tone. No recording or model files are needed.
import { execFileSync } from 'node:child_process'
export function makeVideo(video) {
  execFileSync('ffmpeg', [
    '-nostdin',
    '-v',
    'error',
    '-f',
    'lavfi',
    '-i',
    'aevalsrc=0.72*sin(2*PI*165*t+8*sin(8*t))*abs(sin(3*t)*sin(13*t+0.2)*cos(2.1*t))*lt(mod(t\\,3)\\,2.7):s=24000:d=21',
    '-filter_complex',
    '[0:a]showwavespic=s=864x248:colors=0x57ebd7:scale=sqrt:draw=full,format=rgb24,lutrgb=r=val+6:g=val+17:b=val+29,pad=960:540:48:146:color=0x06111d,drawgrid=w=48:h=48:t=1:c=0x62ccff@0.085,format=yuv420p,tpad=stop_mode=clone:stop_duration=21,fps=10[v]',
    '-map',
    '[v]',
    '-map',
    '0:a',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '21',
    '-c:a',
    'aac',
    '-t',
    '21',
    '-movflags',
    '+faststart',
    video,
  ])
}
