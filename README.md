# Fighting Bear

An armoured polar bear fights wolves, sharks and an armed orca to get home to his cubs. Built with three.js; every animal, sound and block of ice is generated in code.

## Play

| | |
|---|---|
| Move | WASD or arrow keys |
| Aim and fire | Mouse, left click |
| Plasma blast | Right click or F |
| Two-paw slam | E |
| Roar | Q |
| Jump, dash | Space, Shift |
| Pause, sound | P, M |

On phones and tablets: the left thumb moves, the right thumb fights. Hold Fire to shoot the nearest enemy, or drag it to aim.

Needs a browser with WebGL 2 (Safari 15 or later on iPhone).

## Develop

```sh
npm install
npm run dev
npm test
npm run build
```

`src/sim` holds the game rules and runs without graphics, so tests can play whole levels. `src/view` draws it. Every push to `main` runs the tests and publishes the game to GitHub Pages.

## License

[MIT](LICENSE)
