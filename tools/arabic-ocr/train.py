import pickle,glob,random,time,sys,torch,numpy as np,torch.nn.functional as FN
from net import *; from gen import IX,CH,H
torch.set_num_threads(2); torch.manual_seed(0); random.seed(0)
def load(k): 
    o=[]
    for f in sorted(glob.glob(k)): o+=pickle.load(open(f,'rb'))
    return o
T=load('pool_tr_*.pkl'); V=load('pool_ho_*.pkl')[:600]; print(len(T),len(V),flush=True)
m=Net()
if len(sys.argv)>2: m.load_state_dict(torch.load(sys.argv[2]))
print(sum(p.numel() for p in m.parameters()))
EP=int(sys.argv[1]); BS=32
def batches(D,sh=True):
    I=list(range(len(D))); 
    if sh: random.shuffle(I)
    out=[]
    for k in range(0,len(I),BS*40):
        c=sorted(I[k:k+BS*40],key=lambda i:D[i][0].shape[1]); out+=[c[j:j+BS] for j in range(0,len(c),BS)]
    if sh: random.shuffle(out)
    return out
def col(D,b,aug=False):
    w=max(D[i][0].shape[1] for i in b); w=(w+1)//2*2; x=torch.zeros(len(b),1,H,w)
    for k,i in enumerate(b): a=D[i][0]; x[k,0,:,:a.shape[1]]=torch.from_numpy(a.astype(np.float32)/100)
    if aug: x=x*(0.8+.4*torch.rand(len(b),1,1,1))
    return x,[ (D[i][0].shape[1]+1)//2 for i in b],[D[i][1] for i in b]
def dec(o,n):
    s='';p=0
    for c in o[:,:n].argmax(0).tolist():
        if c and c!=p: s+=CH[c-1]
        p=c
    return ' '.join(s.split())
def ev():
    m.eval(); ok=0; nn_=nk=nx=0
    with torch.no_grad():
        for b in batches(V,False):
            x,n,l=col(V,b); o=m(x)
            for k in range(len(b)):
                h=dec(o[k],n[k]); ok+=h==l[k]; g=[t for t in l[k].split() if t not in'AL']; q=[t for t in h.split() if t not in 'AL']; nn_+=len(g)
                for t in g:
                    if t in q: q.remove(t); nk+=1
                nx+=len(q)
    m.train(); return f'lines {ok/len(V):.3f} numbers {nk/nn_:.4f} wrong {nx/nn_:.4f}'
opt=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=1e-2); st=EP*(len(T)//BS+1); sch=torch.optim.lr_scheduler.OneCycleLR(opt,4e-3,total_steps=st+5,pct_start=.1)
t=time.time(); it=0
for e in range(EP):
    for b in batches(T):
        x,n,l=col(T,b,True); o=m(x).log_softmax(1).permute(2,0,1); y=torch.tensor([IX[c] for s in l for c in s])
        L=FN.ctc_loss(o,y,torch.tensor(n),torch.tensor([len(s) for s in l]),zero_infinity=True); opt.zero_grad(); L.backward(); nn.utils.clip_grad_norm_(m.parameters(),2.); opt.step(); sch.step(); it+=1
        if it%200==0: print(it,st,round(L.item(),3),round(time.time()-t),flush=True)
    print('EPOCH',e,ev(),flush=True); torch.save(m.state_dict(),'net.pt')
