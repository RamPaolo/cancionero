# Lee los pesos publicados SOLO como números (weights_only=True: no ejecuta nada del archivo) y los guarda en safetensors
import torch, sys, pathlib
from safetensors.torch import save_file
src, dst = sys.argv[1], sys.argv[2]
# el archivo guarda también la carpeta donde se entrenó (una ruta): se admite ese único tipo, que es solo texto
with torch.serialization.safe_globals([(pathlib.PosixPath, 'pathlib.PosixPath')]):
    ck = torch.load(src, map_location='cpu', weights_only=True)
print('claves', list(ck.keys()))
m = ck['model']; print(len(m), 'tensores', sum(v.numel() for v in m.values()) / 1e6, 'M')
avg = ck.get('model_avg'); print('model_avg', None if avg is None else len(avg), 'batch_idx_train', ck.get('batch_idx_train'))
print([(k, tuple(v.shape)) for k, v in m.items() if not k.startswith('encoder.')])
save_file({k: v.clone().contiguous().float() for k, v in m.items()}, dst)
