# Floor plans

One `.json` file per plan. Open `index.html` here, or press **Floor** on the main page.

- **Save** writes into this folder (Chrome or Edge). The first time, choose this `FloorPlans` folder.
- Then commit and push, so that the website shows the change.
- `index.json` is the list of plans the website reads. Save keeps it up to date.
- `index.html` is built from `3d/src/floor`. Do not edit it by hand. `npm run build` inside `3d` rebuilds it, and GitHub does it too on every push.
- The plans are independent from the mountain viewer in `Pascal`. All plans share its map position: `u` = metres east, `v` = metres north, so floors line up.
