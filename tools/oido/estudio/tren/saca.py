# Probabilidades de los 36 sonidos por cuadro (40 ms) para cada grabación, en vivo por trozos (igual que en el celular)
import sys, os, numpy as np, torch, soundfile as sf
sys.path[:0] = ['/home/claude/ear/tren']
from net import *; from rasgos import fbank
def saca(m, names, out, gain=1.0):
    os.makedirs(out, exist_ok=True); m.eval()
    for f in names:
        x, _ = sf.read(f'/home/claude/ear/{f}.wav', dtype='float32'); x = np.concatenate([x * gain, np.zeros(8000, np.float32)]); F = fbank(torch.tensor(x)[None])
        with torch.no_grad(): lg, yl = m(F, torch.tensor([F.shape[1]])); p = lg[0].softmax(-1).float().numpy(); h = torch.sigmoid(m.hay[0]).float().numpy()
        p.astype(np.float32).tofile(f'{out}/{f.replace("/", "_")}.f32'); h.astype(np.float32).tofile(f'{out}/{f.replace("/", "_")}.voz.f32')
    return
if __name__ == '__main__':
    torch.set_num_threads(int(os.environ.get("HILOS", "2"))); m = Oido(); print(m.load(sys.argv[1])); saca(m, sys.argv[3:] or ['mp', 'vf1', 'vf2', 'nh', 'nhA', 'vaA'], sys.argv[2])
