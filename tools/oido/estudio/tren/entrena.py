# Adapta el oído de la voz: que entienda los sonidos de la letra aunque la guitarra suene mucho más fuerte que la voz
import sys, os, time, json, math, threading, queue, numpy as np, torch, argparse
sys.path[:0] = ['/home/claude/ear/tren']
from net import *; from rasgos import fbank; from mezcla import Mezcla; from saca import saca
A = argparse.ArgumentParser(); A.add_argument('--ini', default='/home/claude/ear/mod/bb0.safetensors'); A.add_argument('--out'); A.add_argument('--mios', default='vf1,vf2,vaA'); A.add_argument('--guits', default='vf1,vf2')
A.add_argument('--min', type=float, default=60); A.add_argument('--lr', type=float, default=2e-4); A.add_argument('--B', type=int, default=16); A.add_argument('--seg', type=float, default=10); A.add_argument('--emb', type=int, default=1); A.add_argument('--seed', type=int, default=1); A.add_argument('--warm', type=int, default=40); A.add_argument('--sigue', type=int, default=0)
a = A.parse_args(); torch.set_num_threads(2); torch.manual_seed(a.seed)
class Id(torch.nn.Module):
    def forward(s, x): return x
def quita(mod):
    for k, c in list(mod.named_children()):
        if type(c).__name__ in ('Balancer', 'Whiten'): setattr(mod, k, Id())
        else: quita(c)
from safetensors.torch import save_file
m = Oido(drop=0.05); print('faltan', m.load(a.ini), flush=True); quita(m); m.train()
if not a.emb:
    for p in m.encoder_embed.parameters(): p.requires_grad_(False)
hd = [p for n, p in m.named_parameters() if n.startswith(('ctc', 'voz')) and p.requires_grad]; bo = [p for n, p in m.named_parameters() if not n.startswith(('ctc', 'voz')) and p.requires_grad]
opt = torch.optim.AdamW([{'params': bo, 'k': 1.0}, {'params': hd, 'k': 4.0}], lr=a.lr, betas=(0.9, 0.98), weight_decay=1e-4)
ema = {k: v.detach().clone() for k, v in m.state_dict().items() if v.dtype.is_floating_point}
mz = Mezcla([x for x in a.mios.split(',') if x], [x for x in a.guits.split(',') if x], a.seed); Q = queue.Queue(6); n = int(a.seg * 16000)
def prod():
    while True:
        X, T, H = [], [], []
        for _ in range(a.B): x, ph, hay = mz.ejemplo(n); X.append(x); T.append([J.get(q, q) for q in ph]); H.append(hay)
        Q.put((np.stack(X), T, np.stack(H)))
threading.Thread(target=prod, daemon=True).start()
J = {35: 22, 33: 34}          # en el Perú suenan igual: z/ce/ci = s, ll = y (fonemas.js: IGUAL)
TRUE = {f: [J.get(p, p) for g in s for p in g['ph']] for f, s in json.load(open('/home/claude/ear/prep/mio.json')).items()}
def ed(x, y):
    D = np.arange(len(y) + 1)
    for i, c in enumerate(x, 1):
        N = np.empty_like(D); N[0] = i; s = D[:-1] + (np.array(y) != c)
        N[1:] = np.minimum(s, D[1:] + 1)
        for j in range(1, len(N)): N[j] = min(N[j], N[j - 1] + 1)
        D = N
    return D[-1]
def prueba():
    st = {k: v.clone() for k, v in m.state_dict().items()}; m.load_state_dict({**st, **ema}); m.eval(); r = []
    saca(m, ['mp', 'vf1', 'vf2', 'nh', 'nhA', 'vaA'], a.out + '_ph')
    for f in ('mp', 'nh', 'vf1', 'vf2', 'nhA', 'vaA'):
        p = np.fromfile(f'{a.out}_ph/{f}.f32', np.float32).reshape(-1, 36).argmax(1); p = np.array([J.get(int(c), int(c)) for c in p]); h = [int(c) for j, c in enumerate(p) if c and (j == 0 or p[j - 1] != c)]; r.append(f'{f} {100 * ed(h, TRUE[f]) / len(TRUE[f]):.0f}% ({len(h)}/{len(TRUE[f])})')
    save_file({k: v.clone().contiguous() for k, v in m.state_dict().items()}, a.out + '.safetensors'); m.load_state_dict(st); m.train(); return ' | '.join(r)
