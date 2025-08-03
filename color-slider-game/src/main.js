document.addEventListener('DOMContentLoaded', () => {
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

  const tileColors = ['#e74c3c', '#3498db', '#f1c40f', '#2ecc71', '#9b59b6', '#e67e22'];
  let board = Array.from({length: boardSize}, () => Array(boardSize).fill(null));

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

  let drag = null;
  let flashTiles = new Set();
  let flashOn = false;
  let newTileFlash = false;

  function draw() {
    svg.innerHTML = '';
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
          const rect = makeRect(tx, ty, tileSize - 8, tileSize - 8, color, 8);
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
      type: null,
      rowIndex: y,
      colIndex: x,
      index: null,
      offset: 0,
      original: null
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
          drag.original = drag.type === 'row'
            ? board[drag.index].slice()
            : board.map(r => r[drag.index]);
        } else return;
      }
      drag.lastX = cx;
      drag.lastY = cy;
      let offset = drag.type === 'row' ? dx : dy;
      while (offset > tileSize / 2) {
        animateShift(1);
        offset -= tileSize;
        drag.startX += drag.type === 'row' ? tileSize : 0;
        drag.startY += drag.type === 'col' ? tileSize : 0;
      }
      while (offset < -tileSize / 2) {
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
        board[drag.index] = dir > 0
          ? [row[boardSize - 1], ...row.slice(0, boardSize - 1)]
          : [...row.slice(1), row[0]];
      } else if (drag.type === 'col') {
        let col = board.map(r => r[drag.index]);
        col = dir > 0
          ? [col[boardSize - 1], ...col.slice(0, boardSize - 1)]
          : [...col.slice(1), col[0]];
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
      let after = drag.type === 'row'
        ? board[drag.index]
        : board.map(r => r[drag.index]);
      let changed = before && after && before.some((v, i) => v !== after[i]);
      drag = null;
      if (!changed) {
        draw();
        cleanup();
        return;
      }
      let toErase = findAllMatches();
      if (toErase.size > 0) {
        flashAndErase(toErase, () => {
          const count = score >= 100 ? 2 : 1;
          addRandomTiles(count);
        });
      } else {
        const count = score >= 100 ? 2 : 1;
        addRandomTiles(count);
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

  function findAllMatches() {
    let toErase = new Set();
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

        if (level == 1 && score >= 100) {
          level++;
          updateStatusBar();
        }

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

  function addRandomTiles(count = 1) {
    let empties = [];
    for (let y = 0; y < boardSize; y++) {
      for (let x = 0; x < boardSize; x++) {
        if (board[y][x] === null) empties.push([x, y]);
      }
    }
    if (empties.length === 0 || count === 0) return;

    shuffle(empties);
    const toAdd = empties.slice(0, count);
    const added = [];

    for (const [x, y] of toAdd) {
      board[y][x] = Math.floor(Math.random() * tileColors.length);
      added.push({ x, y });
    }

    let flashes = 0;
    flashOn = false;
    newTileFlash = true;

    function flashNewTiles() {
      flashOn = !flashOn;
      drawFlashingTiles(added);
      flashes++;
      if (flashes < 6) {
        setTimeout(flashNewTiles, 80);
      } else {
        newTileFlash = false;
        flashOn = false;
        draw();
        const toErase = findAllMatches();
        if (toErase.size > 0) {
          flashAndErase(toErase);
        }
      }
    }

    flashNewTiles();
  }

  function drawFlashingTiles(tiles) {
    svg.innerHTML = '';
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

    const flashingSet = new Set(tiles.map(({ x, y }) => `${x},${y}`));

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
          if (flashingSet.has(`${x},${y}`) && newTileFlash) {
            color = flashOn ? '#fff' : tileColors[tile];
          }
          const rect = makeRect(tx, ty, tileSize - 8, tileSize - 8, color, 8);
          rect.style.cursor = 'grab';
          rect.addEventListener('mousedown', e => startDrag(e, x, y));
          rect.addEventListener('touchstart', e => startDrag(e, x, y));
          svg.appendChild(rect);
        }
      }
    }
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
