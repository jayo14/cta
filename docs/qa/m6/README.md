# M6 QA (academics and Act 1)

Captured headless (Chromium + SwiftShader). A script played the real game through key presses, `Game.advance` and teleports between places, so distances were skipped but every step, menu, class and exam ran in the game itself.

## What was built

| System | Where | Notes |
|---|---|---|
| Story engine | `src/gameplay/Story.ts` | Missions are lists of steps (call, talk, go, choose, deliver, drive, tail, lectures, exam). Each step is a checkpoint and is saved. Being arrested or knocked out returns you to the start of the step. |
| Act 1 | `src/gameplay/Act1.ts` | Six missions per lead; the fourth differs (Tobi drives a keke, Amaka runs a print shop). Listed in `docs/STORY_BIBLE.md`. |
| Story people | `src/core/StoryStage.ts` | Named characters stand at their place, face you, talk, ride as passengers, or walk a route and look back. Gold ring and soft light where you are needed. |
| School rules | `src/gameplay/Academics.ts` | Weekly timetable, doors that open 15 minutes early and lock 30 minutes in, attendance, notes, 30 marks for class work and 70 for the exam, five-point grades. |
| Lecture hall | `src/world/LectureHall.ts`, `src/core/HallScenes.ts` | A class takes under a minute: the lecturer teaches three facts, then asks you one (**1–4**). |
| Exam | `src/gameplay/Exam.ts` | 12 questions in 150 seconds. Notes cross out wrong options. **Q** peeks at a neighbour who is right three times in four. Two warnings cancel every paper. |
| Handbook | `src/ui/School.ts` | **J**: timetable, attendance and results; **J** again for notes. |

## Definition of done: Act 1 completable start to finish on both protagonists

One unbroken run each, from the first phone call to the result slip:

| Lead | Choices | Ended with |
|---|---|---|
| Tobi | Paid the porter, bought the handout, told Chief Ojo | 3 classes, average 81, GPA 5.00, ₦13,100 |
| Amaka | Fixed the porter's phone, copied the handout, waited for the light, paid the Plug | 3 classes, average 81, GPA 5.00, ₦10,600 |

The script knows the right answers, so those grades say nothing about difficulty. To save time, it also skipped the middle of the walk in "No Record".

Also checked in the game:
- **Failing the exam:** average 11, ₦2,000 resit fee, passed on the second try, act completed.
- **Being caught in "No Record":** the walk starts again from the Bursary.
- **Too poor for a choice:** the option refuses and the other stays open.
- **Save, close, Continue:** mission, step, choices, attendance, notes, day and money all came back.
- **A save from before M6:** continues at mission 2.

Unit tests also play the whole act for both leads with every option, reloading in every step.

## Performance

11:00 (class change), worst of four directions at each stop. Draws / triangles:

| Preset | Main gate | Library | Bursary | Cafeteria | Budget |
|---|---|---|---|---|---|
| Low | 464 / 1.00M | 361 / 0.94M | 375 / 0.97M | 369 / 0.96M | 500 / 1.5M |
| Medium | 680 / 1.22M | 563 / 1.22M | 569 / 1.21M | 531 / 1.15M | 900 / 3M |
| High | 767 / 1.51M | 578 / 1.28M | 623 / 1.38M | 557 / 1.25M | 1,500 / 6M |

- A second Low reading at the gate gave 493, so the margin there is thin and moves with the crowd.
- Medium was measured before backpacks were merged, so it is now slightly lower.
- Inside the lecture hall: 47 to 289 draws, depending on the view.
- This used a lighter probe than `?bench`, which did not finish in the time allowed on software rendering. Frame rates on a real graphics card are still unmeasured.

## Bugs found while building

- **A passer-by removed while still loading crashed the physics** for the rest of the session. This was in the game before M6. Fixed, with a test.
- **The okada park and roadside stalls had vanished.** The West Gate built in M5 covers the ground they used, so nothing was placed and nobody could hail an okada. They now find the nearest free ground beside the forecourt.
- **Parked vehicles at the gate never came back** once you had been far away, so Tobi's keke mission could have had no keke. The bays refill while you are out of sight.
- **Every student's backpack cost up to eight draws.** Now two at most.
- Fixed from the screenshots: an overexposed hall, a marker that hid the person you came to meet, the exam panel covering the invigilator, elbows through the bench backs, a handbook that ran off the page, and the Plug walking in the road.

## Open

- No recorded voices; dialogue is subtitles only.
- No person has played the act yet, so mission timers, the exam's difficulty and the walk's patience are estimates.
- Every class uses the same hall, whichever building the door is in.
- The timetable, lecturers and characters are invented.

## Screenshots

| File | Shows |
|---|---|
| `hall-room.jpg`, `hall-lead.jpg`, `hall-ask.jpg` | A lecture, Amaka in her seat, and the class question |
| `exam.jpg`, `exam-peek.jpg`, `slip.jpg` | The exam, a look at the neighbour's screen, and the result |
| `handbook.jpg`, `handbook-notes.jpg` | The two handbook pages, filled in with sample data |
| `marker.jpg`, `marker-gate.jpg` | The porter at the hostel; Baba Okada at the restored okada park |
| `keke.jpg`, `tail.jpg` | Tobi's keke job; following the Plug |
