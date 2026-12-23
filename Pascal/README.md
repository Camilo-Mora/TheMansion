# Mountain house: viewer and Pascal project

- `index.html`: the 3D viewer. One self-contained file, for viewing only.
- `Mountain house.json`: the editable project for Pascal Editor (github.com/pascalorg/editor).
  Run `npx @pascal-app/cli editor` (needs Node.js), create a project, then Settings > Load build.
- `Pascal *.png`: pictures of the project in Pascal.
- `source/`: scripts that made the files, kept for reference.
  `geom.py` traces the plans and shapes the ground, `build.py` writes the Pascal project,
  `push.mjs` and `mcp.mjs` load it into a local Pascal, `scene.js` and `main.js` are the viewer.
  `pts.npz` holds the survey contour points. Paths inside the scripts point to the machine
  they were written on, so they need editing before they run elsewhere.

Assumed, not measured: 4 m between the two floors, wall and roof heights, and the ground
beyond the surveyed area. The viewer and the Pascal project are separate, so a change in one
does not update the other. This is a design model, not construction documents.
