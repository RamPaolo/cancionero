# sustituto mínimo de icefall.utils (solo lo que usan zipformer.py, scaling.py y net.py)
import torch
def torch_autocast(device_type='cpu', **kw): return torch.autocast(device_type=device_type, **kw)
def make_pad_mask(lengths, max_len=0):
    """[N] → [N, T] con True en lo que es relleno"""
    n = max(int(max_len), int(lengths.max())); return torch.arange(n, device=lengths.device).expand(len(lengths), n) >= lengths.unsqueeze(-1)
