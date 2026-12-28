#!/bin/bash
# Luigi's bench. Run inside a car folder (.claude/skills/luigi/cars/<car>), except `setup`.
#   setup                     install headless Blender (about 1.2 GB, once per machine)
#   grid X0 Y0 X1 Y1 ZOOM STEP   crop of photo.jpg with pixel rulers, for tracing  -> out/grid.png
#   fit [steps]               camera + body outline from the traced points         -> cam_fit.json, adj.json
#   build                     the model                                            -> out/car.blend, out/car.glb
#   look VIEW...              renders: photo fl rl side front rear lamp top        -> out/look.png
#   check                     outline error against the photo                      -> out/check.jpg
#   game NAME [LIFT] [RATIO]  game files, full and parked                          -> out/NAME.glb, out/NAME_parked.glb
set -o pipefail
T=$(cd "$(dirname "$0")" && pwd); V=${LUIGI_VENV:-$HOME/.cache/luigi/venv}; P=$V/bin/python
export PYTHONPATH=$PWD:$T PYTHONDONTWRITEBYTECODE=1; # a car with a shape.py is an SUV built with the shared kit
[ -f shape.py ] && export PYTHONPATH=$PWD:$T/suv:$T
of() { [ -f "$1" ] && echo "$1" || echo "$T/suv/$1"; }                # the car's own script, or the kit's
c=$1; shift
if [ "$c" = setup ]; then
  [ -x "$P" ] && "$P" -c 'import bpy,shapely,scipy,PIL' 2>/dev/null && { echo "ready: $V"; exit 0; }
  command -v uv >/dev/null || pip install -q uv; mkdir -p "$(dirname "$V")"
  uv venv -q -p 3.13 "$V" && uv pip install -q -p "$P" bpy==5.3.1 pillow scipy numpy shapely && "$P" -c 'import bpy; print("ready: Blender",bpy.app.version_string)'; exit
fi
[ -x "$P" ] || { echo "run: $0 setup"; exit 1; }
mkdir -p out; size() { "$P" -c 'from PIL import Image; print("%dx%d"%Image.open("photo.jpg").size)'; }
quiet() { grep -vE '^[0-9:.]+ +\S+ +\||^Info|^$|glTF|^Fra:|^Saved|^ ?Time:|INFO: |library could not be found|No mesh data to join'; }
case "$c" in
  grid)  "$P" "$T/grid.py" photo.jpg out/grid.png "$@";;
  cams)  "$P" "$(of cam.py)";;                                    # where the photos were taken from
  ortho) "$P" "$(of ortho.py)" "$@";;
  fit)   "$P" "$(of fit.py)" "${1:-18}";;
  build) "$P" "$(of build.py)" out 2>&1 | quiet;;
  check) "$P" "$T/acc.py" out/car.blend cam_fit.json photo.jpg out/check.jpg 2>&1 | quiet;;
  game)  "$P" "$T/game.py" out/car.blend out "$1" "${2:-.66}" "${3:-.24}" 2>&1 | grep -E '^GAME|Error';;
  look)  n=0; for v in "$@"; do a=$v; [ "$v" = photo ] && a=photo:cam_fit.json:$(size)
           "$P" "$T/shot.py" out/car.blend "out/look_$v.png" "$a" "${SAMPLES:-12}" "${WIDTH:-900}" 2>&1 | grep -iE 'error|trace' & n=$((n+1)); [ $((n%2)) = 0 ] && wait; done; wait
         "$P" -c 'import sys
from PIL import Image
v=sys.argv[1:]; I=[Image.open(f"out/look_{n}.png").convert("RGB") for n in v]; [i.thumbnail((900,580)) for i in I]; W=Image.new("RGB",(900*min(2,len(v)),580*((len(v)+1)//2)))
[W.paste(i,(k%2*900,k//2*580)) for k,i in enumerate(I)]; W.save("out/look.png")' "$@";;
  *) sed -n '2,10p' "$0"; exit 1;;
esac
