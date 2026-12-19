# El oído de la voz: codificador Zipformer (en vivo, por trozos) + una salida por cuadro con los 36 fonemas
import sys, warnings
sys.path.insert(0, '/home/claude/ear/lib_zf')
warnings.filterwarnings('ignore', category=FutureWarning)
import torch
from safetensors.torch import load_file
from zipformer import Zipformer2
from subsampling import Conv2dSubsampling
from icefall.utils import make_pad_mask
import scaling
class _Sw(torch.autograd.Function):
    @staticmethod
    def forward(ctx, x, off, c):
        y = x.float(); ctx.off = off; ctx.dt = x.dtype; ctx.save_for_backward(y)
        return (torch.nn.functional.softplus(y - off) - 0.08 * y - c).to(x.dtype)
    @staticmethod
    def backward(ctx, g):
        (y,) = ctx.saved_tensors; return (g.float() * (torch.sigmoid(y - ctx.off) - 0.08)).to(ctx.dt), None, None
def _adl(self, x):
    # igual que el original, sin la función especial (que no admite bf16 en CPU)
    y = _Sw.apply(x, 4.0, 0.035) if self.activation == 'SwooshL' else _Sw.apply(x, 1.0, 0.313261687)
    if self.training and float(self.dropout_p) > 0:
        sh = list(y.shape); sh[self.dropout_shared_dim] = 1
        y = y * ((torch.rand(sh) > float(self.dropout_p)).to(y.dtype) / (1 - float(self.dropout_p)))
    return torch.nn.functional.linear(y, self.weight, self.bias)
scaling.ActivationDropoutAndLinear.forward = _adl
def build(chunk, left, drop):
    emb = Conv2dSubsampling(in_channels=80, out_channels=192, dropout=drop)
    enc = Zipformer2(output_downsampling_factor=2, downsampling_factor=(1, 2, 4, 8, 4, 2), num_encoder_layers=(2, 2, 2, 2, 2, 2),
        encoder_dim=(192, 256, 256, 256, 256, 256), encoder_unmasked_dim=(192, 192, 192, 192, 192, 192), query_head_dim=(32,), pos_head_dim=(4,),
        value_head_dim=(12,), pos_dim=48, num_heads=(4, 4, 4, 8, 4, 4), feedforward_dim=(512, 768, 768, 768, 768, 768),
        cnn_module_kernel=(31, 31, 15, 15, 15, 31), dropout=drop, warmup_batches=1.0, causal=True, chunk_size=chunk, left_context_frames=left)
    return emb, enc
class Oido(torch.nn.Module):
    def __init__(s, chunk=(16,), left=(128,), V=36, drop=0.1):
        super().__init__()
        s.encoder_embed, s.encoder = build(chunk, left, drop); s.ctc = torch.nn.Linear(256, V); s.voz = torch.nn.Linear(256, 1)
    def load(s, path):
        W = load_file(path); own = s.state_dict(); ok = {}
        for k in own:
            if k in W: ok[k] = W[k]
        if 'ctc.weight' not in W and 'simple_am_proj.weight' in W: ok['ctc.weight'] = W['simple_am_proj.weight']; ok['ctc.bias'] = W['simple_am_proj.bias']
        miss = [k for k in own if k not in ok]; s.load_state_dict({**own, **ok}); return miss
    def enc(s, x, xl):
        x, xl = s.encoder_embed(x, xl); m = make_pad_mask(xl, x.shape[1]); y, yl = s.encoder(x.permute(1, 0, 2), xl, m)
        return y.permute(1, 0, 2), yl
    def forward(s, x, xl):
        y, yl = s.enc(x, xl); s.hay = s.voz(y)[..., 0]; return s.ctc(y), yl
