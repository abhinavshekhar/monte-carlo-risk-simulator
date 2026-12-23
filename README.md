# Monte Carlo Risk Simulator

A modular, client-side quantitative drafting workbench that runs thousands of stochastic market paths to visualize investment volatility, sequence-of-returns risk, and financial outcomes.

## Project Structure

```text
monte-carlo-risk-simulator/
├── index.html          # Main layout, controls, canvases, and milestone table
├── css/
│   └── styles.css      # Swiss drafting-paper & terminal themes + typography switchers
├── js/
│   ├── engine.js       # GBM & Fat-Tail (Student-t) Monte Carlo simulation engine
│   ├── charts.js       # High-DPI Fan Chart, Histogram & Depletion Risk renderers
│   ├── sequence-lab.js # Interactive draggable Sequence-of-Returns Bar Lab
│   └── app.js          # UI controller, drag interactions, Baseline A/B & CSV export
└── README.md
```

## How to Run

Open `index.html` directly in any modern web browser (no build step or server required).

## Key Features

- **Google Font Specimen Switcher**: Switch live between *Editorial Ink* (`Instrument Serif`), *Kinetic Swiss* (`Syne`), and *Broadsheet* (`Newsreader`).
- **Paper / Phosphor Terminal Theme**: One-click light drafting-paper vs. dark terminal theme.
- **Direct Canvas Manipulation**: Drag the Red Black Swan Shock Pin across the timeline and drag the Blue Goal Handle vertically on the right axis.
- **Sequence-of-Returns Risk Lab**: Drag individual year return bars up/down to compare forward vs. reversed return ordering under withdrawals.
- **Baseline A/B Snapshots & CSV Export**: Pin a baseline scenario to compare live deltas and export percentile milestones as CSV.
