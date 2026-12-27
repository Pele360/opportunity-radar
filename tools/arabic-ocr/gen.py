import json,random,io,os
import numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from fontTools.ttLib import TTFont
H=32
CH="٠١٢٣٤٥٦٧٨٩0123456789.,٫٬%٪/-:AL "   # A arabic word, L latin word
IX={c:i+1 for i,c in enumerate(CH)}
tr,ho=json.load(open('fonts.json'))
BAD=('nazli','titr','homa','AlManzomah','Shado','KacstTitleL','Nagham','Nastaliq','ae_Nada')
tr=[p for p in tr if not any(b in p for b in BAD)]; ho=[p for p in ho if 'Quran' not in p]
import glob
LAT=[p for p in glob.glob('/usr/share/fonts/truetype/liberation*/*.ttf')+glob.glob('/usr/share/fonts/truetype/dejavu/*.ttf') if 'Narrow' not in p][:24]
W=[w.strip().replace('_',' ').split(' ')[0] for w in open('words.txt',encoding='utf8')]
W=[w for w in W if 1<len(w)<12 and all('\u0621'<=c<='\u064a' for c in w)]+['و','في','من','إلى','على','ا','أو','عام','ريال','رقم','نسبة','٠'][:-1]*300
EN="the of and to in is for on with report board revenue company market bank SAR USD Inc Ltd ERP Excel Microsoft Oracle Q1 Annex Node data risk audit policy total net profit growth Cloud Services GRC ISO VAT IT HR A B C V VA OVA".split()
CM={};F={}
def cm(p):
    if p not in CM: CM[p]=set(TTFont(p,fontNumber=0).getBestCmap())
    return CM[p]
def font(p,s):
    if (p,s) not in F: F[p,s]=ImageFont.truetype(p,s)
    return F[p,s]
def number(r):
    e=r.random()<.72; D="٠١٢٣٤٥٦٧٨٩" if e else "0123456789"; dec,th,pc=("٫","٬","٪") if e else (".",",","%")
    if e and r.random()<.3: dec,th=(".",",") if r.random()<.5 else (",",",")
    if e and r.random()<.25: pc="%"
    d=lambda n:''.join(r.choice(D) for _ in range(n))
    k=r.random()
    if r.random()<.3:  # round amounts
        z=r.randint(1,2); s=d(r.randint(1,3)); j=th if r.random()<.75 else ''
        s+=''.join(j+(D[0]*3 if r.random()<.75 else r.choice(D)+D[0]*2) for _ in range(z)); k=.5 if r.random()<.1 else 1
        if r.random()<.25 : s=r.choice([d(1)+D[0],d(1)+D[0]*2,d(2)+D[0]*2])
    elif k<.08: s=''.join(r.choice(D[:2]*3+D) for _ in range(r.randint(1,3)))
    elif k<.4: s=d(r.choice([1,1,2,2,2,3,3,4,4,5,6,7,10]))
    elif k<.62: s=d(r.randint(1,3))+dec+d(r.randint(1,2))
    elif k<.76: s=d(r.randint(1,3))+''.join(th+d(3) for _ in range(r.randint(1,3)))
    elif k<.88: s=r.choice('/-').join([d(4),d(2),d(2)][::r.choice([1,-1])])
    elif k<.92: s=d(2)+':'+d(2)
    elif k<.97: s=('20' if not e else '٢٠')+d(2)
    else: s=('14' if not e else '١٤')+d(2)
    if k<.62 and r.random()<.35: s=pc+s if r.random()<.5 else s+pc
    return s
