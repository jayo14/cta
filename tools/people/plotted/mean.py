"""The four women's common head, for hair that has to sit on all of them."""
from common import *
import os
S = [np.load(f'{ROOT}f/{n}/surf.npz') for n in ('oval_classic', 'heart_shaped', 'sleek_almond', 'soft_round')]; os.makedirs(ROOT + 'f/mean', exist_ok=True); np.savez(ROOT + 'f/mean/surf.npz', gu=S[0]['gu'], gv=S[0]['gv'], r=np.mean([s['r'] for s in S], 0), BL=np.mean([s['BL'] for s in S], 0), BR=np.mean([s['BR'] for s in S], 0), R=12.)
