# Mountain house: viewer and Pascal project

- `index.html`: the 3D viewer. One self-contained file, for viewing only.
  One menu line at the top: Plan, Beams, Roof, Doors, Fireplace, Road, View. A click on a name opens its panel; a click on the model closes it.
  "Row" below means one of these panels. The menu is plain HTML in `index.html` (`.bar`), with its own small script at the end of the file,
  so a rebuild of the first script does not touch it. To add a choice, add a `<label>` with its radio button in that panel.
  "Lift off the roof" is in Roof, "Close the glass doors" in Doors, "Wide garden around the stone walls", "Dusk" and "Show the lower level only" in View.
  "Wide garden" (on by default) is the planting with the walkway moved out around it: `source/garden.js`. It is drawn only for the plan without the bedroom, and needs
  the terrace poured about 2 m further west. About 2.3 m from the walls is under the roof, so that part of the bed needs drip watering. Species are not chosen.
  The Road row switches between: none, current road, new road with truck platform, new road
  with garage, a higher garage, the highest garage (pushed in close to the house), the same with a curved
  planted roof, and west parking. "None" is the untouched mountain.
  The Plan row switches the main house between two floor plans: "Current: no bedroom, smaller island" (`source/plan-noroom.json`, from "Current upper floor - no bedroom"),
  which opens first, and "Earlier: with the bedroom" (`source/plan.json`, from "Upper 6m - aligned"). The current one is 15.60 m long, with the lift beside
  the kitchen and the stairs at the south end. Every other row works with both. What differs is in PLANS at the top of `source/house.js`.
  The lower level is the same for both, so it does not follow the new place of the stairs and the lift.
  The Beams row switches between: the current steel beam on a seat, a steel beam bolted to the side of
  the column, and concrete beams. In the two new styles the doors slide under the beam.
  With concrete, all the main floor glass uses one standard panel: 3 x 4 square panes of 64 cm in 1 inch
  square tube, 2.02 x 2.69 m. The bedroom and corridor windows are the same panel on its side, over a low wall. Its beams and roof sit 13 cm higher. Sizes are at the top of `source/house.js`.
  The Fireplace row (concrete beams only): none, "Burnt brick", or a gray concrete wall with closed shelves (chosen by Camilo). The gray wall replaces two of the three fixed north panels: a fire of 150 x 68 cm, a seat 44 cm high along the whole
  wall with firewood under it, and a chimney up to 4.7 m. It needs a single north-west column, so choosing it switches the double column
  off, and the double column brings back the brick. Sizes are in HW at the top of `source/hearthwall.js`.
  "Burnt brick" shows a burnt clay brick (ladrillo quemado) fireplace in the north-west corner of the living room, in place of one fixed
  north panel (14 standard panels are left). Its chimney stands 45 cm east of the fire, between two
  ribs of the grid roof. "None" brings back the glass, the iron stove and the fourth sofa. A niche for firewood sits under the fire.
  Sizes are at the top of `source/fireplace.js`.
  The Doors row (concrete beams only) sets where the five west doors run.
  "Between the columns": they stack at the living room column, 7.95 m opens.
  "Outside the columns, stack past the kitchen": the tracks hang from a steel shelf on the outer side of the beam, the doors pass the
  kitchen column and stack in front of the stone wall, and about 9.9 m opens. Sizes are in SD in `source/house.js`.
  "Double column" splits the north-west column into two legs of 30 x 40 cm with a 32 cm gap. The five
  west doors slide through it and park on the terrace, so the full 10 m opens.
  With the fireplace off and the double column on, the first north panel overlaps the inner leg: that glass still needs its own width.
  The Roof row switches between the four slopes and three roofs on trusses (concrete beams only): flat in wood, two gentle slopes in wood,
  and the same two slopes in welded 10 x 10 cm square steel tube (5 x 5 cm zigzag, STEEL in `source/house.js`). Each wood truss is made from
  7 x 15 cm timbers of 7 m: the upper one rests on the concrete beams, the lower one hangs level with their underside. 19 trusses, about
  1.1 m apart, 3% fall to the east. The two-slope one keeps the lower timber flat and splits the upper one at
  the ridge, 10% each way, with a gutter on both sides. With the truss roofs the west and east beams run 1.9 m past the north columns, over the doors parked
  outside, so the steel frame goes, and 1.9 m past the south columns, so both ends match. Sizes are at the top of `source/house.js` (FLAT). "Roof from inside" is the view from the living room.
  "Beams and doors" is the view that shows them.
  "Four slopes on wood trusses" (TIMBER and TRUSS in `source/house.js`; chosen by Camilo) is exposed wood: 7 x 15 cm timbers, 25% slope, 19.7 x 10.7 m,
  seven trusses 1.5 m apart with the end ones doubled, and corner beams two timbers wide and two high, bolted. "Roof from inside" picks it.
  Under the corner beams and the short beams at the two ends there is a second timber layer that rests directly on the concrete (seat cut about 2.5 cm), with a continuous 7 cm wide filler strip between the two layers (3.5 cm high on the long sides, 7 cm at the ends and corners). No plates or blocks sit on the concrete. Not engineered: the joint at the end trusses, wind and earthquake are open.
  The concrete grid roof (GRID in `source/house.js`) has equal squares of about 1.15 m, ribs of 12 x 40 cm, the same overhang of one square
  on all four sides, and wood boards on top that show from below. Choosing it also picks the single column, so the doors stay between
  the columns (7.95 m opens), and turns the concrete plain cement grey. "Double column" brings back the four slopes.
  The second concrete grid roof ("wider over the doors and pool side") is the same, with two squares of overhang, about 2.4 m, on the
  west side (sliding doors) and the south side (pool). GRID.over sets the squares on each side. Beam sizes are estimates, not engineered.