def line(r,fonts):
    fp=r.choice(fonts); s=r.randint(30,46); c=cm(fp); lf=r.choice(LAT); asc=70
    toks=[];n=r.randint(1,6); mode=r.random()
    for _ in range(n):
        k=r.random()
        if mode<.12: t='L' if k<.75 else 'N'
        elif mode<.2: t='N'
        else: t='A' if k<.55 else 'N' if k<.93 else 'L'
        toks.append(t)
    im=Image.new('L',(3000,170),255); d=ImageDraw.Draw(im); x=60; lab=[]
    sp=r.uniform(.2,.5)*s
    for t in toks:
        if t=='A': tx=r.choice(W); f=font(fp,s)
        elif t=='L': tx=r.choice(EN); f=font(lf,int(s*r.uniform(.7,.9)))
        else:
            tx=number(r)
            if r.random()<.0 : pass
            if all(ord(ch) in c for ch in tx): f=font(fp,s)
            else:
                if tx[0] in '0123456789%' and all(ch in '0123456789%.,/-:' for ch in tx): f=font(lf,int(s*r.uniform(.7,.9)))
                else:
                    tx=tx.replace('٫',',').replace('٬',',').replace('٪','%')
                    if not all(ord(ch) in c for ch in tx): tx=''.join(ch for ch in tx if ch in '٠١٢٣٤٥٦٧٨٩0123456789')
                    if not all(ord(ch) in c for ch in tx): tx=''.join(ch for ch in tx if ch in '٠١٢٣٤٥٦٧٨٩') or '٥'
                    f=font(fp,s)
        w=d.textlength(tx,font=f,direction='rtl' if t=='A' else 'ltr')
        if x+w>2900: break
        pre=''
        if r.random()<(.3 if t=='N' else .12):  # attached punctuation, unlabelled
            q=r.choice('.:()،،'); pf=font(fp,s) if ord(q) in c and (q=='،' or r.random()<.75) else font(lf,int(s*.8)); q=q if q!='،' or 0x60c in c else '.'; d.text((x,110),q,font=pf,fill=0,anchor='ls'); x+=d.textlength(q,font=pf)+r.uniform(0,.12)*s
        d.text((x,110),tx,font=f,fill=0,anchor='ls',direction='rtl' if t=='A' else 'ltr'); x+=w
        if r.random()<.15:
            q=r.choice('.:()،،'); pf=font(fp,s) if ord(q) in c and (q=='،' or r.random()<.75) else font(lf,int(s*.8)); q=q if q!='،' or 0x60c in c else '.'; x+=r.uniform(0,.12)*s; d.text((x,110),q,font=pf,fill=0,anchor='ls'); x+=d.textlength(q,font=pf)
        lab.append(tx if t=='N' else t); x+=sp*r.uniform(.85,1.25)
    a=np.asarray(im); ys,xs=np.where(a<128)
    if len(ys)<5: return line(r,fonts)
    y0,y1=ys.min(),ys.max()+1
    if y1-y0<.55*s:  # numbers only: Tesseract boxes are often taller
        pass
    j=lambda:r.uniform(0,.12)*(y1-y0)
    return im.crop((max(0,int(xs.min()-r.uniform(2,30))),max(0,int(y0-j())),int(xs.max()+r.uniform(3,30)),int(y1+j()))),' '.join(lab)
def degrade(im,r,g):
    im=im.convert('L')
    if r.random()<.35: im=im.rotate(r.uniform(-.8,.8),fillcolor=255,resample=3,expand=False)
    q=r.random()
    if q<.75:
        k=r.uniform(.33,1); w,h=im.size; im=im.resize((max(8,int(w*k)),max(12,int(h*k))),r.choice([1,2,3,4]))
        if r.random()<.6: im=im.filter(ImageFilter.GaussianBlur(r.uniform(.2,1.0)))
    if r.random()<.15: im=im.filter(r.choice([ImageFilter.MinFilter(3),ImageFilter.MaxFilter(3)])) if im.height>50 else im
    a=np.asarray(im).astype(np.float32); lo=r.uniform(0,110); hi=r.uniform(190,255); a=lo+a*(hi-lo)/255
    if r.random()<.6: a+=g.normal(0,r.uniform(1,16),a.shape)
    if r.random()<.15: a=np.where(a>(lo+hi)/2+r.uniform(-25,25),255,0)
    im=Image.fromarray(a.clip(0,255).astype(np.uint8))
    if r.random()<.4: b=io.BytesIO(); im.save(b,'JPEG',quality=r.randint(25,85)); im=Image.open(b)
    return prep(im)
def prep(im):
    im=im.convert('L'); w=max(16,round(im.width*H/im.height)); a=np.asarray(im.resize((w,H),Image.BILINEAR)).astype(np.float32)
    lo,hi=np.percentile(a,1),np.percentile(a,95); return ((hi-a)/max(hi-lo,20)).clip(-.2,1.2)
