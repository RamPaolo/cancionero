# junta los dos lotes de canto sintético
import numpy as np, json
W=[];M=[];o=0
for k in 'ab':
    try: w=np.load(f'/home/claude/ear/prep/canto_{k}.npy'); m=json.load(open(f'/home/claude/ear/prep/canto_{k}.json'))
    except FileNotFoundError: print('falta',k); continue
    W.append(w); M+=[{**x,'o':x['o']+o} for x in m]; o+=len(w)
np.save('/home/claude/ear/prep/canto.npy',np.concatenate(W)); json.dump(M,open('/home/claude/ear/prep/canto.json','w')); print(len(M),'renglones',round(o/16000/3600,2),'h',len({(x['s'],x['l']) for x in M}),'distintos')
