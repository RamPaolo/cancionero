import numpy as np,json
V=json.load(open('w2v_vocab.json')); blank=V['<pad>'] if '<pad>' in V else V['[PAD]']; SEP=V['|']
S={
'mp':('s16', [(0, 'mi dios está vivo él no está muerto'), (1, 'mi dios está vivo en mi corazón'), (2, 'mi dios está vivo ha resucitado'), (3, 'lo siento en las manos'), (4, 'lo siento en los pies'), (5, 'lo siento en mi alma'), (6, 'lo siento en todo mi ser'), (8, 'oh oh oh'), (9, 'hay que nacer del agua'), (10, 'oh oh oh'), (11, 'hay que nacer del espíritu de dios'), (13, 'oh oh oh'), (14, 'hay que nacer del agua')]),
'vf1':('s15', [(1, 'viva la fe viva la esperanza viva el amor'), (2, 'viva la fe viva la esperanza viva el amor'), (3, 'viva la fe viva la esperanza viva el amor'), (4, 'que viva cristo que viva cristo que viva el rey'), (6, 'que viva cristo que viva que viva cristo'), (7, 'que viva que viva cristo que viva el rey')]),
'vf2':('s15', [(10, 'mira lo que hizo en mi jesús'), (11, 'mira lo que hizo en mi jesús'), (12, 'me levantó y me liberó'), (13, 'mira lo que hizo en mi jesús'), (15, 'caminando por la senda voy'), (16, 'caminando por la senda voy'), (17, 'de prueba en prueba victoria tras victoria'), (18, 'caminando por la senda voy')]),
'nh':('s07', [(0, 'no hay dios tan grande como tú'), (1, 'no lo hay no lo hay'), (0, 'no hay dios tan grande como tú'), (1, 'no lo hay no lo hay'), (2, 'no hay dios que haga maravillas'), (3, 'como las que haces tú'), (2, 'no hay dios que haga maravillas'), (3, 'como las que haces tú'), (5, 'no es con espadas no es con ejércitos'), (6, 'es con tu santo espíritu'), (5, 'no es con espadas no es con ejércitos'), (6, 'es con tu santo espíritu'), (8, 'y esas almas se salvarán'), (9, 'y esas almas se salvarán')]),
'nhA':('s07', [(0, 'no hay dios tan grande como tú'), (1, 'no lo hay no lo hay'), (0, 'no hay dios tan grande como tú'), (1, 'no lo hay no lo hay'), (2, 'no hay dios que haga maravillas'), (3, 'como las que haces tú aleluya'), (2, 'no hay dios que haga maravillas'), (3, 'como las que haces tú')]),
'vaA':('s10', [(0, 'valiente valiente seré'), (1, 'no me importa el camino de la muerte'), (0, 'valiente valiente seré'), (1, 'no me importa el camino de la muerte'), (2, 'porque porque el reino de los cielos'), (3, 'porque el reino de los cielos'), (4, 'lo arrebatan los valientes'), (2, 'porque el reino de los cielos'), (3, 'porque el reino de los cielos'), (4, 'lo arrebatan los valientes'), (6, 'señor jesús tú eres mi vida'), (7, 'señor jesús tú eres mi amor'), (9, 'salvaste mi alma perdida'), (10, 'por eso te alabo con el corazón'), (11, 'salvaste mi alma perdida'), (12, 'por eso te alabo con el corazón'), (13, 'con el corazón con el corazón'), (14, 'con el corazón con el corazón')]),
'va':('s10', [(0, 'valiente valiente seré'), (1, 'no me importa el camino de la muerte'), (0, 'valiente valiente seré'), (1, 'no me importa el camino de la muerte'), (2, 'porque el reino de los cielos'), (3, 'porque el reino de los cielos'), (4, 'lo arrebatan los valientes'), (2, 'porque el reino de los cielos'), (3, 'porque el reino de los cielos'), (4, 'lo arrebatan los valientes'), (6, 'señor jesús tú eres mi vida'), (7, 'señor jesús tú eres mi amor'), (9, 'salvaste mi alma perdida'), (10, 'por eso te alabo con el corazón'), (11, 'salvaste mi alma perdida'), (12, 'por eso te alabo con el corazón'), (13, 'con el corazón con el corazón')]),
'nv':('s07', [(0, 'no hay dios tan grande como tú'), (1, 'no lo hay no lo hay'), (0, 'no hay dios tan grande como tú'), (1, 'no lo hay no lo hay'), (2, 'no hay dios que haga maravillas'), (3, 'como las que haces tú'), (2, 'no hay dios que haga maravillas'), (3, 'como las que haces tú'), (5, 'no es con espadas no es con ejércitos'), (6, 'más con tu santo espíritu'), (5, 'no es con espadas no es con ejércitos'), (6, 'más con tu santo espíritu'), ('s09:0', 'somos soldados de cristo jesús'), ('s09:1', 'somos soldados de cristo jesús'), ('s09:0', 'somos soldados de cristo jesús'), ('s09:1', 'somos soldados de cristo jesús'), ('s09:3', 'no nos importa el mal'), ('s09:4', 'no nos importa el mal'), ('s09:5', 'solo queremos servirte señor'), ('s09:3', 'no nos importa el mal'), ('s09:4', 'no nos importa el mal'), ('s09:5', 'solo queremos servirte señor')]),
}
def align(L,segs,star=-2.2):
    # estados: para cada segmento: [estrella opcional] + letras con blank CTC
    T=len(L); toks=[];own=[]
    for k,(li,tx) in enumerate(segs):
        toks.append(-1); own.append((k,-1))     # estrella (algo que no es esta letra)
        for wi,w in enumerate(tx.split()):
            for c in w: toks.append(V.get(c,V.get({'ñ':'n'}.get(c,c)))); own.append((k,wi))
            toks.append(SEP); own.append((k,wi))
    toks.append(-1); own.append((len(segs),-1))
    n=len(toks); st=2*n+1                       # blank entre letras
    D=np.full((st,),-1e9); BP=np.zeros((T,st),np.int8)
    best=L.max(1)
    def em(t):
        e=np.empty(st); e[0::2]=L[t,blank]
        for i,k in enumerate(toks): e[2*i+1]=best[t]+star if k==-1 else L[t,k]
        return e
    TK=np.array(toks)
    idx=np.where(TK>=0)[0]; si=np.where(TK<0)[0]
    e=np.empty(st)
    for t in range(T):
        e[0::2]=L[t,blank]; e[2*idx+1]=L[t,TK[idx]]; e[2*si+1]=best[t]+star
        if t==0:
            N=np.full(st,-1e9); N[0]=e[0];N[1]=e[1];N[2]=e[2];N[3]=e[3]; D=N; continue
        a=D; b=np.concatenate([[-1e9],D[:-1]]); c=np.concatenate([[-1e9,-1e9],D[:-2]])
        # saltar el blank solo entre letras distintas
        ok=np.zeros(st,bool); 
        for i in range(1,n): ok[2*i+1]=toks[i]!=toks[i-1]
        c=np.where(ok,c,-1e9); 
        M=np.stack([a,b,c]); k=M.argmax(0); D=M[k,np.arange(st)]+e; BP[t]=k
    s=st-1 if D[st-1]>D[st-2] else st-2; path=np.zeros(T,int)
    for t in range(T-1,-1,-1): path[t]=s; s=int(s)-(int(BP[t,s]) if t>0 else 0)
    return path,own,toks
