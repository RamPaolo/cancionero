import torch,soundfile as sf,numpy as np,sys,time
from demucs.pretrained import get_model
from demucs.apply import apply_model
import torchaudio.functional as F
m=get_model('htdemucs'); m.eval(); torch.set_num_threads(2)
for f in sys.argv[1:]:
    t=time.time(); x,sr=sf.read(f+'_48.wav',dtype='float32'); x=torch.tensor(x)[None]
    x=F.resample(x,sr,44100).repeat(2,1); ref=x.mean(0); x=(x-ref.mean())/ref.std()
    with torch.no_grad(): s=apply_model(m,x[None],split=True,overlap=0.25,shifts=0)[0]
    s=s*ref.std()+ref.mean(); v=s[m.sources.index('vocals')].mean(0); r=(s.sum(0)-s[m.sources.index('vocals')]).mean(0)
    for n,y in (('voz',v),('resto',r)): sf.write(f'sep/{f}_{n}.wav',F.resample(y[None],44100,16000)[0].numpy(),16000)
    print(f,round(time.time()-t,1),'voz dB',round(20*np.log10(float(v.pow(2).mean().sqrt())),1),'resto dB',round(20*np.log10(float(r.pow(2).mean().sqrt())),1),flush=True)
