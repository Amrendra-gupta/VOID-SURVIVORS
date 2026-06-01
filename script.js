/* ============================================================
   VOID SURVIVORS — script.js
   Full game logic: Player, Enemies, Projectiles, Particles,
   Upgrades, Waves, SaveManager, AudioManager, UIManager
   ============================================================ */

'use strict';

// ─────────────────────────────────────────────
// CONSTANTS & HELPERS
// ─────────────────────────────────────────────
const TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const rnd = (lo, hi) => lo + Math.random() * (hi - lo);
const rndInt = (lo, hi) => Math.floor(rnd(lo, hi + 1));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a, b) => {
  const dy = b.y - a.y;
  const dx = b.x - a.x;
  if (dx === 0 && dy === 0) return 0; // Fix NaN error on perfect overlap
  return Math.atan2(dy, dx);
};
const vecFromAngle = (a, r = 1) => ({ x: Math.cos(a) * r, y: Math.sin(a) * r });

// ─────────────────────────────────────────────
// SAVE MANAGER
// ─────────────────────────────────────────────
class SaveManager {
  static KEY = 'voidsurvivors_save';

  static defaultSave() {
    return { bestTime: 0, highScore: 0, totalKills: 0, runsPlayed: 0 };
  }

  static load() {
    try {
      const data = localStorage.getItem(this.KEY);
      return data ? { ...this.defaultSave(), ...JSON.parse(data) } : this.defaultSave();
    } catch (e) {
      return this.defaultSave();
    }
  }

  static save(data) {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(data));
    } catch (e) {
      console.error("Failed to save progression", e);
    }
  }
}

// ─────────────────────────────────────────────
// AUDIO MANAGER (Web Audio API Synthesized)
// ─────────────────────────────────────────────
class AudioManager {
  constructor() {
    this.ctx = null;
    this.volume = 0.5;
  }

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
  }

  setVolume(v) {
    this.volume = clamp(v, 0, 1);
  }

  playShoot() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(440, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(110, this.ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(this.volume * 0.3, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playHit() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(40, this.ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(this.volume * 0.2, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.08);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.08);
  }

  playLevelUp() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(this.volume * 0.2, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.01, now + idx * 0.08 + 0.2);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.2);
    });
  }

  playGameOver() {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, this.ctx.currentTime);
    osc.frequency.linearRampToValueAtTime(60, this.ctx.currentTime + 0.6);

    gain.gain.setValueAtTime(this.volume * 0.4, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.6);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.6);
  }
}

const audio = new AudioManager();

// ─────────────────────────────────────────────
// ENTITIES
// ─────────────────────────────────────────────
class Player {
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.r = 16;
    
    // Core Attributes
    this.maxHp = 100;
    this.hp = 100;
    this.speed = 4;
    
    // Combat Attributes
    this.damage = 15;
    this.attackSpeed = 1.0; // Attacks per second
    this.attackRange = 250;
    this.projCount = 1;
    this.critChance = 0.05;
    this.hpRegen = 0; // Per second
    
    // Leveling
    this.level = 1;
    this.xp = 0;
    this.xpNeeded = 100;

