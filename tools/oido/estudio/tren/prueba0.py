import sys, time, numpy as np, soundfile as sf, torch
sys.path[:0] = ['/home/claude/ear/tren', '/home/claude/ear']
from net import *; from enc import fbank
torch.set_num_threads(2)
m = Oido(); print('faltan', m.load('/home/claude/ear/mod/bb0.safetensors')); m.eval()
W = load_file('/home/claude/ear/mod/bb0.safetensors')
x, _ = sf.read('/home/claude/ear/vaA.wav', dtype='float32'); F = torch.tensor(fbank(x))[None]
with torch.no_grad():
    t = time.time(); y, yl = m.enc(F, torch.tensor([F.shape[1]])); print(y.shape, yl, 'seg', round(time.time() - t, 2))
    E = y[0] @ W['joiner.encoder_proj.weight'].T + W['joiner.encoder_proj.bias']
R = np.load('/home/claude/ear/enc/vaA.bb0.npz')['E']; n = min(len(E), len(R)); a = E[:n].numpy(); b = R[:n]
for sh in (-1, 0, 1):
    i = slice(5, n - 5); q = a[5 + sh:n - 5 + sh]; print('corrimiento', sh, 'corr', np.corrcoef(q.ravel(), b[i].ravel())[0, 1].round(4))
m.train(); p = [q for q in m.parameters()]; opt = torch.optim.AdamW(p, 1e-5)
from zipformer import Zipformer2
for dt in (None, torch.bfloat16):
    X = torch.randn(16, 800, 80) ; xl = torch.full((16,), 800); tg = torch.randint(2, 36, (16, 60)); t = time.time()
    for k in range(2):
        with torch.autocast('cpu', dtype=torch.bfloat16, enabled=dt is not None): lg, yl = m(X, xl)
        l = torch.nn.functional.ctc_loss(lg.float().log_softmax(-1).transpose(0, 1), tg, yl, torch.full((16,), 60)); opt.zero_grad(); l.backward(); opt.step()
    print(dt, 'audio/seg', round(2 * 16 * 8 / (time.time() - t), 1), 'x tiempo real')
