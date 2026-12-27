import torch,os
from net import *
m=Net(); m.load_state_dict(torch.load('net.pt')); m.eval()
d='../../doc-reader-actor/src/models'; os.makedirs(d,exist_ok=True)
torch.onnx.export(m,torch.zeros(1,1,32,400),d+'/arabic_numbers.onnx',input_names=['x'],output_names=['y'],dynamic_axes={'x':{3:'w'},'y':{2:'t'}},dynamo=False,opset_version=17)
import onnxruntime as o,numpy as np
s=o.InferenceSession(d+'/arabic_numbers.onnx'); x=np.random.rand(1,1,32,522).astype('f'); print(abs(s.run(None,{'x':x})[0]-m(torch.tensor(x)).detach().numpy()).max(), os.path.getsize(d+'/arabic_numbers.onnx'))
