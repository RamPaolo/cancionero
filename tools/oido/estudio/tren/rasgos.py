# Banco de filtros tipo Kaldi (80 bandas, 25/10 ms) en PyTorch, por lotes. Igual que kaldi-native-fbank (snip_edges=False)
import torch, math
def mel_bank(n=80, nfft=512, sr=16000, lo=20.0, hi=7600.0):
    m = lambda f: 1127.0 * math.log(1 + f / 700.0); L, H = m(lo), m(hi); d = (H - L) / (n + 1); B = torch.zeros(n, nfft // 2 + 1)
    for b in range(n):
        a, c, e = L + b * d, L + (b + 1) * d, L + (b + 2) * d
        for k in range(nfft // 2):
            x = m(sr / nfft * k)
            if a < x < e: B[b, k] = (x - a) / (c - a) if x <= c else (e - x) / (e - c)
    return B
_B = mel_bank(); _W = torch.hann_window(400, periodic=False, dtype=torch.float64).pow(0.85).float()
def fbank(x):
    """x: [B, n] en [-1, 1] → [B, T, 80]"""
    n = x.shape[1]; T = (n + 80) // 160; pad = 120
    # snip_edges=False: el cuadro t va centrado en t*160+80; en los bordes se refleja
    idx = torch.arange(T)[:, None] * 160 + 80 - 200 + torch.arange(400)[None]
    idx = torch.where(idx < 0, -idx - 1, idx); idx = torch.where(idx >= n, 2 * n - 1 - idx, idx)
    f = x[:, idx.clamp(0, n - 1)]; f = f - f.mean(-1, keepdim=True)
    f = torch.cat([f[..., :1] * (1 - 0.97), f[..., 1:] - 0.97 * f[..., :-1]], -1) * _W
    p = torch.fft.rfft(f, 512).abs().pow(2); return (p @ _B.T).clamp_min(1.1920928955078125e-07).log()
if __name__ == '__main__':
    import sys, soundfile as sf, numpy as np; sys.path.insert(0, '/home/claude/ear'); from enc import fbank as ref
    x, _ = sf.read('/home/claude/ear/mp.wav', dtype='float32'); x = x[:16000 * 8]; a = ref(x); b = fbank(torch.tensor(x)[None])[0].numpy(); print(a.shape, b.shape, np.abs(a[:len(b)] - b[:len(a)]).max(), np.abs(a[2:-2] - b[2:len(a) - 2]).mean())