t0 = time.time(); k = 0; acc = 0.0; av = 0.0; na = 0; tl = t0; tot = a.min * 60; nxt = 0; ya = 0.0
CK = a.out + '.ck.pt'
def guarda():
    torch.save({'m': m.state_dict(), 'ema': ema, 'opt': opt.state_dict(), 'k': k, 'ya': time.time() - t0}, CK + '.tmp'); os.replace(CK + '.tmp', CK)
if a.sigue and os.path.exists(CK):          # sigue un entrenamiento propio que quedó a medias
    c = torch.load(CK, map_location='cpu', weights_only=True); m.load_state_dict(c['m']); ema = c['ema']; opt.load_state_dict(c['opt']); k = c['k']; ya = c['ya']; print('sigue desde el paso', k, round(ya / 60, 1), 'min', flush=True)
if not k: print('error de sonidos al empezar:', prueba(), flush=True)
t0 = time.time() - ya; nxt = ya / 60; uck = time.time()
while time.time() - t0 < tot:
    X, T, H = Q.get(); el = (time.time() - t0) / tot; lr = a.lr * min(1, (k + 1) / a.warm) * (0.5 * (1 + math.cos(math.pi * min(1, el))) * 0.95 + 0.05)
    for g in opt.param_groups: g['lr'] = lr * g['k']
    F = fbank(torch.from_numpy(X)); xl = torch.full((len(X),), F.shape[1])
    with torch.autocast('cpu', dtype=torch.bfloat16):
        if a.emb: h, l1 = m.encoder_embed(F, xl)
        else:
            with torch.no_grad(): h, l1 = m.encoder_embed(F, xl)
        y, yl = m.encoder(h.permute(1, 0, 2), l1, make_pad_mask(l1, h.shape[1])); y = y.permute(1, 0, 2); lg = m.ctc(y); vz = m.voz(y)[..., 0]
    tl_ = torch.tensor([len(t) for t in T]); tg = torch.tensor([p for t in T for p in t], dtype=torch.long)
    L = torch.nn.functional.ctc_loss(lg.float().log_softmax(-1).transpose(0, 1), tg, yl, tl_, reduction='none', zero_infinity=True); L = (L / tl_.clamp_min(20)).mean(); nv = min(vz.shape[1], H.shape[1]); Lv = torch.nn.functional.binary_cross_entropy_with_logits(vz[:, :nv].float(), torch.from_numpy(H[:, :nv])); av += float(Lv.detach()); L = L + 0.4 * Lv
    opt.zero_grad(); L.backward(); gn = torch.nn.utils.clip_grad_norm_([p for p in m.parameters() if p.requires_grad], 5.0); opt.step(); k += 1
    d = min(0.995, (k + 1) / (k + 12))
    with torch.no_grad():
        for q, v in m.state_dict().items():
            if q in ema: ema[q].mul_(d).add_(v, alpha=1 - d)
    acc += float(L.detach()); na += 1
    if time.time() - uck > 240: guarda(); uck = time.time()
    if k % 20 == 0: print(f'{k} {(time.time() - t0) / 60:.1f} min costo {acc / na:.3f} voz {av / na:.3f} grad {float(gn):.2f} lr {lr:.1e} {a.B * a.seg * 20 / (time.time() - tl):.1f}x cola {Q.qsize()}', flush=True); acc = av = na = 0; tl = time.time()
    if (time.time() - t0) / 60 >= nxt + 12: nxt = (time.time() - t0) / 60; print('  → error de sonidos:', prueba(), flush=True); tl = time.time()
guarda(); print('FIN', k, 'pasos; error de sonidos:', prueba(), flush=True)