if __name__=='__main__':
    import sys
    out={}
    for f,(sid,segs) in ((k,v) for k,v in S.items() if k in sys.argv[1:]):
        L=np.load(f'w2v_{f}_voz.npy'); path,own,toks=align(L,segs)
        seg=[{'line':li,'txt':tx,'s':None,'e':None,'sc':[],'w':{}} for li,tx in segs]
        for t,s in enumerate(path):
            if s%2==0: continue
            i=(s-1)//2
            if toks[i]<0: continue
            k,wi=own[i]; g=seg[k]; tt=t*0.02
            if g['s'] is None: g['s']=tt
            if toks[i]!=SEP: g['e']=tt+0.02; w=g['w'].setdefault(wi,[tt,tt]); w[1]=tt+0.02
            g['sc'].append(L[t,toks[i]])
        print('##',f,sid)
        for g in seg:
            g['score']=float(np.mean(g['sc'])); del g['sc']; ws=g['txt'].split()
            print(f"  L{str(g['line']):<6}{g['s']:6.2f}-{g['e']:6.2f} sc={g['score']:6.2f} "+' '.join(f"{ws[i]}[{a:.1f}]" for i,(a,b) in sorted(g['w'].items())))
        out[f]={'song':sid,'segs':seg}
    json.dump(out,open('truth_raw2.json','w'),ensure_ascii=False)
