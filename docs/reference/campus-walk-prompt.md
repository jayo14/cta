# Prompt: walk the campus in Street View and take notes

For an AI agent with a browser. It looks and writes; it does not save pictures, because Google's terms forbid mass downloading and making a new product from
Maps content (see `docs/WORLD_DESIGN.md`). The route is the owner's (31 December 2026); the coordinates are from the game's own map.

```text
You are helping me identify the buildings of Lagos State University of Science and Technology
(LASUSTECH), Ikorodu, Nigeria. Use a browser to walk the campus in Google Maps Street View and
write notes. I know the school and will check your notes myself.

RULES
- Look and write only. Do not take or download screenshots, map tiles or panoramas, and do not
  trace outlines or measure buildings from Google's pictures.
- Work at normal human speed, one view at a time. If you meet a CAPTCHA, a login page or a
  block, stop and tell me. Do not work around it.
- Do not describe faces, people or number plates.
- Never guess. If you cannot read a sign or see a side, write "not visible".

HOW TO OPEN A STOP
Put its coordinates at the end of this address:
https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=LAT,LON
If no view opens there, drag the yellow figure to the nearest blue road or blue dot. If there is
none within about 60 m, write "no Street View" for that stop, look at it from above in satellite
view, and go on.

FIRST
Open First Gate, Third Gate and Second Gate. Tell me at once whether Street View goes inside the
campus or stays on the main road outside. If nothing inside is covered, skip to OPEN PHOTOS.

LEG A: FIRST GATE TO THIRD GATE, BY THE MAIN ROAD
 1. First Gate                                6.646298,3.517886
 2. ICT Centre                                6.641908,3.523167
 3. School of Technology and the car park     6.640903,3.523600
 4. Engineering: workshops, then all round    6.638707,3.523313
 5. Computer Engineering                      6.637731,3.522806
 6. Environmental Design, Art (statues)       6.638322,3.523629  and  6.637225,3.524916
 7. Library, front                            6.638390,3.525600
 8. Medical Centre                            6.637007,3.530467
 9. Third Gate                                6.635071,3.537047

LEG B: THIRD GATE BACK, BY THE CLAY ROAD (THE SHORTCUT)
10. College of Agriculture: every department and building in it   6.637007,3.534653
11. The 500-seat auditorium                   6.637392,3.533689
12. The very large field: say where it starts and ends, and what stands round it
13. Start of the clay road                    6.637594,3.530695  or  6.637970,3.529917
14. MARKETING DEPARTMENT, beside the clay road: I do not have its position, find it
15. 700-seat auditorium                       6.639468,3.527527
16. Business Administration, and the block like it beside it: what is that one?   6.640939,3.526988
17. Library, from behind                      6.638964,3.526209
18. College of Basic Sciences (CBS) and everything round it   6.641190,3.524182

LEG C: ACTIVITIES CENTRE TO SECOND GATE (THE MOST IMPORTANT LEG)
19. Activities Centre and the shops           6.643012,3.524903
20. Students' Union (SUG) building            6.643208,3.527216
Then take the road to Second Gate, 6.647254,3.522940 to 6.648058,3.520512, looking at both sides.
Somewhere on this leg, in about this order, are the places below. I do not have their positions:
21. COMPUTER SCIENCE
22. MASS COMMUNICATION
23. Physical Sciences laboratory
24. Chemistry laboratory
25. The high school
26. The banks and ATMs: how many, and on which side
27. Second Gate                               6.648746,3.518403

NOTES
Stop at every building with a sign, or with more than one floor, also between the numbered stops.
For each one:
  stop:        its number, or "between 14 and 15"
  name:        exactly as written on the sign, or "no sign visible"
  link:        full address of the view, so that I can open the same one
  position:    latitude, longitude
  side:        left or right of the road in the direction you are walking
  date:        date shown on the view, and whether it is Google's or a user's photo
  floors:
  walls:       colours and material
  roof:        colour and shape
  look for:    2 or 3 things a student would know it by (porch, stairs, mural, tower, balcony)
  next to:     its neighbours on both sides
  sure:        certain / likely / unsure, and why
Send me the notes at the end of each leg. Do not wait until everything is finished.

OPEN PHOTOS
Look for photos of the school on Wikimedia Commons (category "Lagos State University of Science
and Technology") and on Mapillary. For each useful one give the page link, the author, the
licence and which building it shows.

FINISH WITH
- One table of all buildings, in walking order.
- The numbered stops you could not find.
- Every stretch of road without Street View.
- Everything you were unsure about. Do not fill gaps with guesses.
```
