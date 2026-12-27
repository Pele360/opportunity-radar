import sys,random,pickle,numpy as np
from gen import *
seed,n=int(sys.argv[1]),int(sys.argv[2]); r=random.Random(seed); g=np.random.default_rng(seed); out=[]
fonts=ho if sys.argv[3]=='ho' else tr
while len(out)<n:
    try: im,l=line(r,fonts); a=degrade(im,r,g)
    except Exception as e: err=e; continue
    if a.shape[1]<=1400: out.append(((a*100).astype(np.int8),l))
pickle.dump(out,open(f'pool_{sys.argv[3]}_{seed}.pkl','wb'))
