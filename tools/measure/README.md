# Measuring buildings on a video

A frame of a video and the outline of one building on the map are enough to work out where the camera was, and with that how high walls are, where
windows stand and what is missing from the map. The idea of fixing the camera first and then comparing renders with the frames is from
SceneAnything (arXiv 2611.25340); its software was not released when this was written, and none of it is used here.

```bash
python3 -m venv /tmp/measure && /tmp/measure/bin/pip install numpy scipy pillow
mkdir /tmp/frames && for t in 15.5 20.5 50.5; do ffmpeg -ss $t -i VIDEO -frames:v 1 /tmp/frames/$t.png; done
cd tools/measure && /tmp/measure/bin/python bundle.py /tmp/frames
```

- `cam.py`: the camera, `on` (where a pixel meets a wall or the ground), `tall` (how high something standing on the ground is).
- `bundle.py`: corners marked by hand in three shots, solved together. `miss` is how far each corner lands from its mark, in pixels.
- `draw.py`: draws every building of the map over a frame. Whatever stands in the picture without an outline is missing; red was removed on purpose.

Rules learnt the hard way:
- Give the far horizon to the solver, or the tilt is 1 to 2 degrees out.
- Do not hold the lens to a value from another shot unless they are solved together. Two wrong solves can agree that way.
- Check the scale on people: they should come out about 1.7 m tall.
- The ground is taken as flat, so things far from the marked building land some metres off.
- Frames stay out of the repository.
