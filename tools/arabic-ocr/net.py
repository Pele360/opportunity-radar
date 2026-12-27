import torch,torch.nn as nn
from gen import CH
def ds(i,o,s=1): return nn.Sequential(nn.Conv2d(i,i,3,s,1,groups=i,bias=False),nn.BatchNorm2d(i),nn.Conv2d(i,o,1,bias=False),nn.BatchNorm2d(o),nn.ReLU())
class R(nn.Module):
    def __init__(s,c,d):
        super().__init__(); s.f=nn.Sequential(nn.Conv1d(c,c,5,padding=2*d,dilation=d,groups=c,bias=False),nn.BatchNorm1d(c),nn.Conv1d(c,c,1,bias=False),nn.BatchNorm1d(c)); s.a=nn.ReLU()
    def forward(s,x): return s.a(x+s.f(x))
class Net(nn.Module):
    def __init__(s,c=144):
        super().__init__()
        s.f=nn.Sequential(nn.Conv2d(1,16,5,2,2,bias=False),nn.BatchNorm2d(16),nn.ReLU(),ds(16,40,(2,1)),ds(40,56),ds(56,72,(2,1)),ds(72,72))
        s.p=nn.Sequential(nn.Conv1d(72*4,c,1,bias=False),nn.BatchNorm1d(c),nn.ReLU())
        s.t=nn.Sequential(*[R(c,d) for d in (1,2,4,1,2,4)]); s.o=nn.Conv1d(c,len(CH)+1,1)
    def forward(s,x): return s.o(s.t(s.p(s.f(x).flatten(1,2))))