- Lower floor (in the Plan panel): "New: main bedroom beside the garage" is the plan "Lower - main bedroom beside garage", 5.87 m below the house and exactly
  halfway to the highest garage (1,536.13 m), with the main bedroom set into the hill under a flat grass roof. "Earlier: six rooms, 4 m down" is the old lower floor, unchanged.
  The new floor goes with the plan without the bedroom and not with the west parking, so those choices switch each other.
  `source/lower2.js` draws it (SUITE holds the sizes of the main bedroom and its roof) and `source/lower2.json` holds the plan and the ground,
  made by `source/lower2_ground.py`. The way down to the garage shows only with the two highest garages. First sizes, not engineered.
- `versions/`: older copies. To undo the road work completely, copy
  `versions/index before roads.html` over `index.html`.
  `versions/index before main bedroom.html` is the viewer before the lowered floor and the main bedroom.
  `versions/index before beam styles.html` is the viewer before the Beams row.
  `versions/index before grid doors.html` is the viewer before the five grid doors.
  `versions/index before standard panels.html` is the viewer before the standard panel and the higher roof.
  `versions/index before low walls under windows.html` is the viewer when the bedroom and corridor windows reached the floor.
  `versions/index before fireplace.html` is the viewer before the wall fireplace.
  `versions/index with pale brick fireplace.html` is the first fireplace, in pale brick.
  `versions/index before double column.html` is the viewer before the double column.
  `versions/index before flat roof.html` is the viewer before the flat roof and the longer beams.
  `versions/index before two-slope roof.html` is the viewer with the flat roof, before the two-slope one.
  `versions/index before steel tube roof.html` is the viewer before the steel tube version of the trusses.
  `versions/index before longer south beams.html` is the viewer when the beams were longer at the north end only.
  `versions/index before filler strips.html` is the viewer with the flat timber on the concrete, before the filler strips.
  `versions/index before lower short beams.html` is the viewer before the second beam under the short end beams.
  `versions/index before wood truss roof.html` is the viewer before the four slopes on wood trusses.
  `versions/index before concrete grid roof.html` is the viewer before the concrete grid roof.
  `versions/index before wider grid roof.html` is the viewer before the grid roof with the wider overhang on two sides.
  `versions/index before doors outside columns.html` is the viewer before the Doors row.
  `versions/index before concrete fireplace.html` is the viewer before the gray concrete fireplace, with the brick chimney in its first place.
  `versions/index with glass shelves option.html` also has the gray wall with glass behind the shelves.
  `versions/index before wide garden.html` is the viewer before the wide garden.
  `versions/index before new main plan.html` is the viewer when it still opened with the bedroom plan.
  `versions/index before toilet curtain.html` is the viewer before the curtain at the toilet window.
  `versions/index with three-pane windows.html` is the viewer before the window strips four panes high: a big front window and two narrow back windows, three panes high.
  `versions/index before new windows.html` is the viewer before the narrow back windows and the moved front window of the plan without the bedroom.
  `versions/index before plan choice.html` is the viewer before the Plan row.
  `versions/index before menu line.html` is the viewer with all the rows of choices along the bottom.
  `versions/index before highest garage.html` is the viewer before that last garage was added.
  `versions/index before grass roof garage.html` is the viewer before the curved garage.
- `road options/`: the maps used to compare the roads.
- `Mountain house.json`: the editable project for Pascal Editor (github.com/pascalorg/editor).
  Run `npx @pascal-app/cli editor` (needs Node.js), create a project, then Settings > Load build.
