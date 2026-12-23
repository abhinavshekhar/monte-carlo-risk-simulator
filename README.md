# Monte Carlo Risk Simulator (Fixed)

A modular, client-side quantitative drafting workbench that runs thousands of stochastic market paths to visualize investment volatility, sequence-of-returns risk, and financial outcomes.

## Project Structure

```text
monte-carlo-risk-simulator/
├── netlify.toml        # Static publish config for Netlify
├── index.html          # Main layout, controls, canvases, and milestone table
├── css/
│   └── styles.css      # Swiss drafting-paper & terminal themes (overflow fixed)
├── js/
│   ├── engine.js       # GBM & Fat-Tail (Student-t) Monte Carlo simulation engine
│   ├── charts.js       # High-DPI Fan Chart, Histogram & Depletion Risk renderers
│   ├── sequence-lab.js # Interactive draggable Sequence-of-Returns Bar Lab
│   └── app.js          # UI controller, log-aware drag handles, Baseline A/B & CSV export
└── README.md
```

## Included Fixes

- **Sidebar Overflow Fixed (`css/styles.css`)**: Added `min-width: 0` on grid tracks/containers and `width: 100%` on inputs so `01. PARAMETERS` no longer bleeds under the main stage.
- **Histogram & Currency Fixes (`js/charts.js`, `js/engine.js`)**: Returned `p90Terminal` properly, replaced hardcoded `$0` with the active currency symbol, and clamped the Red Black Swan Shock Pin badge inside the plot width.
- **Fan Chart Interaction Fixes (`js/app.js`)**: Log-scale-aware Goal handle dragging, `preventDefault()` on drag start, Race-safe sample path spotlighting, resize/null guards, and a startup `try/catch`.
- **Netlify Config (`netlify.toml`)**: Configured `publish = "."` for zero-build static hosting.
