"""Plot the same points on the front render and say how far they are from the picture's, in millimetres."""
import sys, mediapipe as mp; from common import *; from PIL import Image; from mediapipe.tasks import python as T; from mediapipe.tasks.python import vision as V
det = V.FaceLandmarker.create_from_options(V.FaceLandmarkerOptions(base_options=T.BaseOptions(model_asset_path=os.path.expanduser('~/.cache/plot/face.task'))))
for f in sys.argv[1:]:
    I = np.asarray(Image.open(ROOT + f'r/{f}_front_tex.png').convert('RGB')).copy(); q = det.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=I)).face_landmarks[0]; b = np.array([(p.x * I.shape[1], p.y * I.shape[0]) for p in q]); a = np.load(ROOT + f'f/{f}/lm.npz')['front'][:, :2]; n = lambda L: (L - (L[468] + L[473]) / 2) / np.linalg.norm(L[468] - L[473]) * 63; d = n(b) - n(a); e = np.linalg.norm(d, axis=1)
    print(f, 'median %.1f mm, 90%% under %.1f mm; nose base %+.1f, mouth %+.1f, chin %+.1f mm lower; jaw %+.1f mm wider' % (np.median(e), np.percentile(e, 90), d[2, 1], d[13, 1], d[152, 1], (d[397, 0] - d[172, 0])))
sys.stdout.flush(); os._exit(0)
