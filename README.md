# VOID SURVIVORS — Endless Survival

A browser-based top-down shooter where you fight endless waves of enemies. Pick good upgrades, stay alive, and rack up a high score. No dependencies, no build step—just open and play.

**[▶ Play Now → streamlite.qzz.io](https://streamlite.qzz.io/)**

---

## What's the Game?

You're dropped in the center of an infinite dark grid with enemies pouring in from all sides. Your weapon fires automatically—all you do is move and survive. Rack up kills to level up, then choose from three random upgrades. Each choice compounds, so building the right setup matters.

The game keeps escalating until you can't take the heat anymore.

---

## How to Play

**Movement:** `WASD` or arrow keys (diagonal movement works correctly)  
**Firing:** Fully automatic—targets the nearest enemy in range  
**Leveling:** Collect enough XP to pause and pick an upgrade

That's it. Everything else is about staying alive.

---

## What You'll Fight

Four enemy types spawn as waves get tougher:

| Type | HP | Speed | Score | Notes |
|---|---|---|---|---|
| Scout (Yellow) | Low | Very Fast | 20 | Swarms early on |
| Fighter (Red) | Medium | Medium | 20 | The standard threat |
| Elite (Purple) | High | Slow | 100 | Starts at Wave 3 |
| Boss (Crimson) | Very High | Slow | 500 | Rare, appears Wave 6+ |

All enemy stats scale with wave progression—they get tougher, faster, and meaner the longer you last.

---

## Upgrades

Seven upgrades are available. Each level-up offers three random picks, and you can stack the same upgrade multiple times.

| Upgrade | What It Does |
|---|---|
| ⚡ Hypercharge Ammunition | +25% damage |
| 🔥 Rapidfire Relays | +0.20 attacks/sec |
| 👁️ Optic Array Expansion | +40px targeting range |
| 👟 Kinetic Thrusters | +0.5 movement speed |
| 🛠️ Nanite Repair Siphon | +1.5 HP regen/sec |
| 🌌 Splitfire Array | +1 simultaneous projectile |
| 🎯 Precision Calibration | +10% crit chance |

**Pro tip:** Critical hits deal 2× damage. You also restore 25% HP whenever you level up.

---

## Progression

New waves start every 45 seconds. As you climb:

- Enemies spawn faster
- Enemy HP and speed increase
- Elites join the fight at Wave 3
- Bosses appear from Wave 6 onward
- There's no wave cap—runs go as long as you survive

---

## Your Stats

Everything's tracked and saved to your browser:

- **Best Time** — Your longest run (MM:SS)
- **High Score** — Peak score in a single run
- **Enemies Slain** — All-time kill count
- **Runs Played** — Total runs started

These persist across sessions via `localStorage`. Want to reset? Clear your browser's stored data.

---

## Under the Hood

Built entirely in vanilla JavaScript with:

- **Canvas 2D API** for rendering
- **Web Audio API** for fully synthesized sound (no audio files)
- **CSS Grid + backdrop-filter** for the UI
- **localStorage** for persistence
- Zero dependencies, zero build step

The game loop runs at 60fps via `requestAnimationFrame`. Delta time is clamped to prevent physics explosions when you switch tabs.

---

## Browser Support

Needs a modern browser with Canvas, Web Audio, and `localStorage`:

| Browser | Status |
|---|---|
| Chrome, Firefox, Safari, Edge (90+) | ✅ Full support |
| Mobile (iOS Safari / Chrome Android) | ⚠️ Playable—keyboard controls only |

Mobile touch/gamepad support isn't implemented yet.

---

## How It's Structured

```
void-survivors/
├── index.html      # App shell and HUD markup
├── style.css       # Dark neon-industrial theme
└── script.js       # All game logic (~918 lines)
```

The code is organized into clean classes: `SaveManager`, `AudioManager`, `Player`, `Enemy`, `Projectile`, `WaveManager`, `UpgradeManager`, and the main `Game` engine. Everything's in one file by design—simple to read, easy to modify.

---

## License

MIT License — see [`LICENSE`](LICENSE) for details.

---

*Built with vanilla JS, Canvas, and stubbornness.*