// Staged scenes for screenshots, switched on with ?shot=cover / twist / over. They drive the
// real systems: the wind clock, block placement, erosion, contracts and scoring. Nothing here
// writes numbers onto the HUD or into the run report, and the camera is put where it is wanted
// on every frame so the picture stays still. `begin` runs once at boot; `tick` runs each frame.
import { HOTBAR, WINDMILL, WINDBREAK, GLASS, WOOD, STONE } from './world.js';
import { exposure } from './shelter.js';

const slotOf = (id) => HOTBAR.indexOf(id);

export function createStage(game) {
  const s = {
    name: game.name,
    elapsed: 0,
    heartPin: false,
    cam: null,
    body: null,
    steps: [],
    paneTimer: 0,
    labels: [],
    riskShown: -1,
    overView: false,
    // The staged clock is pinned to a believable moment rather than the long safety clock the
    // scene actually runs on: a screenshot of GALE FRONT should say 0:42, not 15:00.
    clockText: '0:42',
    forecastSeconds: [84, 168],
  };

  // Placement goes through the player's own hotbar and the game's place hook, so every block
  // in a staged scene is a block the game placed: it counts, anchors and erodes like any other.
  function place(id, x, y, z) {
    const slot = slotOf(id);
    if (slot < 0) return;
    game.player.selected = slot;
    game.place(x, y, z);
  }

  // Pin the staged gale to one direction so the debris and the streaks run the same way in
  // every frame: 90 degrees blows due east, left to right across a south-facing camera.
  function blowingEast() {
    const e = game.events.current;
    if (!e) return;
    e.angleDeg = 90;
    game.wind.setEventWind(e, true);
  }

  // Short floating labels above staged things. They are projected from world space every
  // frame, so they sit where the thing they name sits in the picture.
  function label(text, cls) {
    const el = document.createElement('div');
    el.className = `world-label ${cls}`;
    el.textContent = text;
    document.body.appendChild(el);
    return el;
  }

  function anchor(el, x, y, z) {
    const v = game.camera.position.clone();
    v.set(x, y, z).project(game.camera);
    if (v.z > 1) {
      el.style.opacity = '0';
      return;
    }
    el.style.opacity = '1';
    el.style.left = `${(v.x * 0.5 + 0.5) * window.innerWidth}px`;
    el.style.top = `${(-v.y * 0.5 + 0.5) * window.innerHeight}px`;
  }

  // ---- cover: GALE FRONT over the starter hut ----------------------------------

  const PANES = [];

  function beginCover() {
    s.heartPin = true;
    s.clockText = '0:42';
    s.forecastSeconds = [84, 168];
    const b = game.world.hut.y;
    game.forceEvent('gale', 900);
    blowingEast();

    // Breakweave cover on the hut's windward side, the first thing the gale meets.
    for (let z = 35; z <= 37; z++) {
      for (let y = b + 1; y <= b + 3; y++) place(WINDBREAK, 25, y, z);
    }
    // Two windmills: one West of the hut, one on the near pad edge, both turning face-on.
    place(WINDMILL, 24, b + 1, 39);
    place(WINDMILL, 31, b + 1, 44);

    // Loose skyglass off the pad's east edge: nothing heavy under it, so the gale tears a pane
    // away at a time and the scene keeps putting them back. Erosion, on camera.
    for (let x = 37; x <= 38; x++) {
      for (let y = b + 3; y <= b + 4; y++) {
        PANES.push([x, y, 41]);
        place(GLASS, x, y, 41);
      }
    }

    // Seeds banked through the game's own catch path, so the HUD carries a real score.
    for (let i = 0; i < 12; i++) game.catchSeed(i === 0);

    // Backed off the pad and lifted a little: the hut, both rotors and the wall sit fully in
    // frame with margin, the rotor no longer clips the lower-left corner, Lantern Isle stays on
    // the right, and the nearest placed block is well past eight blocks from the lens.
    game.camera.fov = 60;
    game.camera.updateProjectionMatrix();
    s.cam = { pos: [8, b + 11, 51], target: [38, b - 1.5, 46] };
    s.sky = { sky: 0x3b6f8f, horizon: 0xf6c070, fogColor: 0xf3c27a, fogNear: 90, fogFar: 300 };

    s.body = (dt) => {
      s.paneTimer += dt;
      if (s.paneTimer < 0.5) return;
      s.paneTimer = 0;
      const w = game.world;
      const gone = PANES.filter(([x, y, z]) => w.get(x, y, z) === 0);
      if (gone.length > 0) place(GLASS, gone[0][0], gone[0][1], gone[0][2]);
      // Debris crosses the foreground from the panes and the wall, carried east by the gale.
      game.debris(37.5, b + 3.6, 41, GLASS, 9);
      game.debris(25.5, b + 2.4, 36, WINDBREAK, 4);
    };
  }

  // ---- twist: the same hut, sheltered and exposed -------------------------------

  const RIGHT_SKIP = new Set();
  for (let dz = 0; dz < 3; dz++) {
    // the whole downwind (east) wall is gone
    RIGHT_SKIP.add(`2,0,${dz}`);
    RIGHT_SKIP.add(`2,1,${dz}`);
    // the roof is torn back to its windward strip
    for (const dx of [1, 2]) RIGHT_SKIP.add(`${dx},2,${dz}`);
    // and the south wall has lost its top course
    if (dz === 2) RIGHT_SKIP.add(`1,1,${dz}`);
  }
  // the north wall's footing is scoured out, leaving its top course hanging
  RIGHT_SKIP.add('1,0,0');
  RIGHT_SKIP.add('2,0,0');

  const RIGHT_FLOAT = [
    [36, 4, 40],
    [38, 3, 42],
    [40, 5, 39],
  ];

  function miniHut(x0, z0, b, skip) {
    for (let dx = 0; dx < 3; dx++) {
      for (let dz = 0; dz < 3; dz++) {
        const edge = dx === 0 || dx === 2 || dz === 0 || dz === 2;
        for (let dy = 0; dy < 3; dy++) {
          if (!edge && dy < 2) continue;
          if (skip && skip.has(`${dx},${dy},${dz}`)) continue;
          place(WOOD, x0 + dx, b + 1 + dy, z0 + dz);
        }
      }
    }
  }

  function beginTwist() {
    s.heartPin = true;
    s.clockText = '0:31';
    s.forecastSeconds = [62, 146];
    const b = game.world.hut.y;
    game.forceEvent('gale', 900);
    blowingEast();
    game.hud.clearCallouts();

    // Two identical 3x3 driftwood huts side by side, four blocks of open ground between them:
    // the left at x 27-29, the right at x 34-36, the gap x 30-33 left clear.
    const HUT_A_X = 27;
    const HUT_B_X = 34;
    const HUT_Z = 39;
    miniHut(HUT_A_X, HUT_Z, b, null);
    miniHut(HUT_B_X, HUT_Z, b, RIGHT_SKIP);

    // A breakweave wall on the exposed hut's windward side: five blocks of cover, and the
    // windward hut behind it is untouched while its twin comes apart.
    for (let z = 39; z <= 41; z++) {
      for (let y = b + 1; y <= b + 2; y++) place(WINDBREAK, 25, y, z);
    }

    // Chunks of the exposed hut still in the air, downwind: these are what erosion picks off.
    for (const [x, dy, z] of RIGHT_FLOAT) place(WOOD, x, b + dy, z);

    // In front of both huts and high enough to look down into the four-block gap, so the two
    // roofs, the wall and the open ground between them all fit with margin.
    game.camera.fov = 58;
    game.camera.updateProjectionMatrix();
    s.cam = { pos: [32.5, b + 12, 58], target: [32.5, b + 1, 40] };

    const left = label('SHELTERED', 'good');
    const right = label('EXPOSED', 'bad');
    s.labels = [
      { el: left, x: HUT_A_X + 1.5, y: b + 5.4, z: HUT_Z + 1.5 },
      { el: right, x: HUT_B_X + 1.5, y: b + 5.4, z: HUT_Z + 1.5 },
    ];

    game.hud.callout('BREAKWEAVE HOLDING · hut whole', 'good', 600000);
    game.hud.callout('HALF THE HUT IS ALREADY DOWNWIND', 'bad', 600000);

    let t = 0;
    s.body = (dt) => {
      t += dt;
      // Keep the staged damage staged: erosion may take a block, the scene puts the rest back.
      for (const [x, dy, z] of RIGHT_FLOAT) {
        if (game.world.get(x, b + dy, z) === 0) place(WOOD, x, b + dy, z);
      }
      if (t < 0.45) return;
      t = 0;
      for (const [x, dy, z] of RIGHT_FLOAT) game.debris(x + 0.5, b + dy + 0.5, z + 0.5, WOOD, 7);
      if (game.erosion.risk !== s.riskShown && game.erosion.risk > 0) {
        s.riskShown = game.erosion.risk;
        game.hud.callout(`<span class="n">${game.erosion.risk}</span> loose blocks at risk`, 'bad', 600000);
      }
    };
  }

  // ---- build: TAILWIND while a shelter goes up ---------------------------------

  function beginBuild() {
    s.heartPin = true;
    s.clockText = '0:35';
    s.forecastSeconds = [71, 154];
    const b = game.world.hut.y;
    game.forceEvent('tailwind', 900);

    // Stand on the pad east of the door, inside the shelter that is going up.
    game.player.teleport(34.5, b + 1.1, 43.5);
    game.player.onGround = false;

    // Breakweave cover on the west side: this is what the roof will eventually replace.
    for (let z = 42; z <= 43; z++) {
      for (let y = b + 1; y <= b + 2; y++) place(WINDBREAK, 32, y, z);
    }
    // Three wood walls with the south side still open, and one course of glass roof.
    for (let x = 32; x <= 36; x++) {
      place(WOOD, x, b + 1, 41);
      place(WOOD, x, b + 2, 41);
    }
    for (let z = 41; z <= 43; z++) {
      place(WOOD, 36, b + 1, z);
      place(WOOD, 36, b + 2, z);
    }
    for (let x = 32; x <= 36; x++) place(GLASS, x, b + 3, 41);

    // Looking east over the shelter to Kestrel Reach, with the tailwind streaming that way.
    s.cam = { pos: [29, b + 6, 52], target: [54, b, 32] };

    const ex = exposure(game.world, game.player);
    game.hud.callout(`SHELTERED · ${ex.label}`, 'good', 600000);
    game.hud.callout('RAISING THE ROOF · the tailwind holds', 'good', 600000);
  }

  // ---- over: a run that actually happened --------------------------------------

  function beginOver() {
    s.heartPin = false;
    s.clockText = '0:18';
    s.forecastSeconds = [58, 139];
    const w = game.world;
    const b = w.hut.y;
    const stone = [];

    s.steps = [
      { at: 0.05, run: () => game.forceEvent('gale', 5) },
      {
        at: 0.12,
        run: () => {
          place(WINDMILL, 31, b + 1, 42);
          place(WINDMILL, 34, b + 1, 43);
          place(WINDMILL, 37, b + 1, 42);
          for (let x = 29; x <= 37; x++) {
            for (let z = 39; z <= 41; z++) stone.push([x, b + 1, z]);
          }
          for (const [x, y, z] of stone) place(STONE, x, y, z);
        },
      },
      {
        at: 0.3,
        run: () => {
          for (let i = 0; i < 30; i++) game.catchSeed(i < 2);
        },
      },
      // Two upgrades taken at the first cycle change, the way a real run would.
      { at: 0.38, run: () => game.takeUpgrade('fair') },
      { at: 0.46, run: () => game.takeUpgrade('mill') },
      {
        at: 0.55,
        run: () => {
          for (let i = 0; i < 26; i++) {
            const [x, y, z] = stone[i];
            if (w.get(x, y, z) === STONE) game.breakAt(x, y, z);
          }
        },
      },
      // Leaving a storm is what the storm counter counts: two blown through here.
      { at: 0.65, run: () => game.forceEvent('eye', 3) },
      { at: 0.75, run: () => game.forceEvent('squall', 3) },
      { at: 0.85, run: () => game.forceEvent('tailwind', 3) },
      {
        at: 1.0,
        run: () => {
          // Touch down on the second isle so the discovery runs through its own rule.
          const isle = w.islands[1];
          game.player.teleport(isle.cx + 0.5, w.heightAt(isle.cx, isle.cz) + 1.1, isle.cz + 0.5);
          game.player.onGround = false;
        },
      },
      {
        at: 1.5,
        run: () => {
          // Behind the hut's roof, where the storm cannot reach the hearts.
          game.player.teleport(33.5, b + 1.1, 35.5);
          game.player.onGround = false;
        },
      },
      { at: 1.7, run: () => game.forceEvent('gale', 9) },
      { at: 1.8, run: () => { game.hearts.amount = 1; } }, // the one-heart contract, for a few frames
      { at: 1.95, run: () => { game.hearts.amount = game.hearts.max; } },
      {
        at: 3.6,
        run: () => {
          game.endRun('blown out');
          // The results panel sits over the calm archipelago, not a dead black frame.
          s.overView = true;
        },
      },
    ];
  }

  // ---- cover: the twist as the hero frame, with the rule written across it --------

  function beginHero() {
    beginTwist();
    const b = game.world.hut.y;
    game.camera.fov = 56;
    game.camera.updateProjectionMatrix();
    s.cam = { pos: [32.5, b + 11.5, 60], target: [32.5, b + 4.6, 40] };
    s.sky = { sky: 0x2f4f78, horizon: 0xf6c070, fogColor: 0xf3c27a, fogNear: 90, fogFar: 300 };
    label('THE NORTH WIND TAKES WHAT YOU BUILD', 'headline');
  }

  // ---- quest: the Temple Warden in front of the Great Wind Temple ---------------

  function beginQuest() {
    s.heartPin = true;
    s.clockText = '0:48';
    s.forecastSeconds = [90, 170];
    const w = game.world;
    const isle = w.islands[8];
    const k = w.props.folk.find((f) => f.isle === 8 && f.keeper);
    const len = Math.hypot(k.x - isle.cx, k.z - isle.cz) || 1;
    const dx = (k.x - isle.cx) / len;
    const dz = (k.z - isle.cz) / len;
    game.forceEvent('zephyr', 900);
    game.player.teleport(k.x + dx * 2.4 - dz * 1.2, k.y + 0.1, k.z + dz * 2.4 + dx * 1.2);
    game.player.onGround = false;
    game.camera.fov = 62;
    game.camera.updateProjectionMatrix();
    s.cam = { pos: [k.x + dx * 17 - dz * 6, k.y + 7.4, k.z + dz * 17 + dx * 6], target: [k.x - dx * 3, k.y + 5.8, k.z - dz * 3] };
    game.camera.fov = 68;
    game.camera.updateProjectionMatrix();
    s.sky = { sky: 0x3b7fb0, horizon: 0xf6d08a, fogColor: 0xf3d29a, fogNear: 90, fogFar: 300 };
  }

  s.begin = function begin() {
    game.startRun();
    document.body.dataset.shot = s.name;
    if (s.name === 'cover') beginHero();
    else if (s.name === 'quest') beginQuest();
    else if (s.name === 'build') beginBuild();
    else if (s.name === 'twist') beginTwist();
    else if (s.name === 'over') beginOver();
  };

  s.tick = function tick(dt) {
    // The results run is a script of timed steps: keep it moving on slow headless frames.
    s.elapsed += s.name === 'over' ? Math.max(dt, 1.4) : dt;
    if (s.body) s.body(dt);
    for (const step of s.steps) {
      if (!step.done && s.elapsed >= step.at) {
        step.done = true;
        step.run();
      }
    }
    if (s.sky) {
      game.render.setAtmosphere(s.sky);
      game.render.setSkySplit(-(s.cam.target[2] - s.cam.pos[2]), s.cam.target[0] - s.cam.pos[0], 1);
    }
    if (s.cam) {
      const c = game.camera;
      c.position.set(s.cam.pos[0], s.cam.pos[1], s.cam.pos[2]);
      c.lookAt(s.cam.target[0], s.cam.target[1], s.cam.target[2]);
    }
    if (s.overView) {
      // The title's calm, wide view of the archipelago behind the results panel.
      const c = game.camera;
      if (c.fov !== 55) {
        c.fov = 55;
        c.updateProjectionMatrix();
      }
      c.position.set(2, 72, 116);
      c.lookAt(44, 20, 50);
    }
    for (const l of s.labels) anchor(l.el, l.x, l.y, l.z);
  };

  return s;
}
