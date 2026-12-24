# CTA — Story Bible

**Tone:** a Nollywood comedy crossed with a crime caper. It is warm about campus life and sharp about bureaucracy and power. There is no gore and no sexual content. Dialogue is mostly Nigerian Pidgin and English, with some Yoruba and Igbo where it fits a character. Every real institution is treated affectionately; all characters are **fictional**, and no real staff, students or officials are depicted.

## Premise
It is the first semester after LASPOTECH became LASUSTECH. Everything has a new name, new fees and new forms, and nobody knows which office signs what. **Tobi** and **Amaka** arrive the same week. A missing-fees scandal unfolds around the Bursary, and the two are pulled into it from opposite sides: Tobi through the okada and keke underground, and Amaka through the printing shops and the portal "plugs".

## Main cast (fictional)

| Character | Role | Voice |
|---|---|---|
| **Tobi Adeyemi** | Protagonist (male), 100L Mechanical Engineering | Easygoing, jokes under pressure |
| **Amaka Okafor** | Protagonist (female), 100L Computer Science | Precise and sarcastic; always has a plan B |
| **Tunde** | Course rep; the first mission-giver | Self-important, means well |
| **Mama Put (Iya Basira)** | Cafeteria food vendor; knows every rumour | Motherly, transactional |
| **Baba Okada (Alhaji Lateef)** | Runs the okada park outside the gate | Gruff, fair, hates police |
| **"Chairman"** | Student-union fixer with ambitions | Charming, dangerous |
| **Mr. Bello** | Bursary officer at the centre of the fees scandal | Smooth, never in his office |
| **Security Chief Ojo** | Head of campus security | Strict, tired, secretly decent |

## Act structure (100L → graduation)

| Act | Level | Arc | Key set pieces (real locations) |
|---|---|---|---|
| 1. Jambite | 100L, first semester | Survive orientation, find your name on the list, get housed, learn the hustle | Main gate arrival; Library notice board; hostel allocation; cafeteria |
| 2. Sapa | 100L, second semester | Fees deadline; meet Chairman; first big job goes wrong | Bursary queue; okada park chase; generator heist |
| 3. Wahala | 200L | The protagonists' paths cross; they discover the fees fraud | Senate building break-in; ICT Centre portal hack (Amaka); danfo pursuit on the Sagamu road (Tobi) |
| 4. Clearance | 300L–400L | Expose Mr. Bello without getting expelled; choose between Chairman and Chief Ojo | Convocation-ground standoff; a final exam during a power cut |
| 5. Sign-out | Final | Graduation day: a "white shirt" signing ceremony, with an ending shaped by your choices | Sign-out run across campus; gate finale |

## Opening scenes
Each new game opens at West Gate 1 and runs for about 85 seconds (`src/gameplay/Openings.ts`; Enter or Space skips it).

**The night before the story**, the same for both leads: one month ago, 11:48 PM. A man in a suit carries a Ghana-must-go bag of school fees out of the gate and hands it to the Plug, the agent who sells "payments". "If dem check portal?" "Portal go say no record." A guard's torch finds them and the car gets away. The man is never named here and his face stays in shadow, so the player knows about the theft before the leads do, but not who did it. (He is Mr. Bello.)

Then the first week of the session, late afternoon:
- **Tobi:** his mother warns him off the okada boys. Security wants a fees receipt; the portal shows "no record" for him and two hundred others, and nobody has seen the money.
- **Amaka:** eleven hours by night bus, three copies of everything, and "payment not found". The Plug offers to make the payment show for five thousand naira, so she learns that someone inside decides whose money shows.

Both end on the title at the gate, and Tunde's call follows.

## Missions written so far
Act 1 is in `apps/client/src/gameplay/Act1.ts`. Six missions each; the fourth is different for each lead.

| # | Mission | What happens | Choice |
|---|---|---|---|
| 1 | **Campus Life** | Tunde calls. Find the orientation list at the Library, then eat. | |
| 2 | **Squatter** | The porter has no bed for you. | Settle him (₦1,500), or fix his generator (Tobi) or phone (Amaka) for an hour |
| 3 | **8 O'Clock Sharp** | First lecture. The door locks 30 minutes in. | Buy the handout, copy it for two hours, or refuse |
| 4 | **Keke Number 7** (Tobi) | Baba Okada needs a driver: a student with a chicken, Dr. Fashola, and a man in yellow. | |
| 4 | **Print and Bind** (Amaka) | Three print jobs before the deadlines. One is two hundred blank receipts. | Buy fuel, or wait for the light |
| 5 | **No Record** | The portal has lost your fees. Follow the Plug and find the list. | Show Chief Ojo, or pay the Plug ₦5,000 (the invigilator then watches you closely) |
| 6 | **First Semester** | Three classes, then the CBT exam. A failed exam costs a ₦2,000 resit. Ends on a text from "Chairman". | |

**Threads left open for Act 2:** "ext. 114" on the list, Mr. Bello who is never on seat, whether Chief Ojo is honest, and who Chairman is. The flags `toldOjo`, `paidPlug`, `settledPorter`, `helpedPorter` and `handout` are saved for later missions to use.

**Invented:** the timetable, lecturers, rooms and every person here. Course codes follow the national 100-level pattern. None of it is LASUSTECH's real schedule or staff.

## Writing rules
- Every mission has a comic beat and a consequence.
- Reward cleverness over violence: most missions have a non-violent route.
- Never punch down at real groups. The satire targets systems (bureaucracy, power), not people's identities.
