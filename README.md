# 🐍 Number Snake — Math Mash

A classic Snake mechanic mashed with mental math, made for K-12 players.
**Single file, no dependencies, runs in any modern browser — desktop or mobile.**

## ▶️ How to run
Open `index.html` in any browser (double-click it). No build, no server, no install.

## 📂 Project structure
```
index.html   — markup / game shell
styles.css   — all styling (responsive, themes)
game.js      — game logic & Canvas rendering
```
A clean static site — host it anywhere (Netlify, GitHub Pages, itch.io) or just open the file.

## 🎮 How to play
- A math problem shows at the top, e.g. `23 − 8 = ?`
- Apples are scattered on the board, each showing a **number** — they all look identical,
  so the only way to know which to eat is to actually **solve the problem**.
- Steer the snake to eat the apple with the **correct answer**:
  - **Desktop:** Arrow keys or WASD
  - **Mobile:** swipe, or the on-screen D-pad
- **Correct apple** → score up, snake grows, new problem. Chain correct answers for a
  **🔥 combo multiplier** (bonus points).
- **Wrong apple** → lose a ❤️.
- **Walls wrap around** — go off one edge and you reappear on the opposite side.
- **Dodge the rocks** and **your own tail** — hitting either ends the run.
- Fill the whole board → **You Win! 🏆**

## 🧠 Math woven into the gameplay (not a quiz with a skin)
The math **is** the core decision of every move — apples are visually identical, so you must
compute the answer continuously while also surviving the snake. No pause-and-answer popups.

## ⚙️ Main menu options
- **Mode:** Add & Subtract · Multiply & Divide · Mixed
- **Difficulty:** Easy / Medium / Hard — controls number size, how close the wrong answers
  are, the number of rocks, and lives.
- **Speed:** Slow / Normal / Fast — player-selectable snake speed.
- **Theme:** Garden · Neon · Candy · Ocean.
- Pause anytime (⏸ button / P / Esc). Best score is saved per Mode + Difficulty.

## 📱 Responsive
The board resizes to fit any screen — phones, tablets, and laptops — with no page scrolling.
Touch controls (swipe + D-pad) appear automatically on touch devices.

## 🎨 Visuals & audio (no asset files)
Everything is rendered procedurally on an HTML5 Canvas: glossy apples, a smooth gliding
snake, themed boards, rock obstacles, score pop-ups, particles, screen shake, and
synthesized sound effects. Retina-crisp at any size.
