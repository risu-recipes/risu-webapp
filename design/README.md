# Design screens

Phone mockups of every screen in the self-hosted version, one file per screen. They are the
visual target for the work in [docs/screens.md](../docs/screens.md); the shared parts (buttons,
segmented control, danger styles, stepper, recipe card, list rows, sheet) are documented on
`Main.dc.html`.

The files come from a design canvas and load a small runtime (`support.js`) that is not part of
this repo, so open them as source rather than in a browser. `AppHeader.dc.html` and
`TabBar.dc.html` are shared parts imported by the other screens.

Implementation follows the [coding guidelines](../docs/coding-guidelines.md): HeroUI components
first, small differences from the mockups are fine.
