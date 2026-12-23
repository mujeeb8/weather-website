// Hovering over the background turns that area into changing characters
(() => {
  const CELL = 18, RADIUS = 110;
  const HOLD = 150, GROW = 1400, SHRINK = 1400; // milliseconds
  let radius = 0, lastMove = 0;
  const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*+=<>?/";
  const random = () => CHARS[Math.floor(Math.random() * CHARS.length)];

  const web = document.createElement("canvas");
  web.setAttribute("aria-hidden", "true");
  web.style.cssText = "position:fixed;inset:0;z-index:-1;pointer-events:none";
  document.body.append(web);
  const g = web.getContext("2d");

  // Each active cell remembers its character and when it should disappear
  const cells = new Map();
  let lastSwap = 0;

  function size() {
    web.width = innerWidth;
    web.height = innerHeight;
    cells.clear();
  }

  // Runs only when the pointer moves, so a still mouse lets the circle close
  function reveal(e) {
    if (e.target.closest(".card, .timeline, button, input, #results")) return;
    const now = performance.now(), elapsed = now - lastMove;
    lastMove = now;
    // Close the circle for any time spent still, then open it a little more
    radius = Math.max(0, radius - Math.max(0, elapsed - HOLD) * RADIUS / SHRINK);
    radius = Math.min(RADIUS, Math.max(CELL, radius + Math.min(elapsed, 50) * RADIUS / GROW));
    const left = Math.floor((e.clientX - radius) / CELL), right = Math.ceil((e.clientX + radius) / CELL);
    const top = Math.floor((e.clientY - radius) / CELL), bottom = Math.ceil((e.clientY + radius) / CELL);
    for (let col = left; col <= right; col++) {
      for (let row = top; row <= bottom; row++) {
        const x = col * CELL + CELL / 2, y = row * CELL + CELL / 2;
        const distance = Math.hypot(x - e.clientX, y - e.clientY);
        if (distance > radius) continue;
        const key = col + "," + row;
        const cell = cells.get(key) || { x, y, char: random(), until: 0 };
        // Outer cells get less time than inner ones: they vanish first
        cell.until = Math.max(cell.until, now + HOLD + SHRINK * (radius - distance) / RADIUS);
        cells.set(key, cell);
      }
    }
  }

  addEventListener("resize", size);
  addEventListener("pointermove", reveal);
  addEventListener("pointerdown", reveal);

  function frame(now) {
    g.clearRect(0, 0, web.width, web.height);
    const swap = now - lastSwap > 80;
    if (swap) lastSwap = now;

    g.font = "600 14px Consolas, monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = "rgba(255,255,255,.7)";
    cells.forEach((cell, key) => {
      if (now >= cell.until) return cells.delete(key);
      if (swap && Math.random() < 0.5) cell.char = random();
      g.fillText(cell.char, cell.x, cell.y);
    });
    requestAnimationFrame(frame);
  }

  size();
  requestAnimationFrame(frame);
})();
