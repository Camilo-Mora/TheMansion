# Floor planner

`index.html` is the floor planner page. The plans themselves are in `Pascal/floor plans`, one `.json` file per plan.

- **Save** writes into `Pascal/floor plans` (Chrome or Edge). The first time, choose that folder.
- Then commit and push, so that the website shows the change.
- `index.json`, next to the plans, is the list the website reads. Save keeps it up to date.
- `index.html` is built from `3d/src/floor`. Do not edit it by hand. `npm run build` inside `3d` rebuilds it, and GitHub does it too on every push.
- The plans are independent from the mountain viewer. All plans share its map position: `u` = metres east, `v` = metres north, so floors line up.
- "Show the mountain levels" draws the survey height lines behind the plan. `3d/src/floor/contours.py` makes them from the drawing in `3DModel`.
