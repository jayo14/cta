# Controls

Two schemes. **Mouse** is the default (WASD + pointer-lock mouse).
**Joystick** is the San Andreas classic cluster for keyboard-only play:
turn it on in Settings → Controls → Play with → "Joystick".
It persists, applies live, and needs no pointer lock. The F1 screen and
on-screen prompts show the active scheme. Mouse bindings stay live in
joystick mode; joystick bindings are inert in mouse mode.

| Action | Mouse | Joystick |
|---|---|---|
| Move | W A S D | Arrow keys |
| Turn camera | Mouse | , . (or numpad 4 / 6) |
| Tilt camera | Mouse | ; / (or numpad 8 / 2) |
| Camera back behind you | — | , and . together |
| Camera distance | Mouse wheel | Numpad + / − |
| Sprint | Left Shift | Right Shift |
| Jump / vault / dodge / block | Space | End |
| Crouch / roll | C | PgDn |
| Attack / fire | Left mouse | Ctrl |
| Kick / heavy / reload | Q | Insert |
| Aim / square up | Right mouse (R aims pistol) | Del |
| Interact (talk, buy, class) | E | Enter |
| Enter / leave vehicle | F | Enter |
| Call a keke, ride in the back, get down | E | Enter (F throws the driver out) |
| Skip a keke ride | Space | End |
| Weapon swap | 1 2 3, Tab wheel | Home (cycles owned) |
| Camera view | V | PgUp |
| Walk toggle | X | X |
| Greet | G | G |
| Zoom face | Z (hold) | Z (hold) |

Driving: arrows already steer/accelerate/brake in both schemes.
Joystick adds Ctrl handbrake, Insert horn, Enter get out,
PgUp camera, , . look left/right, PgDn look behind, Home radio next.

Menus keep their keys in both schemes (arrows navigate, E chooses,
Backspace goes back; on the map, arrows pan and Del clears the target —
aim only applies in play, so there is no conflict).

With the joystick the camera comes round behind you by itself while you run; `,` and `.` turn it by
hand and it waits a moment before it follows again. A tap nudges, a hold swings; the turn gathers and loses speed
gradually. A tilt is kept for 3 s of running and then levels out. Speed, inversion and following are in Settings. Running straight at the camera does not turn it.

Notes: plain Ctrl is read as a game key, but browser shortcuts such as
Ctrl+W still belong to the browser. Laptop keyboards without a numpad
use , . to turn, ; / to tilt and PgUp for distance.

"Joystick" is the owner's name for the keys-only scheme. A real gamepad (PlayStation or Xbox type) takes over as soon as a button on it is pressed; its buttons are on the controls screen (`padHelp` in `core/Gamepad.ts`). The code and saved settings call it `arrows`.
