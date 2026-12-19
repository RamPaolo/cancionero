# Del modelo entrenado al archivo para el celular: codificador en vivo (trozos de 320 ms, con memoria) + salida de 36 sonidos, int8
import sys, os, numpy as np, torch
sys.path[:0] = ['/home/claude/ear/tren']
from net import *; import scaling
from rasgos import fbank
class Id(torch.nn.Module):
    def forward(s, x): return x
def limpia(mod):
    for k, c in list(mod.named_children()):
        t = type(c).__name__
        if t in ('Balancer', 'Whiten', 'Dropout2', 'Dropout3', 'Identity') or isinstance(c, torch.nn.Dropout): setattr(mod, k, Id())
        elif t == 'SwooshL': setattr(mod, k, scaling.SwooshLOnnx())
        elif t == 'SwooshR': setattr(mod, k, scaling.SwooshROnnx())
        else: limpia(c)
def _sp(x): return torch.clamp(x, min=0) + torch.log1p(torch.exp(-torch.abs(x)))
def _adl2(self, x):
    y = _sp(x - 4.0) - 0.08 * x - 0.035 if self.activation == 'SwooshL' else _sp(x - 1.0) - 0.08 * x - 0.313261687
    return torch.nn.functional.linear(y, self.weight, self.bias)
class Vivo(torch.nn.Module):
    """un trozo de 45 cuadros de 10 ms (32 nuevos) + memoria → 8 cuadros de 40 ms con los 36 sonidos"""
    def __init__(s, m, chunk=16, left=128): super().__init__(); s.m = m; s.C = chunk; s.L = left
    def init(s): return s.m.encoder.get_init_states(1) + [s.m.encoder_embed.get_init_states(1), torch.zeros(1, dtype=torch.int64)]
    def forward(s, x, st):
        xl = torch.full((1,), s.C * 2 + 13, dtype=torch.int64); h, l, pad = s.m.encoder_embed.streaming_forward(x, xl, st[-2]); L = s.L
        mk = torch.zeros(1, s.C, dtype=torch.bool); pm = (st[-1].unsqueeze(1) <= torch.arange(L).expand(1, L)).flip(1); nl = st[-1] + s.C
        y, _, ns = s.m.encoder.streaming_forward(h.permute(1, 0, 2), l, st[:-2], torch.cat([pm, mk], 1))
        y = y.permute(1, 0, 2); return torch.cat([torch.softmax(s.m.ctc(y), -1), torch.sigmoid(s.m.voz(y))], -1), ns + [pad, nl]
if __name__ == '__main__':
    src, out = sys.argv[1], sys.argv[2]; torch.set_num_threads(2)
    m = Oido(drop=0.0); print('faltan', m.load(src)); m.eval(); scaling.ActivationDropoutAndLinear.forward = _adl2
    import soundfile as sf; x, _ = sf.read('/home/claude/ear/nhA.wav', dtype='float32'); F = fbank(torch.tensor(x[:16000 * 12])[None])
    with torch.no_grad(): ref = m(F, torch.tensor([F.shape[1]]))[0].softmax(-1)[0].numpy()
    limpia(m); v = Vivo(m).eval(); st = v.init(); R = []
    with torch.no_grad():
        for a in range(0, F.shape[1] - 45 + 1, 32): p, st = v(F[:, a:a + 45], st); R.append(p[0].numpy())
    R = np.concatenate(R)[:, :36]; n = min(len(R), len(ref)); print('en vivo vs completo: dif media', np.abs(R[:n] - ref[:n]).mean(), 'iguales', (R[:n].argmax(1) == ref[:n].argmax(1)).mean())
    st = v.init(); names = [f's{i}' for i in range(len(st))]; on = ['p'] + [f'n{i}' for i in range(len(st))]
    class T(torch.nn.Module):
        def __init__(s, v): super().__init__(); s.v = v
        def forward(s, x, *st): p, ns = s.v(x, list(st)); return (p, *ns)
    with torch.no_grad(): torch.onnx.export(T(v), (F[:, :45], *st), out + '.onnx', input_names=['x'] + names, output_names=on, opset_version=17, do_constant_folding=True, dynamo=False)
    import onnx; from onnxruntime.quantization import quantize_dynamic, QuantType
    quantize_dynamic(out + '.onnx', out + '.int8.onnx', op_types_to_quantize=['MatMul', 'Gemm'], weight_type=QuantType.QInt8, per_channel=False)
    import onnxruntime as ort
    for f in ('.onnx', '.int8.onnx'):
        s = ort.InferenceSession(out + f, providers=['CPUExecutionProvider']); st = [t.numpy() for t in v.init()]; Q = []
        for a in range(0, F.shape[1] - 45 + 1, 32): r = s.run(None, {'x': F[:, a:a + 45].numpy(), **{f's{i}': q for i, q in enumerate(st)}}); Q.append(r[0][0]); st = r[1:]
        Q = np.concatenate(Q)[:, :36]; print(f, round(os.path.getsize(out + f) / 1e6, 1), 'MB dif', np.abs(Q - R).mean(), 'iguales', (Q.argmax(1) == R.argmax(1)).mean())
