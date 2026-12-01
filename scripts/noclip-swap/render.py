#!/usr/bin/env python3
"""Deterministic offline render: steps the animation clock frame-by-frame in headless Chromium (WebGL2 via
SwiftShader), pipes raw frames to ffmpeg. No screen recording, so nothing can drop or stutter.
usage: render.py out.mp4 [--w 1920 --h 1080 --fps 60] [--frames a:b] [--png-dir dir --png-every N]"""
import argparse,base64,http.server,socketserver,subprocess,sys,threading,os,time
from playwright.sync_api import sync_playwright
ap=argparse.ArgumentParser();ap.add_argument('out');ap.add_argument('--w',type=int,default=1920);ap.add_argument('--h',type=int,default=1080)
ap.add_argument('--fps',type=int,default=60);ap.add_argument('--frames',default=None);ap.add_argument('--png-dir');ap.add_argument('--png-every',type=int,default=0)
ap.add_argument('--only-png',action='store_true');ap.add_argument('--frame-list',default=None)
a=ap.parse_args()
root=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*x,**k):super().__init__(*x,directory=root,**k)
    def log_message(s,*x):pass
srv=socketserver.TCPServer(('127.0.0.1',0),H);port=srv.server_address[1];threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist","--disable-gpu-vsync"])
    pg=b.new_page(viewport={'width':a.w,'height':a.h});pg.on('console',lambda m:print('[page]',m.text,file=sys.stderr) if m.type in('error','warning') else None)
    pg.goto(f'http://127.0.0.1:{port}/scripts/noclip-swap/index.html?w={a.w}&h={a.h}')
    pg.wait_for_function('window.ready===true||window.initError',timeout=600000)
    err=pg.evaluate('window.initError')
    if err:print(err);sys.exit(1)
    total=pg.evaluate('window.FRAMES');lo,hi=0,total
    if a.frames:lo,hi=[int(x) for x in a.frames.split(':')]
    print('frames',total,'rendering',lo,hi,pg.evaluate('window.info'),flush=True)
    ff=None
    if not a.only_png:
        if a.out.endswith('.mkv'):
            ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',f'{a.w}x{a.h}','-r',str(a.fps),'-i','-','-vf','vflip','-c:v','ffv1','-level','3','-pix_fmt','bgr0',a.out],stdin=subprocess.PIPE)
        else:
          ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgba','-s',f'{a.w}x{a.h}','-r',str(a.fps),'-i','-',
          '-vf','vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','slow','-crf','14','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',a.out],stdin=subprocess.PIPE)
    if a.png_dir:os.makedirs(a.png_dir,exist_ok=True)
    t0=time.time()
    idxs=[int(x) for x in a.frame_list.split(',')] if a.frame_list else list(range(lo,hi))
    for i in idxs:
        pg.evaluate(f'window.renderFrame({i})');raw=base64.b64decode(pg.evaluate('window.getFrameB64()'))
        if ff:ff.stdin.write(raw)
        if a.png_dir and (a.only_png or (a.png_every and i%a.png_every==0)):
            from PIL import Image
            Image.frombytes('RGBA',(a.w,a.h),raw).transpose(Image.FLIP_TOP_BOTTOM).convert('RGB').save(f'{a.png_dir}/f{i:05d}.png')
        if (i-lo)%20==0:print(f'frame {i}/{hi} {(time.time()-t0)/(i-lo+1):.2f}s/frame',flush=True)
    print(f'done {hi-lo} frames, {(time.time()-t0)/max(1,hi-lo):.2f}s/frame avg',flush=True)
    if ff:ff.stdin.close();ff.wait()
    b.close()
