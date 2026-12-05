# Smooth Moves localhost browser report

On a machine with Node, npm and Chromium, run from the repo root:

```sh
npm ci --prefix tools/coverage --ignore-scripts
npm ci --prefix .github/browser-coverage --ignore-scripts
CHROMIUM_EXECUTABLE=/path/to/chromium node .github/browser-coverage/report.cjs
```

Omit CHROMIUM_EXECUTABLE if Chromium for the locked Playwright version is
installed. The report combines the existing Node scenarios with real browser
checks for a delayed sensor grant, opt-out before the grant returns, a denial,
and keyboard-only play after the denial. Browser permissions and sensor events
are simulated, no hardware is accessed, and only localhost is served.
The report is opt-in and does not edit the shipped app or CI.
