# Mountain house: viewer and Pascal project

- `index.html`: the 3D viewer. One self-contained file, for viewing only.
  The Road row switches between: none, current road, new road with truck platform, new road
  with garage, a higher garage, the highest garage (pushed in close to the house), the same with a curved
  planted roof, and west parking. "None" is the untouched mountain.
  The Beams row switches between: the current steel beam on a seat, a steel beam bolted to the side of
  the column, and concrete beams. In the two new styles the doors slide under the beam.
  "Beams and doors" is the view that shows them. Beam sizes are estimates, not engineered.
- `versions/`: older copies. To undo the road work completely, copy
  `versions/index before roads.html` over `index.html`.
  `versions/index before beam styles.html` is the viewer before the Beams row.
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
`npx esbuild main.js --bundle --minify --format=iife --outfile=out.js`, and put `out.js` in place of the
first script in `index.html`. `geom.json` holds the traced ground and rooms.

The roads and the beam styles are in the viewer only, not in the Pascal project.

Assumed, not measured: 4 m between the two floors, wall and roof heights, and the ground
beyond the surveyed area. The viewer and the Pascal project are separate, so a change in one
does not update the other. This is a design model, not construction documents.
