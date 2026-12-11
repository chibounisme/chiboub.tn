import { describe, expect, it } from 'vitest';
import { domain, Flight, height, radius, seedOf, step, width, type Cue } from '../scripts/orbit/course';
import { Camera } from '../scripts/orbit/scene';
import { World } from '../scripts/orbit/world';

function fly(seed: number, rate: number, boost = false, endless = false) {
  const sounds: Cue[] = [];
  const game = new Flight(seed, endless, (event) => sounds.push(event));
  game.boosting = boost;
  while (!game.home && game.time < 76) {
    game.aim(game.gateX, game.gateY);
    game.advance(1 / rate);
  }
  return { game, sounds };
}

describe('Home Signal', () => {
  it('repeats a route from the same CV, with a different path after changes', () => {
    const firstTarget = (text: string) => {
      const game = new Flight(seedOf(text));
      while (game.time < 5) game.advance(0.1);
      return [game.gateX, game.gateY];
    };
    expect(firstTarget('CHIBOUB.TN')).toEqual(firstTarget('CHIBOUB.TN'));
    expect(firstTarget('CHIBOUB.TN')).not.toEqual(firstTarget('new page'));
  });

  it.each([24, 30, 60, 90, 144])('flies the same course at %i Hz', (rate) => {
    const { game, sounds } = fly(216, rate);
    expect(game.home).toBe(true);
    expect(game.count).toBe(domain.length);
    expect(game.score).toBe(2550);
    expect(game.missed).toBe(0);
    expect(game.perfect).toBe(10);
    expect(sounds.filter((cue) => cue === 'warp')).toHaveLength(4);
    expect(sounds.filter((cue) => cue === 'home')).toHaveLength(1);
    expect(sounds.at(-1)).toBe('home');
  });

  it('stays reachable with boost across different seeds', () => {
    for (const seed of [0, 2566, 0xffffffff, seedOf('Home'), 4002686394]) {
      const { game, sounds } = fly(seed, 30, true);
      expect(game.perfect).toBe(10);
      expect(game.missed).toBe(0);
      expect(game.time).toBeLessThan(32);
      expect(sounds.filter((cue) => cue === 'thrust')).toHaveLength(1);
    }
  });

  it('keeps free flight going after the last signal', () => {
    const { game, sounds } = fly(216, 60, true, true);
    expect(game.home).toBe(false);
    expect(game.count).toBeGreaterThan(domain.length * 2);
    expect(sounds).not.toContain('home');
  });

  it('brings a missed gate back without losing the previous letter', () => {
    const game = new Flight(93);
    while (game.time < 5) game.advance(0.1);
    const target = [game.gateX, game.gateY];
    expect(game.count).toBe(1);
    const score = game.score;
    while (game.time < 11) game.advance(0.1);
    expect(game.missed).toBe(1);
    expect(game.score).toBe(score);
    expect([game.gateX, game.gateY]).toEqual(target);
    game.aim(game.gateX, game.gateY);
    while (game.time < 15) game.advance(0.1);
    expect(game.count).toBe(2);
    expect(game.stage).toBe(1);
  });

  it('scores off-centre passes and rejects misses just outside the ring', () => {
    const game = new Flight(153);
    game.x = radius - 0.05;
    game.z = 0.005;
    game.advance(step);
    expect(game.count).toBe(1);
    expect(game.score).toBeLessThan(200);
    expect(game.perfect).toBe(0);
    game.x = game.gateX - radius - 0.05;
    game.y = game.gateY;
    game.z = 0;
    game.advance(step);
    expect(game.count).toBe(1);
    expect(game.missed).toBe(1);
  });

  it('clamps input, stops thrust on release and caps stalled frames', () => {
    const game = new Flight(32);
    game.horizontal = 1;
    game.vertical = -1;
    game.boosting = true;
    for (let i = 0; i < 24; i++) game.advance(0.1);
    expect(game.x).toBe(width);
    expect(game.y).toBe(-height);
    game.release();
    const before = game.time;
    game.advance(5);
    expect(game.time - before).toBeLessThanOrEqual(0.12);
    expect(game.thrust).toBeLessThan(0.7);
    expect(Math.abs(game.vx)).toBeLessThan(2);
  });

  it.each([0.46, 1, 16 / 9, 21 / 9])('matches screen and world coordinates at aspect %f', (aspect) => {
    const cam = new Camera();
    const game = new Flight(81);
    game.x = -2;
    game.y = 1;
    game.vx = -6.4;
    game.gateX = 2.6;
    game.gateY = -0.7;
    cam.update(game, aspect, 0);
    const [x, y] = cam.project(game.gateX, game.gateY, game.z);
    cam.steer(game, x, y);
    expect(game.aimX).toBe(game.gateX);
    expect(game.aimY).toBe(game.gateY);
    for (let i = 0; i < 14; i++) game.advance(0.1);
    expect(game.error).toBeLessThan(0.01);
  });

  it('builds finite 3D meshes in all five sectors and the arrival scene', () => {
    const world = new World(37);
    for (let sector = 0; sector < 6; sector++) {
      const game = new Flight(37);
      game.count = sector * 2;
      game.time = sector * 9;
      world.build(game, 1.7, 0);
      for (const batch of [world.opaque, world.light]) {
        expect(batch.length % 24).toBe(0);
        expect(batch.length).toBeGreaterThan(0);
        expect(batch.data.subarray(0, batch.length).every(Number.isFinite)).toBe(true);
      }
    }
  });
});
