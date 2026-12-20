import sys, json, numpy as np, torch, soundfile as sf
from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
M='jonatasgrosman/wav2vec2-large-xlsr-53-spanish'
pr=Wav2Vec2Processor.from_pretrained(M); m=Wav2Vec2ForCTC.from_pretrained(M, use_safetensors=False if False else None).eval(); torch.set_num_threads(2)
json.dump(pr.tokenizer.get_vocab(), open('w2v_vocab.json','w'))
for f in sys.argv[1:]:
    x=sf.read(f'sep/{f}_voz.wav',dtype='float32')[0]; out=[]
    # por trozos de 20 s con 2 s de margen
    S=16000; H=20*S; P=2*S; i=0
    while i<len(x):
        a=max(0,i-P); b=min(len(x),i+H+P); z=x[a:b]; z=(z-z.mean())/(z.std()+1e-7)
        with torch.no_grad(): L=m(torch.tensor(z)[None]).logits[0].log_softmax(-1).numpy()
        k0=round((i-a)/320); k1=k0+round((min(len(x),i+H)-i)/320); out.append(L[k0:k1]); i+=H
    L=np.concatenate(out); np.save(f'w2v_{f}_voz.npy',L); print(f,L.shape,len(x)/S,flush=True)