    this.shootTimer = 0;
    this.regenAccumulator = 0;
  }

  update(keys, dt, W, H) {
    // Movement Processing
    let dx = 0;
    let dy = 0;
    if (keys['w'] || keys['arrowup']) dy -= 1;
    if (keys['s'] || keys['arrowdown']) dy += 1;
    if (keys['a'] || keys['arrowleft']) dx -= 1;
    if (keys['d'] || keys['arrowright']) dx += 1;

    if (dx !== 0 && dy !== 0) {
      dx *= 0.7071;
      dy *= 0.7071;
    }

    this.x = clamp(this.x + dx * this.speed, this.r, W - this.r);
    this.y = clamp(this.y + dy * this.speed, this.r, H - this.r);

    // Passive Health Regeneration
    if (this.hp < this.maxHp && this.hpRegen > 0) {
      this.regenAccumulator += this.hpRegen * dt;
      if (this.regenAccumulator >= 1) {
        const amt = Math.floor(this.regenAccumulator);
        this.hp = Math.min(this.maxHp, this.hp + amt);
        this.regenAccumulator -= amt;
      }
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 15;
    ctx.shadowColor = '#00e5ff';
    
    // Outer Shield Aura
    ctx.strokeStyle = '#00e5ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.stroke();

    // Core Particle Graphic
    ctx.fillStyle = '#0d1220';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r - 2, 0, TAU);
    ctx.fill();
    
    ctx.fillStyle = '#00e5ff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, 6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

class Enemy {
  constructor(x, y, type, waveFactor) {
    this.x = x;
    this.y = y;
    this.type = type; // 'scout', 'fighter', 'elite', 'boss'
    
    // Baseline scaling definitions
    let baseHp = 20;
    let baseSpeed = 2.5;
    let baseDamage = 10;
    this.r = 12;
    this.color = '#ff3c6e';

    if (type === 'scout') {
      baseHp = 15; baseSpeed = 3.5; baseDamage = 5; this.r = 10; this.color = '#ffd53e';
    } else if (type === 'elite') {
      baseHp = 60; baseSpeed = 1.8; baseDamage = 20; this.r = 18; this.color = '#a259ff';
    } else if (type === 'boss') {
      baseHp = 500; baseSpeed = 1.2; baseDamage = 40; this.r = 30; this.color = '#ff003c';
    }

    this.maxHp = baseHp * Math.pow(waveFactor, 0.7);
    this.hp = this.maxHp;
    this.speed = baseSpeed * Math.pow(waveFactor, 0.2);
    this.damage = baseDamage * Math.pow(waveFactor, 0.5);
    this.scoreValue = type === 'boss' ? 500 : type === 'elite' ? 100 : 20;
  }

  update(player) {
    const ang = angle(this, player);
    const vec = vecFromAngle(ang, this.speed);
    this.x += vec.x;
    this.y += vec.y;
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 10;
    ctx.shadowColor = this.color;
    ctx.fillStyle = this.color;
    
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fill();

    // HP Bar Overlay for Mini-Bosses/Elites
    if (this.hp < this.maxHp) {
      const bw = this.r * 2;
      const bh = 4;
      ctx.fillStyle = '#1e2d4a';
      ctx.fillRect(this.x - this.r, this.y - this.r - 10, bw, bh);
      ctx.fillStyle = '#ff3c6e';
      ctx.fillRect(this.x - this.r, this.y - this.r - 10, bw * (this.hp / this.maxHp), bh);
    }
    ctx.restore();
  }
}

class Projectile {
  constructor(x, y, targetAngle, damage, isCrit) {
    this.x = x;
    this.y = y;
    this.speed = 9;
    this.damage = damage;
    this.isCrit = isCrit;
    this.r = isCrit ? 6 : 4;
    this.vec = vecFromAngle(targetAngle, this.speed);
    this.life = 1.2; // Maximum baseline life in seconds
  }

  update(dt) {
    this.x += this.vec.x;
    this.y += this.vec.y;
    this.life -= dt;
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 12;
    ctx.shadowColor = this.isCrit ? '#ffd53e' : '#00e5ff';
    ctx.fillStyle = this.isCrit ? '#ffd53e' : '#00e5ff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

class XpOrb {
  constructor(x, y, value) {
    this.x = x;
    this.y = y;
    this.value = value;
    this.r = 4;
    this.speed = 0;
    this.collected = false;
  }

  update(player) {
    const d = dist(this, player);
    if (d < 120) {
      // Magnetic pull behavior
      this.speed = Math.min(8, this.speed + 0.4);
      const ang = angle(this, player);
      const vec = vecFromAngle(ang, this.speed);
      this.x += vec.x;
      this.y += vec.y;
    } else {
      this.speed = Math.max(0, this.speed - 0.2);
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.shadowBlur = 8;
    ctx.shadowColor = '#a259ff';
    ctx.fillStyle = '#a259ff';
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

// ─────────────────────────────────────────────
// VISUAL EFFECTS SYSTEMS
// ─────────────────────────────────────────────
class Particle {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    this.color = color;
    const ang = rnd(0, TAU);
    const spd = rnd(1, 4);
    this.vx = Math.cos(ang) * spd;
    this.vy = Math.sin(ang) * spd;
    this.life = rnd(0.4, 0.8);
    this.maxLife = this.life;
    this.r = rnd(2, 4);
  }

  update(dt) {
    this.x += this.vx;
    this.y += this.vy;
    this.vx *= 0.98;
    this.vy *= 0.98;
    this.life -= dt;
  }

  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life / this.maxLife);
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

class FloatingText {
  constructor(x, y, text, color, isCrit = false) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.isCrit = isCrit;
    this.vy = rnd(-1.5, -0.5);
    this.vx = rnd(-0.5, 0.5);
    this.life = 0.8;
  }

  update(dt) {
    this.x += this.vx;
    this.y += this.vy;
    this.life -= dt;
  }

  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life / 0.8);
    ctx.fillStyle = this.color;
    ctx.font = this.isCrit ? 'bold 18px Rajdhani' : '600 14px Rajdhani';
    ctx.textAlign = 'center';
    ctx.fillText(this.text, this.x, this.y);
    ctx.restore();
  }
}

// ─────────────────────────────────────────────
// SYSTEM IMPLEMENTATION MANAGERS
// ─────────────────────────────────────────────
class UpgradeManager {
  constructor() {
    this.pool = [
      { id: 'dmg', name: 'Hypercharge Ammunition', desc: '+25% Structural Damage Output', icon: '⚡' },
      { id: 'aspd', name: 'Rapidfire Relays', desc: '+20% Weapon Cycling Rate', icon: '🔥' },
      { id: 'range', name: 'Optic Array Expansion', desc: '+15% Smart Targeting Range', icon: '👁️' },
      { id: 'speed', name: 'Kinetic Thrusters', desc: '+12% Chassis Linear Velocity', icon: '👟' },
      { id: 'regen', name: 'Nanite Repair Siphon', desc: '+1.5 Integrity Regen / Sec', icon: '🛠️' },
      { id: 'proj', name: 'Splitfire Array Expansion', desc: '+1 Main Attack Projectile Outward', icon: '🌌' },
      { id: 'crit', name: 'Precision Target Calibration', desc: '+10% Lethal Critical Alignment Matrix', icon: '🎯' }
    ];
    this.history = {};
  }

  getThreeOptions() {
    const shuffled = [...this.pool].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, 3);
  }

  apply(player, upgradeId) {
    this.history[upgradeId] = (this.history[upgradeId] || 0) + 1;
    switch(upgradeId) {
      case 'dmg': player.damage = Math.round(player.damage * 1.25); break;
      case 'aspd': player.attackSpeed += 0.20; break;
      case 'range': player.attackRange += 40; break;
      case 'speed': player.speed += 0.5; break;
      case 'regen': player.hpRegen += 1.5; break;
      case 'proj': player.projCount += 1; break;
      case 'crit': player.critChance = Math.min(0.85, player.critChance + 0.10); break;
    }
  }
}

class WaveManager {
  constructor() {
    this.wave = 1;
    this.waveTimer = 0;
    this.duration = 45; // Seconds per wave cycle step
    this.spawnTimer = 0;
  }

  update(dt) {
    this.waveTimer += dt;
    if (this.waveTimer >= this.duration) {
      this.wave++;
      this.waveTimer = 0;
    }
  }

  getSpawnInterval() {
    return Math.max(0.4, 2.0 - (this.wave * 0.15));
  }

  getWaveFactor() {
    return 1.0 + (this.wave - 1) * 0.35;
  }

  determineEnemyType() {
    const roll = Math.random();
    if (this.wave >= 6 && roll < 0.04) return 'boss';
    if (this.wave >= 3 && roll < 0.18) return 'elite';
    if (roll < 0.35) return 'scout';
    return 'fighter';
  }
}

// ─────────────────────────────────────────────
// MAIN ENGINE
// ─────────────────────────────────────────────
class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    
    this.saveData = SaveManager.load();
    this.upgrades = new UpgradeManager();
    this.waves = new WaveManager();
    
    this.player = null;
    this.keys = {};
    
    this.enemies = [];
    this.projectiles = [];
    this.xpOrbs = [];
    this.particles = [];
    this.texts = [];

    this.score = 0;
    this.kills = 0;
    this.timeElapsed = 0;
    this.isPaused = false;
    this.isOver = false;
    this.lastTime = 0;

    this.initInput();
    this.initUI();
    this.resizeCanvas();
    window.addEventListener('resize', () => this.resizeCanvas());
  }

  initInput() {
    window.addEventListener('keydown', e => { this.keys[e.key.toLowerCase()] = true; });
    window.addEventListener('keyup', e => { this.keys[e.key.toLowerCase()] = false; });
  }

  initUI() {
    document.getElementById('btn-start').addEventListener('click', () => {
      audio.init();
      this.startRun();
    });
    document.getElementById('btn-restart').addEventListener('click', () => this.startRun());
    document.getElementById('btn-menu').addEventListener('click', () => this.showScreen('menu-screen'));
    
    const volSlider = document.getElementById('volume-slider');
    volSlider.addEventListener('input', e => audio.setVolume(e.target.value));

    this.updateMenuStats();
  }

  resizeCanvas() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  updateMenuStats() {
    const mins = Math.floor(this.saveData.bestTime / 60).toString().padStart(2, '0');
    const secs = Math.floor(this.saveData.bestTime % 60).toString().padStart(2, '0');
    document.getElementById('stat-best-time').innerText = `${mins}:${secs}`;
    document.getElementById('stat-high-score').innerText = this.saveData.highScore;
    document.getElementById('stat-enemies').innerText = this.saveData.totalKills;
    document.getElementById('stat-runs').innerText = this.saveData.runsPlayed;
  }

  showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  }

  startRun() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    
    this.player = new Player(W / 2, H / 2);
    this.enemies = [];
    this.projectiles = [];
    this.xpOrbs = [];
    this.particles = [];
    this.texts = [];
    
    this.score = 0;
    this.kills = 0;
    this.timeElapsed = 0;
    this.isPaused = false;
    this.isOver = false;
    
    this.waves = new WaveManager();
    this.upgrades.history = {};

    this.saveData.runsPlayed++;
    SaveManager.save(this.saveData);
    this.updateMenuStats();

    this.showScreen('hud-screen');
    document.getElementById('active-upgrades').innerHTML = '';
    
    this.lastTime = performance.now();
    requestAnimationFrame(t => this.loop(t));
  }

  loop(timestamp) {
    if (this.isPaused || this.isOver) return;

    let dt = (timestamp - this.lastTime) / 1000;
    if (dt > 0.1) dt = 0.1; // Guard against massive lag spikes breaking frame vectors
    this.lastTime = timestamp;

    this.timeElapsed += dt;

    this.updateSystems(dt);
    this.drawSystems();

    requestAnimationFrame(t => this.loop(t));
  }

  updateSystems(dt) {
    const W = this.canvas.width;
    const H = this.canvas.height;

    this.waves.update(dt);
    this.player.update(this.keys, dt, W, H);

    // Dynamic Attack Cycling
    this.player.shootTimer += dt;
    const fireInterval = 1 / this.player.attackSpeed;
    if (this.player.shootTimer >= fireInterval) {
      if (this.fireWeapon()) {
        this.player.shootTimer = 0;
      }
    }

    // Process Enemy Spawns Safely
    this.waves.spawnTimer += dt;
    if (this.waves.spawnTimer >= this.waves.getSpawnInterval()) {
      this.spawnEnemy();
      this.waves.spawnTimer = 0;
    }

    // Systems Loop iterations
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.update(dt);
      if (p.life <= 0 || p.x < 0 || p.x > W || p.y < 0 || p.y > H) {
        this.projectiles.splice(i, 1);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.update(this.player);

      // Core collision checking (Enemy -> Player Body)
      if (dist(e, this.player) < e.r + this.player.r) {
        this.player.hp -= e.damage * dt;
        if (this.player.hp <= 0) {
          this.triggerGameOver();
          return;
        }
      }

      // Check collision with projectiles
      for (let j = this.projectiles.length - 1; j >= 0; j--) {
        const p = this.projectiles[j];
        if (dist(e, p) < e.r + p.r) {
          e.hp -= p.damage;
          this.texts.push(new FloatingText(e.x, e.y - e.r, p.damage, p.isCrit ? '#ffd53e' : '#00e5ff', p.isCrit));
          this.spawnHitParticles(p.x, p.y, e.color);
          audio.playHit();
          
          this.projectiles.splice(j, 1);

          if (e.hp <= 0) {
            this.kills++;
            this.score += e.scoreValue;
            this.xpOrbs.push(new XpOrb(e.x, e.y, Math.round(e.maxHp * 0.4)));
            this.spawnDeathParticles(e.x, e.y, e.color);
            this.enemies.splice(i, 1);
            break;
          }
        }
      }
    }

    // Process Drop Mechanics
    for (let i = this.xpOrbs.length - 1; i >= 0; i--) {
      const orb = this.xpOrbs[i];
      orb.update(this.player);
      if (dist(orb, this.player) < this.player.r + orb.r) {
        this.player.xp += orb.value;
        this.texts.push(new FloatingText(this.player.x, this.player.y - 20, `+${orb.value} XP`, '#a259ff'));
        this.checkLevelUp();
        this.xpOrbs.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      this.particles[i].update(dt);
      if (this.particles[i].life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      this.texts[i].update(dt);
      if (this.texts[i].life <= 0) this.texts.splice(i, 1);
    }

    this.updateHUD();
  }

  fireWeapon() {
    if (this.enemies.length === 0) return false;

    // Evaluate proximity matching targets
    let target = null;
    let minDist = Infinity;
    for (const e of this.enemies) {
      const d = dist(this.player, e);
      if (d < minDist) {
        minDist = d;
        target = e;
      }
    }

    if (minDist > this.player.attackRange) return false;

    const baseAngle = angle(this.player, target);
    const isCrit = Math.random() < this.player.critChance;
    const finalDmg = isCrit ? this.player.damage * 2 : this.player.damage;

    // Fire Projectiles sequentially across layout patterns
    if (this.player.projCount === 1) {
      this.projectiles.push(new Projectile(this.player.x, this.player.y, baseAngle, finalDmg, isCrit));
    } else {
      const spread = 0.25; 
      const startAngle = baseAngle - (spread * (this.player.projCount - 1)) / 2;
      for (let i = 0; i < this.player.projCount; i++) {
        const ang = startAngle + i * spread;
        this.projectiles.push(new Projectile(this.player.x, this.player.y, ang, finalDmg, isCrit));
      }
    }

    audio.playShoot();
    return true;
  }

  spawnEnemy() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    
    let x, y;
    const pad = 40;
    const edge = rndInt(0, 3); // 0: Top, 1: Right, 2: Bottom, 3: Left

    switch (edge) {
      case 0: x = rnd(-pad, W + pad); y = -pad; break;
      case 1: x = W + pad; y = rnd(-pad, H + pad); break;
      case 2: x = rnd(-pad, W + pad); y = H + pad; break;
      case 3: x = -pad; y = rnd(-pad, H + pad); break;
    }

    const type = this.waves.determineEnemyType();
    this.enemies.push(new Enemy(x, y, type, this.waves.getWaveFactor()));
  }

  checkLevelUp() {
    if (this.player.xp >= this.player.xpNeeded) {
      this.player.xp -= this.player.xpNeeded;
      this.player.level++;
      this.player.xpNeeded = Math.round(this.player.xpNeeded * 1.4);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + (this.player.maxHp * 0.25)); // Repair 25% on level up

      audio.playLevelUp();
      this.triggerUpgradeScreen();
    }
  }

  triggerUpgradeScreen() {
    this.isPaused = true;
    const container = document.getElementById('upgrade-cards');
    container.innerHTML = '';
    
    const options = this.upgrades.getThreeOptions();
    options.forEach(opt => {
      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="uc-icon">${opt.icon}</div>
        <div class="uc-name">${opt.name}</div>
        <div class="uc-desc">${opt.desc}</div>
      `;
      card.addEventListener('click', () => {
        this.upgrades.apply(this.player, opt.id);
        this.renderActiveUpgrades();
        this.isPaused = false;
        this.lastTime = performance.now();
        document.getElementById('upgrade-screen').classList.remove('active');
        
        // Recursive loop validation check for double stack progression tiers
        this.checkLevelUp();
        if (!this.isPaused && !this.isOver) {
          requestAnimationFrame(t => this.loop(t));
        }
      });
      container.appendChild(card);
    });

    document.getElementById('upgrade-screen').classList.add('active');
  }

  renderActiveUpgrades() {
    const wrap = document.getElementById('active-upgrades');
    wrap.innerHTML = '';
    for (const [id, count] of Object.entries(this.upgrades.history)) {
      const upData = this.upgrades.pool.find(p => p.id === id);
      if (upData) {
        const badge = document.createElement('div');
        badge.className = 'upgrade-badge';
        badge.innerHTML = `<span>${upData.icon}</span>x${count}`;
        wrap.appendChild(badge);
      }
    }
  }

  updateHUD() {
    const min = Math.floor(this.timeElapsed / 60).toString().padStart(2, '0');
    const sec = Math.floor(this.timeElapsed % 60).toString().padStart(2, '0');
    
    document.getElementById('hud-time').innerText = `${min}:${sec}`;
    document.getElementById('hud-wave').innerText = `WAVE ${this.waves.wave}`;
    document.getElementById('hud-score').innerText = this.score;
    document.getElementById('kill-count').innerText = this.kills;

    // Percent tracking math structures
    const hpPct = clamp((this.player.hp / this.player.maxHp) * 100, 0, 100);
    document.getElementById('hp-bar').style.width = `${hpPct}%`;
    document.getElementById('hp-text').innerText = `${Math.ceil(this.player.hp)} / ${this.player.maxHp}`;

    const xpPct = clamp((this.player.xp / this.player.xpNeeded) * 100, 0, 100);
    document.getElementById('xp-bar').style.width = `${xpPct}%`;
    document.getElementById('xp-text').innerText = `LV ${this.player.level}`;
  }

  triggerGameOver() {
    this.isOver = true;
    audio.playGameOver();

    // High Score Processing Configurations
    if (this.timeElapsed > this.saveData.bestTime) this.saveData.bestTime = this.timeElapsed;
    if (this.score > this.saveData.highScore) this.saveData.highScore = this.score;
    this.saveData.totalKills += this.kills;
    
    SaveManager.save(this.saveData);
    this.updateMenuStats();

    const min = Math.floor(this.timeElapsed / 60).toString().padStart(2, '0');
    const sec = Math.floor(this.timeElapsed % 60).toString().padStart(2, '0');

    document.getElementById('go-wave-text').innerText = `YOU SURVIVED UNTIL WAVE ${this.waves.wave}`;
    document.getElementById('go-time').innerText = `${min}:${sec}`;
    document.getElementById('go-score').innerText = this.score;
    document.getElementById('go-kills').innerText = this.kills;

    this.showScreen('gameover-screen');
  }

  spawnHitParticles(x, y, color) {
    for (let i = 0; i < 5; i++) this.particles.push(new Particle(x, y, color));
  }

  spawnDeathParticles(x, y, color) {
    for (let i = 0; i < 15; i++) this.particles.push(new Particle(x, y, color));
  }

  drawSystems() {
    const W = this.canvas.width;
    const H = this.canvas.height;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, W, H);

    // Draw Techno-Grid Background System
    ctx.strokeStyle = '#11192e';
    ctx.lineWidth = 1;
    const gridOffset = 0; 
    for (let x = 0; x < W + 80; x += 80) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H + 80; y += 80) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }

    // Radial vignette overlay blend
    const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.85);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(1, '#050810cc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Draw Attack Range Ring
    if (this.player) {
      ctx.save();
      ctx.strokeStyle = '#00e5ff18';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 8]);
      ctx.beginPath();
      ctx.arc(this.player.x, this.player.y, this.player.attackRange, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    // Entity Processing Renders
    for (const orb of this.xpOrbs) orb.draw(ctx);
    for (const p of this.projectiles) p.draw(ctx);
    for (const e of this.enemies) e.draw(ctx);
    for (const pt of this.particles) pt.draw(ctx);
    if (this.player) this.player.draw(ctx);
    for (const t of this.texts) t.draw(ctx);
  }
}

// Instantiate engine entrypoint safely initialization on load
window.addEventListener('DOMContentLoaded', () => {
  window.gameEngine = new Game();
});