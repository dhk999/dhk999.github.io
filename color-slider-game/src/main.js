// 8x8 SVG board with 6 tile types, 25% seeded
document.addEventListener('DOMContentLoaded', () => {
  // --- Scoring and Level ---
  let score = 0;
  let level = 1;
  const scoreDisplay = document.getElementById('score-display');
  const levelDisplay = document.getElementById('level-display');
  function updateStatusBar() {
    if (scoreDisplay) scoreDisplay.textContent = `Score: ${score}`;
    if (levelDisplay) levelDisplay.textContent = `Level: ${level}`;
  }
  const svg = document.getElementById('game-svg');
  const boardSize = 8;
  const tileSize = 40;
  const padding = 10;
  const width = boardSize * tileSize + padding * 2;
  const height = boardSize * tileSize + padding * 2;
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);

  // 6 tile colors
  const tileColors = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22'];

  // Board state: null for empty, or 0-5 for tile type
  let board = Array.from({length: boardSize}, () => Array(boardSize).fill(null));

  // Seed 25% of the board (16 tiles)
  function seedBoard() {
    let positions = [];
    for (let y = 0; y < boardSize; y++) {
      for (let x = 0; x < boardSize; x++) {
        positions.push([x, y]);
      }
    }
    shuffle(positions);
    for (let i = 0; i < 16 + (level - 1); i++) {
      const [x, y] = positions[i];
      board[y][x] = Math.floor(Math.random() * tileColors.length);
    }
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  // Drag state
  let drag = null;

  // Tiles to flash (set of [x,y] pairs as 'x,y' string)
  let flashTiles = new Set();
  let flashOn = false;
  // New tile flash state
  let newTile = null; // {x, y}
  let newTileFlash = false;

  function draw() {
    svg.innerHTML = '';
    // Draw grid
    for (let y = 0; y < boardSize; y++) {
      for (let x = 0; x < boardSize; x++) {
        svg.appendChild(makeRect(
          padding + x * tileSize,
          padding + y * tileSize,
          tileSize,
          tileSize,
          '#444',
          6
        ));
      }
    }
    // Draw tiles (with drag offset if needed)
    for (let y = 0; y < boardSize; y++) {
      for (let x = 0; x < boardSize; x++) {
        const tile = board[y][x];
        if (tile !== null) {
          let tx = padding + x * tileSize + 4;
          let ty = padding + y * tileSize + 4;
          if (drag) {
            if (drag.type === 'row' && drag.index === y) {
              tx += drag.offset;
            } else if (drag.type === 'col' && drag.index === x) {
              ty += drag.offset;
            }
          }
          let color = tileColors[tile];
          if (flashTiles.has(`${x},${y}`)) {
            color = flashOn ? '#fff' : tileColors[tile];
          }
          if (newTile && newTile.x === x && newTile.y === y && newTileFlash) {
            color = flashOn ? '#fff' : tileColors[tile];
          }
          const rect = makeRect(
            tx,
            ty,
            tileSize - 8,
            tileSize - 8,
            color,
            8
          );
          rect.style.cursor = 'grab';
          rect.addEventListener('mousedown', e => startDrag(e, x, y));
          rect.addEventListener('touchstart', e => startDrag(e, x, y));
          svg.appendChild(rect);
        }
      }
    }
  }

  function startDrag(e, x, y) {
    e.preventDefault();
    drag = {
      startX: getClientX(e),
      startY: getClientY(e),
      lastX: getClientX(e),
      lastY: getClientY(e),
      type: null, // 'row' or 'col'
      rowIndex: y, // always the row where drag started
      colIndex: x, // always the col where drag started
      index: null, // will be set to rowIndex or colIndex when direction is determined
      offset: 0,
      original: null // will hold the original row/col
    };
    function move(ev) {
      const cx = getClientX(ev);
      const cy = getClientY(ev);
      const dx = cx - drag.startX;
      const dy = cy - drag.startY;
      if (!drag.type) {
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
          drag.type = Math.abs(dx) > Math.abs(dy) ? 'row' : 'col';
          drag.index = drag.type === 'row' ? drag.rowIndex : drag.colIndex;
          // Store the original row/col for comparison
          if (drag.type === 'row') {
            drag.original = board[drag.index].slice();
          } else {
            drag.original = board.map(r => r[drag.index]);
          }
        } else {
          return;
        }
      }
      drag.lastX = cx;
      drag.lastY = cy;
      let offset = drag.type === 'row' ? dx : dy;
      while (offset > tileSize/2) {
        animateShift(1);
        offset -= tileSize;
        drag.startX += drag.type === 'row' ? tileSize : 0;
        drag.startY += drag.type === 'col' ? tileSize : 0;
      }
      while (offset < -tileSize/2) {
        animateShift(-1);
        offset += tileSize;
        drag.startX -= drag.type === 'row' ? tileSize : 0;
        drag.startY -= drag.type === 'col' ? tileSize : 0;
      }
      drag.offset = offset;
      draw();
    }
    function animateShift(dir) {
      if (drag.type === 'row') {
        const row = board[drag.index];
        if (dir > 0) {
          board[drag.index] = [row[boardSize-1], ...row.slice(0, boardSize-1)];
        } else {
          board[drag.index] = [...row.slice(1), row[0]];
        }
      } else if (drag.type === 'col') {
        let col = board.map(r => r[drag.index]);
        if (dir > 0) {
          col = [col[boardSize-1], ...col.slice(0, boardSize-1)];
        } else {
          col = [...col.slice(1), col[0]];
        }
        for (let i = 0; i < boardSize; i++) board[i][drag.index] = col[i];
      }
    }
    function up(ev) {
      if (!drag || !drag.type) {
        drag = null;
        draw();
        cleanup();
        return;
      }
      let before = drag.original;
      let after;
      if (drag.type === 'row') {
        after = board[drag.index];
      } else {
        after = board.map(r => r[drag.index]);
      }
      let changed = before && after && before.some((v, i) => v !== after[i]);
      drag = null;
      if (!changed) {
        draw();
        cleanup();
        return;
      }
      let toErase = findAllMatches();
      if (toErase.size > 0) {
        flashAndErase(toErase, addRandomTile);
      } else {
        addRandomTile();
      }
      cleanup();
    }
    function cleanup() {
      window.removeEventListener('mousemove', move);
      window.removeEventListener('mouseup', up);
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', up);
    }
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
    window.addEventListener('touchmove', move);
    window.addEventListener('touchend', up);
  }

  // Find all horizontal/vertical runs of 4+ and return a Set of "x,y" keys
  function findAllMatches() {
    let toErase = new Set();
    // Rows
    for (let y = 0; y < boardSize; y++) {
      let runColor = null, runStart = 0, runLen = 0;
      for (let x = 0; x <= boardSize; x++) {
        let t = x < boardSize ? board[y][x] : null;
        if (t !== null && t === runColor) {
          runLen++;
        } else {
          if (runColor !== null && runLen >= 4) {
            for (let i = runStart; i < runStart + runLen; i++) {
              toErase.add(`${i},${y}`);
            }
          }
          runColor = t;
          runStart = x;
          runLen = 1;
        }
      }
    }
    // Columns
    for (let x = 0; x < boardSize; x++) {
      let runColor = null, runStart = 0, runLen = 0;
      for (let y = 0; y <= boardSize; y++) {
        let t = y < boardSize ? board[y][x] : null;
        if (t !== null && t === runColor) {
          runLen++;
        } else {
          if (runColor !== null && runLen >= 4) {
            for (let i = runStart; i < runStart + runLen; i++) {
              toErase.add(`${x},${i}`);
            }
          }
          runColor = t;
          runStart = y;
          runLen = 1;
        }
      }
    }
    return toErase;
  }

  // Flash and erase all tiles in the set, then redraw
  function flashAndErase(toErase, callback) {
    flashTiles = toErase;
    let flashes = 0;
    function flashAnim() {
      flashOn = !flashOn;
      draw();
      flashes++;
      if (flashes < 6) {
        setTimeout(flashAnim, 80);
      } else {
        // Remove tiles and update score
        let removed = 0;
        for (const key of flashTiles) {
          const [x, y] = key.split(',').map(Number);
          if (board[y][x] !== null) {
            board[y][x] = null;
            removed++;
          }
        }
        if (removed > 0) {
          score += removed * 10 * level;
          updateStatusBar();
        }
        flashTiles = new Set();
        flashOn = false;
        draw();
        // Check if board is empty (level up)
        if (isBoardEmpty()) {
          setTimeout(() => {
            level++;
            updateStatusBar();
            board = Array.from({length: boardSize}, () => Array(boardSize).fill(null));
            seedBoard();
            draw();
          }, 500);
        } else if (callback) {
          callback();
        }
      }
    }
    flashAnim();
  }

  function isBoardEmpty() {
    for (let y = 0; y < boardSize; y++) {
      for (let x = 0; x < boardSize; x++) {
        if (board[y][x] !== null) return false;
      }
    }
    return true;
  }

  // Add a random tile to a random empty cell
  function addRandomTile() {
    let empties = [];
    for (let y = 0; y < boardSize; y++) {
      for (let x = 0; x < boardSize; x++) {
        if (board[y][x] === null) empties.push([x, y]);
      }
    }
    if (empties.length === 0) return;
    const [x, y] = empties[Math.floor(Math.random() * empties.length)];
    board[y][x] = Math.floor(Math.random() * tileColors.length);
    newTile = {x, y};
    newTileFlash = true;
    let flashes = 0;
    function flashNewTile() {
      flashOn = !flashOn;
      draw();
      flashes++;
      if (flashes < 6) {
        setTimeout(flashNewTile, 80);
      } else {
        newTile = null;
        newTileFlash = false;
        flashOn = false;
        // After flashing, check for matches from the new tile
        let toErase = findAllMatches();
        if (toErase.size > 0) {
          flashAndErase(toErase);
        } else {
          draw();
        }
      }
    }
    flashNewTile();
  }

  function getClientX(e) {
    return e.touches ? e.touches[0].clientX : e.clientX;
  }
  function getClientY(e) {
    return e.touches ? e.touches[0].clientY : e.clientY;
  }

  function makeRect(x, y, w, h, fill, rx = 6) {
    let rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', w);
    rect.setAttribute('height', h);
    rect.setAttribute('rx', rx);
    rect.setAttribute('fill', fill);
    return rect;
  }

  // --- Init ---
  seedBoard();
  updateStatusBar();
  draw();
});
