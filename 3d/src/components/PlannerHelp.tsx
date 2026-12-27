import React, { useState } from 'react';

const ROWS: Array<[string, string]> = [
  ['Mouse wheel', 'Zoom in or out where the mouse is'],
  ['Drag an empty area', 'Move the plan (also right button, or Space)'],
  ['Shift + click', 'Add a line to the selection, or take it out'],
  ['Shift + drag', 'Select several things with a box'],
  ['Several selected', 'Drag to move, round handle to rotate, or the flip buttons. Only what is selected changes'],
  ['Click', 'Select. Click an empty area to deselect'],
  ['Drag a wall', 'Slide it; joined walls follow'],
  ['Drag a corner', 'Move it; pink lines show what it lines up with'],
  ['Right-click a curve dot', 'Delete that node'],
  ['Hold S', 'No snapping while you drag, rotate or draw'],
  ['W', 'Draw walls: click each corner, or press and drag'],
  ['Number, Enter', 'Exact length in metres while drawing'],
  ['Esc or right click', 'Finish drawing'],
  ['F', 'Show the whole plan'],
  ['Delete', 'Remove what is selected'],
  ['Ctrl+Z, Ctrl+Y', 'Undo, redo'],
];

/** "?" button of the Floor planner with the mouse and keyboard controls */
export const PlannerHelp: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ps-zoom-btn" aria-expanded={open} title="Mouse and keyboard controls" onClick={() => setOpen(!open)}>
        ?
      </button>
      {open && (
        <dl className="ps-help">
          {ROWS.map(([k, t]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{t}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
};
