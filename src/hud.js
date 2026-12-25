import { BELT, BLAST, CLAW, PLAYER, RIDE, ROAR, WEAPONS } from './sim/tuning.js';

const $ = (s) => document.querySelector(s);
const scaleX = (el, k) => (el.style.transform = `scaleX(${Math.max(0, Math.min(1, k))})`);

export class Hud {
  constructor() {
    this.hpBar = $('.hp b');
    this.hpGhost = $('.hp u');
    this.heat = $('.heat');
    this.heatBar = $('.heat b');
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
    b.querySelector('h2').textContent = title;
    b.querySelector('p').textContent = sub;
    b.classList.remove('show');
    void b.offsetWidth;
    b.classList.add('show');
  }
  trick(name, points) {
    const t = $('#trick');
    t.querySelector('b').textContent = name;
    t.querySelector('span').textContent = points ? `+${points}` : '';
    t.classList.remove('show');
    void t.offsetWidth;
    t.classList.add('show');
  }
  /** Brackets around missile targets: `{ x, y, size, k, on, hunted, dist }`, with `k` running to 1 as the lock closes. */
  locks(list, ammo, reload) {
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
    if (ammo !== null) {
      this.reticle.dataset.ammo = ammo;
      this.reticle.style.setProperty('--load', reload);
    }
  }
  hideBanner() {
    $('#banner').classList.remove('show');
  }
  update(sim, mark, locked) {
    const p = sim.player;
    scaleX(this.hpBar, p.hp / PLAYER.hp);
    scaleX(this.hpGhost, p.hp / PLAYER.hp);
    scaleX(this.heatBar, p.heat);
    this.heat.classList.toggle('over', p.overheated);
    for (const el of this.skills) {
      const [key, max] = this.cool[el.dataset.k];
      el.style.setProperty('--k', 1 - p[key] / (p.riding && key === 'dashCd' ? RIDE.dashCooldown : max));
      el.classList.toggle('ready', p[key] <= 0);
    }
    const { start, home } = sim.level;
    const k = Math.max(0, Math.min(1, (start.z - p.z) / (start.z - home.z)));
    scaleX($('#journey .track b'), k);
    $('#journey .track em').style.left = `${k * 100}%`;
    $('#place').textContent = sim.level.name;
    $('#dist').textContent = `${Math.max(0, Math.round(Math.hypot(p.x - home.x, p.z - home.z)))} m to home`;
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
    $('[data-t=swap]').hidden = sim.weapons.length < 2;
    $('[data-t=swap] span').textContent = WEAPONS[sim.weapon].short ?? WEAPONS[sim.weapon].name.split(' ')[0];
    $('[data-t=sink]').hidden = !(p.diving || p.under || p.swimming || p.dunk > 0 || (p.riding && !sim.level.space && (sim.level.kind === 'ocean' || sim.avalanche?.on && sim.level.surf)));
    $('[data-t=jump] span').textContent = p.diving || p.under ? 'Up' : p.flying ? 'Loop' : 'Jump';
    for (const el of document.querySelectorAll('[data-k=dash] span')) el.textContent = p.flying ? 'Roll' : 'Dash';
    const board = sim.pickups.find((o) => o.board);
    const near = sim.active || p.riding ? null : sim.pickups.find((o) => (o.ice || o.roof) && Math.hypot(o.x - p.x, o.z - p.z) < 14);
    $('#objective').textContent = near ? (near.ice ? 'Smash the ice' : 'Roar at the roof') : board ? ({ jetski: 'Find the jet ski', plane: sim.level.space ? 'Get in the rocket' : 'Get in the sea plane' }[board.ride] ?? 'Find the snowboard') : p.riding ? `${sim.score} points` : !sim.encounter ? 'Go home' : sim.active ? `${sim.encounter.objective}${boss ? '' : `: ${sim.enemies.length} left`}` : 'Follow the light';
    this.reticle.style.transform = `translate(${mark.x}px, ${mark.y}px)`;
    this.reticle.classList.toggle('hot', p.overheated);
    this.reticle.classList.toggle('lock', locked);
  }
}
