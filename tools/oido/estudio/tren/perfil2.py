import sys, time, torch
sys.path[:0] = ['/home/claude/ear/tren']
from net import *
torch.set_num_threads(2)
class Id(torch.nn.Module):
    def forward(s, x): return x
def quita(mod):
    for k, c in list(mod.named_children()):
        if type(c).__name__ in ('Balancer', 'Whiten'): setattr(mod, k, Id())
        else: quita(c)
def prueba(m, tag, B=16, T=1000, frz=False, bf=True):
    X = torch.randn(B, T, 80); xl = torch.full((B,), T); tg = torch.randint(2, 36, (B, 80)); t = time.time()
    for k in range(2):
        with torch.autocast('cpu', dtype=torch.bfloat16, enabled=bf):
            if frz:
                with torch.no_grad(): x, l1 = m.encoder_embed(X, xl)
            else: x, l1 = m.encoder_embed(X, xl)
            mk = make_pad_mask(l1, x.shape[1]); y, yl = m.encoder(x.permute(1, 0, 2), l1, mk); lg = m.ctc(y.permute(1, 0, 2))
        l = torch.nn.functional.ctc_loss(lg.float().log_softmax(-1).transpose(0, 1), tg, yl, torch.full((B,), 80)); m.zero_grad(); l.backward()
    print(tag, 'x', round(2 * B * T / 100 / (time.time() - t), 1), flush=True)
m = Oido(drop=0.05); m.load('/home/claude/ear/mod/bb0.safetensors'); quita(m); m.train()
prueba(m, 'todo bf16'); prueba(m, 'embed congelado', frz=True); prueba(m, 'todo fp32', bf=False); prueba(m, 'embed congelado fp32', frz=True, bf=False)
m2 = Oido(drop=0.05); m2.load('/home/claude/ear/mod/bb0.safetensors'); quita(m2); m2.train(); m2 = m2.to(memory_format=torch.channels_last); prueba(m2, 'channels_last')
