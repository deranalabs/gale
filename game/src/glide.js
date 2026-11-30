// TAILWIND glide: holding jump while falling turns the gust into lift and pushes the player
// along the wind toward the far isles. In every other event the air is not good enough, and in
// THE EYE it is dead calm on purpose.
export function createGlide() {
  const g = {
    active: false,
    wasActive: false,
    distance: 0,
    time: 0,
  };

  g.reset = function reset() {
    g.active = false;
    g.wasActive = false;
    g.distance = 0;
    g.time = 0;
  };

  // Called by the player before it integrates: mutates velocity only, never position.
  g.update = function update(dt, player, { event, wind, mods, space }) {
    const can = !!event?.glide;
    if (!can || player.onGround || player.y - player.eye < 1.5) {
      g.active = false;
      return g.active;
    }
    if (!space || player.vy > 1.2) {
      g.active = false;
      return g.active;
    }

    const wing = 1 + (mods?.glidePower ?? 0);
    g.active = true;
    g.time += dt;

    // Lift: a slow sink instead of a fall.
    const sink = 1.9 / wing;
    if (player.vy < -sink) player.vy = -sink;

    // Push: the wind carries you its way, capped so the glide stays a ride, not a rocket.
    const push = (5.5 + wind.strength * 7) * wing;
    player.vx += Math.sin(wind.angle) * push * dt;
    player.vz += Math.cos(wind.angle) * push * dt;
    const speed = Math.hypot(player.vx, player.vz);
    const cap = 8 + 7 * wing;
    if (speed > cap) {
      player.vx = (player.vx / speed) * cap;
      player.vz = (player.vz / speed) * cap;
    }
    return g.active;
  };

  return g;
}
