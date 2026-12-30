import { onGlacier } from './sim/glacier.js';
import { landHeight } from './sim/world.js';
import { BELT, BLAST, CLAW, DRAIN, MOON, PLAYER, RIDE, ROAR, SKATE, TEAM, WEAPONS } from './sim/tuning.js';

const $ = (s) => document.querySelector(s);
const scaleX = (el, k) => (el.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`);

/** What the line at the top says on the way to the Moon: how far there is to go, and how fast she is coming down. */
function tripLine(sim) {
  const p = sim.player, v = p.voyage;
  if (v.phase === 'tub') return v.popped ? 'Hold your breath' : v.t > DRAIN.gurgle ? 'What was that?' : 'Just a quiet bath';
  if (v.phase === 'pipe') return `Catch the pearls: ${v.pearls}`;
  if (v.phase === 'drop') return 'Splash!';
  if (v.phase === 'launch') return 'Hold on tight';
  if (v.phase === 'cruise') return v.blown ? 'Hold her steady: stay in the rings' : 'Fly through the rings';
  if (v.phase === 'swing') return 'Round the far side';
  if (v.phase === 'landed') return 'Home is this way';
  const up = Math.max(0, Math.round(p.y - landHeight(sim.level, p.x, p.z))), down = -p.vy;
  return `${up} m up: ${down > MOON.bump ? 'TOO FAST, engine!' : down > MOON.soft ? 'a bit fast' : 'nice and slow'}`;
}

export class Hud {
  constructor() {
    this.hpBar = $('.hp b');
    this.hpGhost = $('.hp u');
    this.heat = $('.heat');
    this.heatBar = $('.heat b');
    this.grace = $('.grace');
    this.boss = $('#boss');
    this.bossBar = $('#boss b');
    this.reticle = $('#reticle');
    this.marks = Array.from({ length: 8 }, () => {
      const m = $('#locks').appendChild(document.createElement('div'));
      m.innerHTML = '<i></i><i></i><i></i><i></i><b></b>';
      m.hidden = true;
      return m;
    });
    this.skills = [...document.querySelectorAll('[data-k]')];
    this.cool = { blast: ['blastCd', BLAST.cooldown], claw: ['clawCd', CLAW.cooldown], roar: ['roarCd', ROAR.cooldown], dash: ['dashCd', PLAYER.dashCooldown], belt: ['beltCd', BELT.cooldown] };
  }
  show(id) {
    for (const s of ['title', 'pause', 'dead', 'won']) $(`#${s}`).hidden = s !== id;
    const playing = !id;
    $('#hud').hidden = !playing;
    this.reticle.hidden = !playing;
    document.body.classList.toggle('playing', playing);
    if (id) $(`#${id} button`)?.focus({ preventScroll: true });
  }
  banner(title, sub = '') {
    const b = $('#banner');
    this.told = performance.now();
    b.querySelector('h2').textContent = title;
    b.querySelector('p').textContent = sub;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
  }
  trick(name, points) {
    const t = $('#trick');
    // Out of the way of whatever is being announced.
    t.classList.toggle('low', performance.now() - (this.told ?? -1e4) < 2600);
    t.querySelector('b').textContent = name;
    t.querySelector('span').textContent = points ? `+${points}` : '';
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
  }
  /** Brackets around missile targets: `{ x, y, size, k, on, hunted, dist }`, with `k` running to 1 as the lock closes. */
  locks(list, ammo, reload, one = false) {
    this.marks.forEach((m, i) => {
      const o = list[i];
      m.hidden = !o;
      if (!o) return;
      // They shrink onto the target from twice its size, turning as they come.
      const open = 1 - o.k;
      m.style.width = m.style.height = `${o.size * (1 + open * open * 1.3)}px`;
      m.style.transform = `translate(${o.x}px, ${o.y}px) translate(-50%, -50%) rotate(${open * 90}deg)`;
      m.classList.toggle('on', o.on);
      m.classList.toggle('hunted', o.hunted);
      m.lastChild.textContent = o.hunted ? `${o.dist} m` : o.on ? 'LOCK' : '';
    });
    this.reticle.classList.toggle('sight', ammo !== null);
    this.reticle.classList.toggle('one', one);
    if (ammo !== null) {
      this.reticle.dataset.ammo = ammo;
      this.reticle.style.setProperty('--load', reload);
    }
  }
  hideBanner() {
    $('#banner').classList.remove('show');
  }
  /** The three cubs: who is being played, how each is doing, and who is having a lie down. */
  crew(sim) {
    const box = $('#crew');
    if (box.hidden === sim.team) {
      box.hidden = !sim.team;
      document.body.classList.toggle('cubs', sim.team);
      for (const el of document.querySelectorAll('[data-k=claw] span')) el.textContent = sim.team ? 'Swipe' : 'Claw';
    }
    if (!sim.team) {
      if (this.blastFor) $('#skills [data-k=blast] span').textContent = 'Blast';
      this.blastFor = null;
      return;
    }
    const me = TEAM.cubs[sim.cub];
    if (this.blastFor !== me.name) $('#skills [data-k=blast] span').textContent = me.special.replace('!', '');
    this.blastFor = me.name;
    for (const el of box.children) {
      const who = +el.dataset.c, c = who === sim.cub ? sim.player : sim.mates.find((m) => m.who === who);
      el.classList.toggle('on', who === sim.cub);
      el.classList.toggle('down', c.down > 0);
      scaleX(el.querySelector('b'), c.down > 0 ? 1 - c.down / TEAM.nap : c.hp / PLAYER.hp);
    }
  }
  update(sim, mark, locked) {
    const p = sim.player, team = sim.team;
    this.crew(sim);
    scaleX(this.hpBar, p.hp / PLAYER.hp);
    scaleX(this.hpGhost, p.hp / PLAYER.hp);
    scaleX(this.heatBar, p.heat);
    this.heat.classList.toggle('over', p.overheated);
    for (const el of this.skills) {
      let [key, max] = this.cool[el.dataset.k];
      if (team && key === 'blastCd') max = TEAM.cooldown;
      el.style.setProperty('--k', key === 'dashCd' && sim.skates && onGlacier(sim.level, p.z) ? p.sk?.fuel ?? 1 : 1 - p[key] / (p.riding && key === 'dashCd' ? RIDE.dashCooldown : sim.skates && key === 'dashCd' ? (sim.gold > 0 ? SKATE.goldCd : SKATE.turboCd) : sim.skates && key === 'clawCd' ? SKATE.pirCd : max));
      el.classList.toggle('ready', p[key] <= 0);
    }
    const { start, home } = sim.level;
    const k = Math.max(0, Math.min(1, (start.z - p.z) / (start.z - home.z)));
    scaleX($('#journey .track b'), k);
    $('#journey .track em').style.left = `${k * 100}%`;
    $('#place').textContent = sim.level.name;
    $('#dist').textContent = `${Math.max(0, Math.round(Math.hypot(p.x - home.x, p.z - home.z)))} m to ${team ? 'Papa' : 'home'}`;
    const boss = sim.enemies.find((e) => e.def.boss);
    this.boss.hidden = !boss;
    if (boss) {
      scaleX(this.bossBar, boss.hp / boss.maxHp);
      $('#boss span').textContent = sim.encounter?.title ?? '';
    }
    for (const el of document.querySelectorAll('#guns [data-w]')) {
      el.hidden = !sim.weapons.includes(el.dataset.w);
      el.classList.toggle('on', el.dataset.w === sim.weapon);
    }
    for (const el of document.querySelectorAll('.shades')) {
      el.hidden = !sim.shades;
      el.classList.toggle('on', sim.infrared);
    }
    for (const el of document.querySelectorAll('[data-k=belt]')) el.hidden = !sim.belt;
    $('[data-t=swap]').hidden = sim.weapons.length < 2 && !team;
    $('[data-t=swap] span').textContent = WEAPONS[sim.weapon].short ?? WEAPONS[sim.weapon].name.split(' ')[0];
    $('[data-t=sink]').hidden = !(p.diving || p.under || p.swimming || p.dunk > 0 || p.jets || (p.voyage && p.voyage.phase === 'cruise') || (p.riding && !sim.level.space && !sim.level.moon && (sim.level.kind === 'ocean' || sim.avalanche?.on && sim.level.surf)));
    $('[data-t=jump] span').textContent = p.diving || p.under ? 'Up' : p.jets ? 'Punch' : p.voyage ? (p.voyage.phase === 'cruise' ? 'Up' : p.voyage.phase === 'tub' ? 'Plug' : 'Engine') : p.flying ? 'Loop' : 'Jump';
    for (const el of document.querySelectorAll('[data-k=dash] span')) el.textContent = p.flying ? 'Roll' : p.buggy ? 'Rocket' : sim.skates ? 'Jets' : 'Dash';
    for (const el of document.querySelectorAll('[data-k=claw] span')) el.textContent = sim.skates ? 'Spin' : 'Claw';
    // How gracefully he's skating: full means golden skates, and then it runs down while they last.
    this.grace.hidden = !sim.skates;
    document.body.classList.toggle('skates', !!sim.skates);
    if (sim.skates) {
      scaleX(this.grace.querySelector('b'), sim.gold > 0 ? sim.gold / SKATE.gold : sim.grace / 100);
      this.grace.classList.toggle('gold', sim.gold > 0);
    }
    const board = sim.pickups.find((o) => o.board);
    const near = sim.active || p.riding ? null : sim.pickups.find((o) => (o.ice || o.roof) && Math.hypot(o.x - p.x, o.z - p.z) < 14);
    $('#objective').textContent = near ? (near.ice ? 'Smash the ice' : 'Roar at the roof') : sim.pickups.some((o) => o.gear === 'skates') ? 'Put on the skates' : p.sk?.lace > 0 ? 'Lacing up' : sim.skates && onGlacier(sim.level, p.z) ? 'Hold ' + (document.body.classList.contains('touch') ? 'Jets' : 'Shift') + ' and fly' : board ? ({ jets: 'Put on the jet suit', moonship: 'Climb in the rocket', buggy: 'Get in the Moon buggy', jetski: 'Find the jet ski', plane: sim.level.space ? 'Get in the rocket' : 'Get in the sea plane' }[board.ride] ?? 'Find the snowboard') : p.voyage ? tripLine(sim) : p.riding ? `${sim.score} points` : !sim.encounter ? (team ? (sim.level.obstacles.some((o) => o.look === 'cage') ? 'Break Papa\'s cage' : 'Hug Papa') : 'Go home') : sim.active ? `${sim.encounter.objective}${boss ? '' : `: ${sim.enemies.length} left`}` : 'Follow the light';
    this.reticle.style.transform = `translate(${mark.x}px, ${mark.y}px)`;
    this.reticle.classList.toggle('hot', p.overheated);
    this.reticle.classList.toggle('lock', locked);
  }
}
