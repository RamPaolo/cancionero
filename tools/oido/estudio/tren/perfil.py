import sys, time, torch
sys.path[:0] = ['/home/claude/ear/tren']
from net import *
torch.set_num_threads(2)
m = Oido(drop=0.05); m.load('/home/claude/ear/mod/bb0.safetensors')
class Id(torch.nn.Module):
    def forward(s, x): return x
def quita(mod):
    n = 0
    for k, c in list(mod.named_children()):
        if type(c).__name__ in ('Balancer', 'Whiten'): setattr(mod, k, Id()); n += 1
        else: n += quita(c)
    return n
def prueba(tag, B=16, T=800):
    X = torch.randn(B, T, 80); xl = torch.full((B,), T); tg = torch.randint(2, 36, (B, 60)); t = time.time()
    for k in range(2):
        with torch.autocast('cpu', dtype=torch.bfloat16): lg, yl = m(X, xl)
        l = torch.nn.functional.ctc_loss(lg.float().log_softmax(-1).transpose(0, 1), tg, yl, torch.full((B,), 60)); m.zero_grad(); l.backward()
    print(tag, 'x', round(2 * B * T / 100 / (time.time() - t), 1), flush=True)
m.train(); prueba('con balancers'); print('quitados', quita(m)); prueba('sin balancers'); prueba('T=1600', 8, 1600); prueba('B=32', 32, 800)
from torch.profiler import profile, ProfilerActivity
with profile(activities=[ProfilerActivity.CPU]) as p: prueba('perfil')
print(p.key_averages().table(sort_by='self_cpu_time_total', row_limit=22, max_name_column_width=45))
