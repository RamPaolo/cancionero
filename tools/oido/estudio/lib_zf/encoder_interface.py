from typing import Tuple
import torch
class EncoderInterface(torch.nn.Module):
    def forward(self, x: torch.Tensor, x_lens: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
        raise NotImplementedError
