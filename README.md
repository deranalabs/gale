[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/deranalabs/gale/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/deranalabs/gale/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# GALE

A first-person voxel archipelago where the wind owns the world. You start on Driftwood Cay
beside a small driftwood hut, with three islands in sight across the water, and nothing you
build stays up by itself: every block you place is a bet on which way the next wind blows.

## The wind decides what is worth building

The whole world shares one live wind direction and strength, shown on the HUD vane and
strength bar, and the forecast names the next two winds and what each one threatens. That is
the game's only real clock, and every system reads it:

- **Windmills bank the gust.** A windmill charges while strong wind blows. The charge is a
  multiplier on every seed you catch, so the run rewards building early and catching during
  a storm, not after it.
- **Windbreaks make square cover.** A breakweave block shelters the 5x5 column around it, and
  blocks inside that square do not erode. A wall of it turns a squall into a safe window.
- **Light blocks blow away.** Glass and driftwood stand only while something solid holds them
  or something heavy touches them. A glass roof is fine until its middle is unsupported; then
  GALE FRONT starts taking panes off it one at a time.
- **Shelter is survival.** A roof overhead or breakweave cover stops storm heart drain. Standing
  in the open during a storm costs hearts, and hearts are the run.
- **Tailwind is travel.** In TAILWIND, a jump plus held jump becomes a glide. Ride it to the
  next isle and every isle you discover multiplies your score from then on.

Each full tour of the six winds is a cycle. Cycles close with a pick-one-of-three upgrade and
open with three fresh contracts; each cycle's storms hit harder. Contracts are checked live,
save one: "End the cycle with the starter hut whole" is paid only when the cycle closes with
the hut still standing, and fails the moment a hut block breaks.

## Run it

Node 22 or newer, no install and no build step:

```sh
node serve.ts
```

Then open <http://localhost:8080> in desktop Chrome. The game is plain static files under
`game/` with three.js vendored under `game/vendor/`, so it loads offline and makes no network
requests at runtime. Use `node serve.ts --port 9000` for another port.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrows | walk (hold `Shift` to sprint) |
| mouse | look (click the canvas to lock the pointer) |
| `space` | jump; hold in TAILWIND while falling to glide |
| left click | break the highlighted block |
| right click | place the selected block |
| `1`–`6` / mouse wheel | pick stone, driftwood, skyglass, breakweave, windmill or ember lamp |
| `esc` | release the pointer |

## The six winds

| Wind | What it does |
| --- | --- |
| **ZEPHYR** | Gentle, safe building window. Nothing erodes and hearts recover. |
| **CROSSWIND** | Moderate side-on wind. Seeds drift fast across the lanes; still no erosion. |
| **GALE FRONT** | Strong and eroding. Unanchored light blocks come loose; roofs and breakweave keep hearts. |
| **SQUALL** | Low visibility, heavy erosion and fast heart drain, and the best windmill charge. |
| **THE EYE** | Dead air. Gliding fails, the lanes go still, and a few rare seeds hover where they were born. |
| **TAILWIND** | The glide wind. Jump and hold to ride it to the next isle for a score multiplier. |

## Screenshot scenes

Staged scenes for documentation run on the same systems as play, with hearts pinned and the
camera held still:

- `?shot=cover` — GALE FRONT on the hut, two windmills, a breakweave wall and panes tearing off
- `?shot=build` — TAILWIND with a shelter being raised under breakweave cover
- `?shot=title` — the title screen
- `?shot=over` — a completed run with score, storms and contracts produced by the systems
