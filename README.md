# Monte Carlo Risk Simulator

A modular, client-side quantitative drafting workbench that runs thousands of stochastic market paths to visualize investment volatility, sequence-of-returns risk, and financial outcomes.

## Project Structure

```text
monte-carlo-risk-simulator/
├── netlify.toml        # Static publish config for Netlify
├── index.html          # Main layout, controls, canvases, and milestone table
├── css/
│   └── styles.css      # Swiss drafting-paper & terminal themes
├── js/
│   ├── engine.js       # Seeded GBM & fat-tail (Student-t) simulation engine, input checks
│   ├── currency.js     # Exchange rates and conversion
│   ├── charts.js       # High-DPI fan chart, histogram & depletion risk renderers
│   ├── sequence-lab.js # Draggable sequence-of-returns bar lab
│   └── app.js          # UI controller, drag handles, baseline A/B & CSV export
├── tests/              # Unit tests (Node's built-in test runner)
└── README.md
```

## Running It

There is no build step and nothing to install. Open `index.html` in a browser, or serve the folder:

```sh
python3 -m http.server 8000
```

Run the tests with a current version of Node.js:

```sh
node --test
```

## How It Behaves

- **Repeatable randomness**: each path has its own seeded random stream, so changing a setting replays the same markets. Differences from a pinned baseline therefore come from your change, not from resampling. **Resample Universe** draws a new set of markets.
- **Currency conversion**: changing the currency converts every amount. Rates come from the [Frankfurter API](https://frankfurter.dev) and are kept in the browser for 12 hours. If the service can't be reached, the app uses the last saved rates, or built-in rates from 26 December 2026. The rate date is shown under the currency menu. Only the rate request leaves the browser; the amounts you enter do not.
- **Sequence lab**: starts from the simulator's median balance at the end of the accumulation years and takes out the annual withdrawal each year. In nominal mode, the first withdrawal is inflated to that year and then held level.
- **Asset mix**: moving a weight sets the expected return and volatility. You can still adjust both by hand afterwards.

This is a statistical simulation only, not financial advice.
