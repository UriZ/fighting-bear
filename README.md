# Fighting Bear

An armoured polar bear fights wolves, sharks and an armed orca to get home to his cubs, then does it again on a snowboard, past penguins and the Walrus King, then under the ice with a mini sub, among electric eels, then across the open sea on a jet ski, with a scarred white whale in the way, and last through an ice cave, where evil seals and a sabre-toothed snow leopard live. After that come the sky, a volcano, Mars, an avalanche and a giant wave. Then it's the cubs' turn: three of them go through a snowy pine forest, past marmots and evil squirrels, to save him. And in the last level he straps a jet to every paw and flies through the storm clouds, against gulls, eagles and white dragons. Built with three.js; every animal, sound and block of ice is generated in code.

## Play

| | |
|---|---|
| Move | WASD or arrow keys |
| Aim and fire | Mouse, left click |
| Plasma blast | Right click or F |
| Two-paw slam | E |
| Switch weapon | 1 to 7, R or mouse wheel |
| Switch cub, in Save Papa! | 1 to 3, R or mouse wheel |
| Heat-seeking missiles, once found | Aim until the red lock, then fire |
| Infrared shades, once found | V |
| Shock belt, once found | B |
| Roar | Q |
| Jump, dash | Space, Shift |
| Dive, swim up (any water) | Hold C, Space |
| Pause, sound | P, M |

Weapons have to be earned: some are frozen in ice, some are carried by enemies, some float beyond a jump, and one is stuck in a cave roof.

In Save Papa! you play one cub and the other two fight along. Each has a big move on right click: a snowball storm, a rolling snow boulder or a belly slide. A cub who is knocked out rests for a while, then gets up again. Get the Marmot King to roll into a tree.

On the snowboard and the jet ski: left and right steer, down brakes, Space jumps. In the air, hold left or right to spin, up or down to flip, and press E to grab the board.

In the jet suit, in Rocket Paws: the direction keys fly him, and you can see his arms and legs do the steering. Space is a rocket punch, straight through whatever is in the way, and Shift is a corkscrew that nothing can hit. Fly through the rings for speed and a little health. When the big dragon breathes in, get out of the way; when he's out of breath, hit him.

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
