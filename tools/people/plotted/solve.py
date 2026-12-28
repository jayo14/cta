"""Where the plotted points are in 3D. With a front and a three-quarter picture both decide; with a front picture only, depth comes from the face that had both, plus what differs between the two plots."""
import sys; from common import *; from scipy.optimize import least_squares, linear_sum_assignment; from scipy.sparse import lil_matrix; from scipy.spatial.distance import cdist
Z = np.load(DIR + 'lm.npz'); two = 'quarter' in Z; F = Z['front']; n = len(F); mm = 63.0 / np.linalg.norm(F[468, :2] - F[473, :2]); mid = (F[468] + F[473]) / 2; flat = lambda P, m: np.stack([P[:, 0] - m[0], -(P[:, 1] - m[1]), -(P[:, 2] - m[2])], 1) * mm
A = flat(F, mid); c = np.array([mid[0] * mm, -mid[1] * mm, 0]); _, tw = linear_sum_assignment(cdist(A, A * [-1, 1, 1])) if two else (0, solved('reference')['tw']); X0 = (A + A[tw] * [-1, 1, 1]) / 2
# the ears of the line-up faces sit as high against the eyes as in the first pictures (8 mm above to 40 below), so those heads are tipped the same way
if not two:
    T = solved('reference'); B = T['A']; B = (B + B[tw] * [-1, 1, 1]) / 2; o = B.mean(0); U, _, Vt = np.linalg.svd((X0 - X0.mean(0)).T @ (B - o)); R = (U @ np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))]) @ Vt).T; X0 = T['X'] + ((X0 - X0.mean(0)) @ R.T + o - B) * [1, 1, .75]; X0 -= (X0[468] + X0[473]) / 2 * [1, 1, 0]
def proj(X, r, t, s): Y = Ro.from_rotvec(r).apply(X) + [t[0], t[1], 0]; k = D / (D - Y[:, 2]); return Y[:, :2] * k[:, None] * s
qf = A[:, :2]
if two: Q = Z['quarter']; mq = (Q[468] + Q[473]) / 2; qq = flat(Q, mq)[:, :2]; cq = np.array([mq[0], -mq[1]]) * mm; yaw = np.arctan2(Z['quarter_M'][0, 2], Z['quarter_M'][2, 2])
else: qq, cq, yaw = np.zeros((n, 2)), np.zeros(2), 0.
NR = X0 - [0, -15, -75.]; NR /= np.linalg.norm(NR, axis=1, keepdims=True); un = lambda v: (v[:3 * n].reshape(-1, 3), v[3 * n:3 * n + 3], v[3 * n + 3:3 * n + 5], v[3 * n + 5], v[3 * n + 6:3 * n + 9], v[3 * n + 9:3 * n + 11], v[3 * n + 11])
def res(v):
    X, rf, tf, sf, rq, tq, sq = un(v); vis = np.clip((Ro.from_rotvec(rq).apply(NR)[:, 2] + .15) / .5, .03, 1) * two
    return np.concatenate([((proj(X, rf, tf, sf) - qf) * 1.6).ravel(), ((proj(X, rq, tq, sq) - qq) * vis[:, None]).ravel(), ((X - X[tw] * [-1, 1, 1]) * 1.2).ravel(), (X[:, 2] - X0[:, 2]) * (.10 if two else .7), [(sf - 1) * 200, rf[0] * 30 if two else (rf[0] - T['rf'][0]) * 400, rf[2] * 30]])
v0 = np.r_[X0.ravel(), 0, 0, 0, 0, 0, 1, 0, yaw, 0, 0, 0, 1]; J = lil_matrix((len(res(v0)), len(v0)), dtype=int)
for k in range(n):
    for a in (2 * k, 2 * k + 1, 2 * n + 2 * k, 2 * n + 2 * k + 1): J[a, 3 * k:3 * k + 3] = 1
    for a in range(3): J[4 * n + 3 * k + a, 3 * k + a] = 1; J[4 * n + 3 * k + a, 3 * tw[k] + a] = 1
    J[7 * n + k, 3 * k + 2] = 1
J[:, 3 * n:] = 1; X, rf, tf, sf, rq, tq, sq = un(least_squares(res, v0, jac_sparsity=J, loss='soft_l1', f_scale=1.5, max_nfev=80).x); e = np.linalg.norm(proj(X, rf, tf, sf) - qf, axis=1); X = (X + X[tw] * [-1, 1, 1]) / 2
print(DIR, 'points against the picture: median %.2f mm; tilt %.1f; nose %.0f mm forward of the eyes, chin %.0f, %.0f mm down' % (np.median(e), np.degrees(rf[0]), X[1, 2], X[199, 2], -X[152, 1]))
np.savez(DIR + 'face3d.npz', X=X, A=A, tw=tw, rf=rf, tf=tf, sf=sf, rq=rq, tq=tq, sq=sq, mm=mm, c=c, cq=cq, two=two)