- `Pascal *.png`: pictures of the project in Pascal.
- `source/`: scripts that made the files, kept for reference.
  `geom.py` traces the plans and shapes the ground, `build.py` writes the Pascal project,
  `push.mjs` and `mcp.mjs` load it into a local Pascal, `scene.js` and `main.js` are the viewer.
  `pts.npz` holds the survey contour points. `roads.py` makes the road options and `roads.json` holds them,
  each as a separate patch on the same ground. Paths inside the scripts point to the machine
  they were written on, so they need editing before they run elsewhere.

To rebuild the viewer: `npm i three@0.180.0 esbuild` in `source/`, then
`npx esbuild main.js --bundle --minify --format=iife --loader:.jpg=dataurl --outfile=out.js`, and put `out.js` in place of the
first script in `index.html`. `geom.json` holds the traced ground and rooms.

The roads and the beam styles are in the viewer only, not in the Pascal project.

Assumed, not measured: the floor levels (5.87 m between floors, 4 m in the earlier lower floor), wall and roof heights, and the ground
beyond the surveyed area. The viewer and the Pascal project are separate, so a change in one
does not update the other. This is a design model, not construction documents.

## Main room at Camilo's position (26 Dec 2026)
- Lower floor, "New: your main room plan": the walls of `floor plans/MainRoom.json` (main room, hall, lifts, stairs), main room floor 5.87 m below the house.
  The current road is filled back in, so the mountain runs over the flat roof. The patio is flat, about 80 m2, to about 8 m from the glass.
  Its curved wall is 10 cm above the ground, up to 3.8 m tall beside the glass and a 10 cm lip at the front. Not engineered.
- `source/mainroom_ground.py` makes `source/lower2.json` from the plan (it replaces `lower2_ground.py` for this version; paths need editing).
- `versions/index before your main room plan.html` is the viewer before this change.

## 10 m between garage and house (26 Dec 2026)
- By Camilo's choice: house floor at 1,541.4 m (the hilltop flattened 0.6 m lower), highest garages at 1,531.4 m, main room floor halfway at 1,536.4 m. In the viewer the house stays at 0, so the natural ground is 0.6 m higher, the highest garages are at -10 and the middle floor at -5.
- All other choices keep their real heights. Script: `source/levels_10m.py`. Before this change: `versions/index before keeping only chosen options.html` and `versions/source before keeping only chosen options/`.

## Road, Doors and Roof show only the chosen options (26 Dec 2026)
- Road: highest, planted roof. Doors: outside the columns. Roof: wood trusses, concrete grid (normal and wider). All other menus are unchanged. The page opens with concrete beams.
- The removed choices are in `versions/index before keeping only chosen options.html` (old 11.74 m levels).

## Open parking further north (26 Dec 2026)
- Road menu, "New: open parking, further north": no roof, garage floor -10 (1,531.4 m), 6 m drive with two parked cars at the flat end, a 4 m turn bay toward the hill, stone walls, a walk to the lift. The planted-roof garage is still the other choice. Script: `source/open_parking.py`.
- Not engineered. The turn has not been checked with a real truck path.
- Later the same day: the road up to this parking is one lane, 3.5 m, 4.5 m on the bend. The parking stays 6 m.

## Round yard and gallery tunnel (2026-12-25, evening)
Road menu, "New: round yard and gallery tunnel". Built from floor plans/Parking straight tunnel.json
(tunnel moved 3.1 m west, clear of the two house columns). Parking floor 1,531.4, yard 14 m clear,
road 6 m at about 16%, tunnel 3.9 m wide. It replaces the earlier "open parking, further north".
Script: source/open_parking.py (start from the geom.json in versions/source before round yard).
Not engineered. The page before this change is versions/index before round yard.html.

## Smoother curves and shaped entrance (2026-12-25, about 22:00)
Camilo's edited lines of "Parking straight tunnel", with the two bends at the tunnel mouth widened (the mouth is now
at v 38.5). The hill above the entrance is shaped to about 1 m of soil over the tunnel and the wall tops follow it.
Camilo's lines as they were: versions/source before smoother curves/theirs.json.

## One smooth wall and porch roof (2026-12-25, about 22:10)
Camilo's plan with the front edge of the extended tunnel roof, smoothed into one outline. Wall top is one smooth line
following the hill; the tunnel roof reaches the front curve (no column), with about 1 m of soil on it.
Script: source/open_parking.py, needs outline.json beside it. Not engineered: the front beam spans about 9 m on a curve.
Camilo's lines as drawn: versions/source before porch roof/theirs.json.

