# Draws the bot profile picture. python3 tools/make_icon.py /tmp/icon.jpg preview/icon.png, then put the JPEG into src/icon.js as base64.
from PIL import Image, ImageDraw
import sys
S=4; W=640*S
img=Image.new("RGB",(W,W),(0x27,0x43,0xE3)); d=ImageDraw.Draw(img)
white=(255,255,255); soft=(0xC9,0xD2,0xFA)
c=W//2
# waveform (voice note) on the left
bars=[0.28,0.55,0.85,0.55,0.38]
bw=26*S; gap=20*S; x=c-226*S
for h in bars:
    hh=int(h*200*S); d.rounded_rectangle([x,c-hh//2,x+bw,c+hh//2],radius=bw//2,fill=white); x+=bw+gap
# arrow
ax=x+6*S; d.polygon([(ax,c-26*S),(ax+40*S,c),(ax,c+26*S)],fill=soft)
# text lines on the right
lx=ax+70*S; lens=[180,150,180,110]; lh=24*S; lg=24*S
y=c-(len(lens)*lh+(len(lens)-1)*lg)//2
for L in lens:
    d.rounded_rectangle([lx,y,lx+L*S*0.82,y+lh],radius=lh//2,fill=white); y+=lh+lg
img=img.resize((640,640),Image.LANCZOS)
img.save(sys.argv[1],"JPEG",quality=90,optimize=True)
img.resize((512,512),Image.LANCZOS).save(sys.argv[2],"PNG",optimize=True)
