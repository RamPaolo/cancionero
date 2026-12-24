# Oraciones y avisos hablados entre canciones (sin guitarra, o con un arpegio suave): la app NO debería irse a otra canción
import io, wave, json, numpy as np, scipy.signal as ss, soundfile as sf, sys
sys.path[:0]=['/home/claude/ear/tren','/home/claude/ear']
from piper import PiperVoice
from mezcla import sala
T=["Gloria a Dios, aleluya, gracias Señor. Te alabamos, te bendecimos, te damos gracias por este día. Bendito seas Señor, gloria a ti Señor Jesús. Cristo vive, Cristo vive hermanos. Amén, amén.",
"Hermanos, vamos a ponernos de pie para cantar. Levantemos las manos al Señor y alabémoslo con todo el corazón. Que nadie se quede sentado. El Señor está aquí, está en medio de nosotros.",
"Ven Espíritu Santo, llena los corazones de tus fieles y enciende en ellos el fuego de tu amor. Envía Señor tu Espíritu y serán creados, y renovarás la faz de la tierra.",
"Padre nuestro que estás en el cielo, santificado sea tu nombre, venga a nosotros tu reino, hágase tu voluntad en la tierra como en el cielo. Danos hoy nuestro pan de cada día.",
"Bueno, la próxima canción la vamos a hacer en mi menor. Mamá, tú entras con el bombo en la segunda vuelta. Diego, tú tocas los números del uno al cinco. ¿Listos? Uno, dos, tres.",
"Señor, te pedimos por los enfermos de nuestra comunidad, por las familias, por los jóvenes. Derrama tu sanación, derrama tu amor. Sana Señor, libera Señor, transforma Señor nuestros corazones.",
"Les recordamos que el próximo sábado tenemos el retiro en la parroquia, a las seis de la tarde. Traigan su biblia y un plato para compartir. Dios los bendiga a todos y que la Virgen los cubra con su manto."]
V=['es_MX-ald-medium','es_ES-davefx-medium','es_ES-sharvard-medium','es_MX-claude-high','es_AR-daniela-high']; rng=np.random.default_rng(3); P={}; TR={}
for k in range(5):
    y=[]
    for j in range(5):
        v=V[(k+j)%5]
        if v not in P: P[v]=PiperVoice.load(('tts_prueba/' if 'daniela' in v else 'tts/')+v+'.onnx')
        b=io.BytesIO()
        with wave.open(b,'wb') as w: P[v].synthesize_wav(T[(k*2+j)%7],w)
        b.seek(0)
        with wave.open(b) as r: sr=r.getframerate(); x=np.frombuffer(r.readframes(r.getnframes()),np.int16)/32768.
        x=ss.resample_poly(x,48000//np.gcd(48000,sr),sr//np.gcd(48000,sr)); y+=[x*rng.uniform(.4,1),np.zeros(int(48000*rng.uniform(.3,1.5)))]
    y=np.concatenate(y).astype(np.float32); y=y/np.abs(y).max()*.5+rng.normal(0,.0015,len(y)); 
    sf.write(f'habla/h{k}_48.wav',y.astype(np.float32),48000,subtype='PCM_16'); TR[f'h{k}']={'song':'s07','segs':[],'dur':len(y)/48000}; print(k,round(len(y)/48000),'s')
AC=np.load('/home/claude/ear/prep/acomp.npy',mmap_mode='r')
for k in range(5):                                      # g: lo mismo con una guitarra suave debajo
    x,sr=sf.read(f'habla/h{k}_48.wav',dtype='float32'); n16=len(x)//3+2; a=int(rng.integers(0,len(AC)-n16)); g=ss.resample_poly(AC[a:a+n16].astype(np.float32)/32768,3,1)[:len(x)]; g=np.pad(g,(0,len(x)-len(g))); e=np.sqrt((x**2).mean()); g=g/(np.sqrt((g**2).mean())+1e-9)*e*10**(rng.uniform(-10,-3)/20)
    sf.write(f'habla/g{k}_48.wav',np.clip(x+g,-1,1).astype(np.float32),48000,subtype='PCM_16'); TR[f'g{k}']={'song':'s07','segs':[],'dur':len(x)/48000}
json.dump(TR,open('habla/truth.json','w'))