## Hill above the tunnel closed (2026-12-25, about 22:20)
The trench above the tunnel is now one rounded surface from the house terrace down to the wall top.

## Forest walk and tower (2026-12-26)
Road menu choice "Newest: forest walk and tower"; views Forest walk, Reception, Arriving at the top.
Source: source/entrance.py (ground, run after geom.json, reads the "Parking straight tunnel" plan) and source/entrance.js (walk, reception, tower).
Not engineered. Backup of the page before it: versions/index before forest walk.html.

## Entrance: round yard and floating path (2026-12-26, replaces the forest walk and tower)
Road menu "Newest: entrance, round yard and floating path". Lines come from floor plan "Entrance - round yard":
source/entrance.py "../floor plans/Entrance - round yard.json" (run on geom.json), then source/entrance.js draws the stair core.
Page before it: versions/index before organic entrance.html. Not engineered.

## 2026-12-26: entrance with the roof only over the buried end
Road choice "Newest: entrance, round yard and stone walk". Open walk with its floor on the ground; a roof only over the last
4 m before the stairs, up to the hill contour at roof height, soil put back, 15 cm lip. Stair block: two 5 m climbs of 29 steps,
three flights each, with landings; it is 7.0 m long (0.8 m more than drawn, so the last flight does not run into the lift).
Built from floor plan "Entrance - roofed corridor" by source/entrance.py and entrance.js. Previous page:
versions/index before buried roof.html. Not engineered; drainage behind the lip is not drawn in the model.

## 2026-12-27: road to the stairs (opens by default)
Road menu "New: road to the stairs". From the street, a wide first bend, a 6 m road along the forest side (14%, 10% in the first bend) to a
12 m roundabout level with the lift door, and a 4 m walk under a small roof with the hill put back on it. Same stair block as the
round yard entrance. Built from floor plan "RoadToStairs - adjusted" by source/stairsroad.py (run after entrance.py; heights and centre
line in source/road-line.json), drawn by source/entrance.js. Cut about 375, fill about 365 m3. Not engineered.
The browser remembers the road under a new name (road-main at that time), so every browser started once with this one.
Page before it: versions/index before road to the stairs.html.

## 2026-12-27: turned stairs box, house beside it (opens by default)
Road menu "New: turned stairs box, house beside it". The house stands 2.25 m further east and shares a wall with a stairs and lift box of
7.5 x 5.4 m, long side east-west. You walk in facing the lift; 5 first steps, then two lines of stairs (12 + 12 to the bedroom level, 14 + 15 to the
top). Lift and stairs end in a glazed resting area at the east end; a 1.5 m sidewalk hangs from the south wall and reaches the pool terrace. No
half-round deck. The house has no stairs or lift of its own in this choice (`source/plan-moved.json`), its toilet window looks south, and the
garden moves with it. The other road choices keep the house in its old place. The plan with the bedroom does not fit this box, so choosing one changes the other.
Floor plans: "House against the stairs box" and "RoadToStairs - turned box". Road and ground: source/turnedbox.py (run after stairsroad.py);
box: source/turnbox.js; house move: MOVE in source/house.js and scene.js. Cut about 340, fill about 365 m3 for the road. Not drawn: the way from the box to the
bedroom floor. Not engineered. The browser remembers the road under a new name (road-box). Page before it: versions/index before turned stairs box.html.

## Real view from the hilltop (27 Dec 2026)
- View menu, "Landscape": "New: real view, from the hilltop photos" (opens first since 27 Dec 2026) or "Drawn hills". The browser remembers the choice.
- The real view is `source/real-view.jpg` (8192 x 1934), photos 1 to 7 from `PanoramicPhotos/` joined into a full turn with the haze reduced, and `source/realview.js` puts it behind the model. Photo 8 is a zoom from another hour and is not used. The picture starts at compass 60 degrees. Its directions come from matching the photos and from the sun, not from a compass.
- The near ground, posts, bushes and thin trees in the photos were removed. The lower slopes they hid are filled in with forest from the same photos, so that part is not real.
- The drawn ground turns into the photo between 150 and 290 m from the house. The sun stands where it stood in the photos (compass 241, 28 degrees high). Dusk shows the drawn hills; daylight brings the chosen view back.
- Scripts for the picture: `source/real-view/high-res/`, run in the order ba2, blend, dehaze2, ph1, clean2 (paths need editing). The scripts one folder up made the first, smaller picture.
- Before the real view: `versions/index before real view.html`. With the first, softer picture: `versions/index before sharper view.html`.
