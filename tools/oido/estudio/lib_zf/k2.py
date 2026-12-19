# sustituto mínimo de k2: las funciones de activación «swoosh» en PyTorch puro
import torch
def _l(x): return torch.logaddexp(torch.zeros((),dtype=x.dtype,device=x.device),x-4.0)-0.08*x-0.035
def _r(x): return torch.logaddexp(torch.zeros((),dtype=x.dtype,device=x.device),x-1.0)-0.08*x-0.313261687
class _Sw(torch.autograd.Function):
    @staticmethod
    def forward(ctx,x,off,c):
        y=x.float(); ctx.off=off; ctx.save_for_backward(y); ctx.dt=x.dtype
        return torch.nn.functional.softplus(y-off)-0.08*y-c
    @staticmethod
    def backward(ctx,g):
        (y,)=ctx.saved_tensors; return (g.float()*(torch.sigmoid(y-ctx.off)-0.08)).to(g.dtype),None,None
def swoosh_l(x): return _Sw.apply(x,4.0,0.035)
def swoosh_r(x): return _Sw.apply(x,1.0,0.313261687)
def swoosh_l_forward(x): y=x.float(); return torch.nn.functional.softplus(y-4.0)-0.08*y-0.035
def swoosh_r_forward(x): y=x.float(); return torch.nn.functional.softplus(y-1.0)-0.08*y-0.313261687
def swoosh_l_forward_and_deriv(x): y=x.float(); return swoosh_l_forward(y),torch.sigmoid(y-4.0)-0.08
def swoosh_r_forward_and_deriv(x): y=x.float(); return swoosh_r_forward(y),torch.sigmoid(y-1.0)-0.08
