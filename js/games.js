(() => {
   const page = document.querySelector(".games-shell");
   if (!page) return;

   let tetrisTimer = 0;
   let botTimer = 0;
   let activeGame = "puzzle";

   function stopGames() {
      window.clearInterval(tetrisTimer);
      window.clearTimeout(botTimer);
      window.removeEventListener("naile:pagehide", stopGames);
      document.removeEventListener("keydown", handleTetrisKeys);
   }

   window.addEventListener("naile:pagehide", stopGames, { once: true });

   // Sliding puzzle
   const puzzleBoard = page.querySelector("[data-puzzle-board]");
   const puzzleMoves = page.querySelector("[data-puzzle-moves]");
   const puzzleStatus = page.querySelector("[data-puzzle-status]");
   const puzzleGoal = Array.from({ length: 15 }, (_, index) => index + 1).concat(0);
   let puzzle = puzzleGoal.slice();
   let moveCount = 0;
   let puzzleComplete = false;

   function renderPuzzle() {
      puzzleBoard.replaceChildren();
      puzzle.forEach((value, index) => {
         const tile = document.createElement("button");
         tile.type = "button";
         tile.className = "puzzle-tile";
         tile.textContent = value ? String(value) : "";
         tile.disabled = value === 0 || puzzleComplete;
         tile.dataset.puzzleIndex = String(index);
         tile.setAttribute("aria-label", value ? `Tile ${value}` : "Empty space");
         puzzleBoard.append(tile);
      });
      puzzleMoves.textContent = String(moveCount);
   }

   function isPuzzleSolved() {
      return puzzle.every((value, index) => value === puzzleGoal[index]);
   }

   function slideTile(index) {
      if (puzzleComplete) return;
      const emptyIndex = puzzle.indexOf(0);
      const rowDistance = Math.abs(Math.floor(index / 4) - Math.floor(emptyIndex / 4));
      const columnDistance = Math.abs((index % 4) - (emptyIndex % 4));
      if (rowDistance + columnDistance !== 1) return;

      [puzzle[index], puzzle[emptyIndex]] = [puzzle[emptyIndex], puzzle[index]];
      moveCount += 1;
      puzzleComplete = isPuzzleSolved();
      puzzleStatus.textContent = puzzleComplete ? `Solved in ${moveCount} moves! ✨` : "Keep going, you’ve got this ♡";
      renderPuzzle();
   }

   function shufflePuzzle() {
      puzzle = puzzleGoal.slice();
      let previousEmpty = -1;
      for (let step = 0; step < 120; step += 1) {
         const emptyIndex = puzzle.indexOf(0);
         const row = Math.floor(emptyIndex / 4);
         const column = emptyIndex % 4;
         const choices = [
            row > 0 ? emptyIndex - 4 : -1,
            row < 3 ? emptyIndex + 4 : -1,
            column > 0 ? emptyIndex - 1 : -1,
            column < 3 ? emptyIndex + 1 : -1,
         ].filter((candidate) => candidate !== -1 && candidate !== previousEmpty);
         const nextIndex = choices[Math.floor(Math.random() * choices.length)];
         [puzzle[emptyIndex], puzzle[nextIndex]] = [puzzle[nextIndex], puzzle[emptyIndex]];
         previousEmpty = emptyIndex;
      }
      moveCount = 0;
      puzzleComplete = false;
      puzzleStatus.textContent = "Fresh puzzle! Slide a tile to begin ✨";
      renderPuzzle();
   }

   puzzleBoard.addEventListener("click", (event) => {
      const tile = event.target.closest("[data-puzzle-index]");
      if (tile) slideTile(Number(tile.dataset.puzzleIndex));
   });
   page.querySelector("[data-puzzle-shuffle]").addEventListener("click", shufflePuzzle);
   shufflePuzzle();

   // Y2K Tetris
   const tetrisCanvas = page.querySelector("[data-tetris-board]");
   const tetrisContext = tetrisCanvas.getContext("2d");
   const nextCanvas = page.querySelector("[data-tetris-next]");
   const nextContext = nextCanvas.getContext("2d");
   const scoreElement = page.querySelector("[data-tetris-score]");
   const linesElement = page.querySelector("[data-tetris-lines]");
   const tetrisStatus = page.querySelector("[data-tetris-status]");
   const startButton = page.querySelector('[data-tetris-action="start"]');
   const pauseButton = page.querySelector('[data-tetris-action="pause"]');
   const columns = 12;
   const rows = 20;
   const cellSize = 20;
   const colors = {
      I: "#67efff",
      O: "#ffe66d",
      T: "#d69bff",
      S: "#80f0b1",
      Z: "#ff82c8",
      J: "#8aa8ff",
      L: "#ffad72",
   };
   const shapes = {
      I: [[1, 1, 1, 1]],
      O: [[1, 1], [1, 1]],
      T: [[0, 1, 0], [1, 1, 1]],
      S: [[0, 1, 1], [1, 1, 0]],
      Z: [[1, 1, 0], [0, 1, 1]],
      J: [[1, 0, 0], [1, 1, 1]],
      L: [[0, 0, 1], [1, 1, 1]],
   };
   let tetrisGrid;
   let activePiece;
   let nextType;
   let pieceBag = [];
   let tetrisScore = 0;
   let clearedLines = 0;
   let tetrisRunning = false;
   let tetrisPaused = false;
   let tetrisOver = false;

   function emptyGrid() {
      return Array.from({ length: rows }, () => Array(columns).fill(""));
   }

   function drawBlock(context, x, y, size, color) {
      context.fillStyle = color;
      context.fillRect(x + 1, y + 1, size - 2, size - 2);
      context.fillStyle = "rgba(255, 255, 255, 0.68)";
      context.fillRect(x + 2, y + 2, size - 4, Math.max(2, Math.floor(size / 7)));
      context.strokeStyle = "rgba(24, 21, 74, 0.55)";
      context.lineWidth = 1;
      context.strokeRect(x + 1.5, y + 1.5, size - 3, size - 3);
   }

   function drawTetris() {
      tetrisContext.fillStyle = "#171735";
      tetrisContext.fillRect(0, 0, tetrisCanvas.width, tetrisCanvas.height);
      tetrisContext.strokeStyle = "rgba(195, 190, 255, 0.12)";
      tetrisContext.lineWidth = 1;
      for (let x = 0; x <= tetrisCanvas.width; x += cellSize) {
         tetrisContext.beginPath();
         tetrisContext.moveTo(x + 0.5, 0);
         tetrisContext.lineTo(x + 0.5, tetrisCanvas.height);
         tetrisContext.stroke();
      }
      for (let y = 0; y <= tetrisCanvas.height; y += cellSize) {
         tetrisContext.beginPath();
         tetrisContext.moveTo(0, y + 0.5);
         tetrisContext.lineTo(tetrisCanvas.width, y + 0.5);
         tetrisContext.stroke();
      }

      tetrisGrid.forEach((row, y) => row.forEach((type, x) => {
         if (type) drawBlock(tetrisContext, x * cellSize, y * cellSize, cellSize, colors[type]);
      }));

      if (activePiece) {
         activePiece.shape.forEach((row, y) => row.forEach((filled, x) => {
            if (filled && activePiece.y + y >= 0) {
               drawBlock(
                  tetrisContext,
                  (activePiece.x + x) * cellSize,
                  (activePiece.y + y) * cellSize,
                  cellSize,
                  colors[activePiece.type]
               );
            }
         }));
      }
      drawNextPiece();
   }

   function drawNextPiece() {
      nextContext.fillStyle = "#171735";
      nextContext.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
      if (!nextType) return;
      const shape = shapes[nextType];
      const size = 20;
      const offsetX = Math.floor((nextCanvas.width - shape[0].length * size) / 2);
      const offsetY = Math.floor((nextCanvas.height - shape.length * size) / 2);
      shape.forEach((row, y) => row.forEach((filled, x) => {
         if (filled) drawBlock(nextContext, offsetX + x * size, offsetY + y * size, size, colors[nextType]);
      }));
   }

   function takeFromBag() {
      if (pieceBag.length === 0) {
         pieceBag = Object.keys(shapes);
         for (let index = pieceBag.length - 1; index > 0; index -= 1) {
            const swapIndex = Math.floor(Math.random() * (index + 1));
            [pieceBag[index], pieceBag[swapIndex]] = [pieceBag[swapIndex], pieceBag[index]];
         }
      }
      return pieceBag.pop();
   }

   function collides(piece, x = piece.x, y = piece.y, shape = piece.shape) {
      return shape.some((row, rowIndex) => row.some((filled, columnIndex) => {
         if (!filled) return false;
         const boardX = x + columnIndex;
         const boardY = y + rowIndex;
         return boardX < 0 || boardX >= columns || boardY >= rows ||
            (boardY >= 0 && tetrisGrid[boardY][boardX]);
      }));
   }

   function createPiece(type) {
      const shape = shapes[type].map((row) => row.slice());
      return { type, shape, x: Math.floor((columns - shape[0].length) / 2), y: 0 };
   }

   function spawnPiece() {
      const type = nextType;
      nextType = takeFromBag();
      activePiece = createPiece(type);
      if (collides(activePiece)) {
         tetrisRunning = false;
         tetrisOver = true;
         window.clearInterval(tetrisTimer);
         tetrisStatus.textContent = `Game over! Score: ${tetrisScore}. Hit restart to play again.`;
         startButton.disabled = true;
         pauseButton.disabled = true;
      }
      drawTetris();
   }

   function lockPiece() {
      activePiece.shape.forEach((row, y) => row.forEach((filled, x) => {
         if (filled && activePiece.y + y >= 0) {
            tetrisGrid[activePiece.y + y][activePiece.x + x] = activePiece.type;
         }
      }));

      let removed = 0;
      for (let y = rows - 1; y >= 0; y -= 1) {
         if (tetrisGrid[y].every(Boolean)) {
            tetrisGrid.splice(y, 1);
            tetrisGrid.unshift(Array(columns).fill(""));
            removed += 1;
            y += 1;
         }
      }
      if (removed) {
         clearedLines += removed;
         tetrisScore += [0, 100, 300, 500, 800][removed] * Math.ceil(clearedLines / 10);
         scoreElement.textContent = String(tetrisScore);
         linesElement.textContent = String(clearedLines);
      }
      spawnPiece();
   }

   function dropPiece(awardPoint = false) {
      if (!activePiece || !tetrisRunning || tetrisPaused) return;
      if (!collides(activePiece, activePiece.x, activePiece.y + 1)) {
         activePiece.y += 1;
         if (awardPoint) {
            tetrisScore += 1;
            scoreElement.textContent = String(tetrisScore);
         }
      } else {
         lockPiece();
      }
      drawTetris();
   }

   function rotatePiece() {
      const rotated = activePiece.shape[0].map((_, columnIndex) =>
         activePiece.shape.map((row) => row[columnIndex]).reverse()
      );
      for (const offset of [0, -1, 1, -2, 2]) {
         if (!collides(activePiece, activePiece.x + offset, activePiece.y, rotated)) {
            activePiece.shape = rotated;
            activePiece.x += offset;
            drawTetris();
            return;
         }
      }
   }

   function setGravity() {
      window.clearInterval(tetrisTimer);
      if (tetrisRunning && !tetrisPaused) {
         tetrisTimer = window.setInterval(() => dropPiece(), Math.max(110, 650 - Math.floor(clearedLines / 10) * 55));
      }
   }

   function resetTetris(startImmediately) {
      window.clearInterval(tetrisTimer);
      tetrisGrid = emptyGrid();
      pieceBag = [];
      nextType = takeFromBag();
      tetrisScore = 0;
      clearedLines = 0;
      tetrisOver = false;
      tetrisPaused = false;
      tetrisRunning = startImmediately;
      scoreElement.textContent = "0";
      linesElement.textContent = "0";
      startButton.disabled = startImmediately;
      pauseButton.disabled = !startImmediately;
      pauseButton.textContent = "Ⅱ pause";
      tetrisStatus.textContent = startImmediately ? "Game on! You’ve got this ✨" : "Press start to play!";
      spawnPiece();
      setGravity();
   }

   function togglePause() {
      if (!tetrisRunning || tetrisOver) return;
      tetrisPaused = !tetrisPaused;
      pauseButton.textContent = tetrisPaused ? "▶ resume" : "Ⅱ pause";
      tetrisStatus.textContent = tetrisPaused ? "Paused — take your time ♡" : "Game on! You’ve got this ✨";
      setGravity();
      drawTetris();
   }

   function handleTetrisKeys(event) {
      if (!page.contains(event.target) || event.target.matches("input, textarea, select, [contenteditable='true']")) return;
      const key = event.key.toLowerCase();
      if (key === "p") {
         event.preventDefault();
         togglePause();
         return;
      }
      if (!tetrisRunning || tetrisPaused || tetrisOver) return;
      if (["arrowleft", "arrowright", "arrowdown", "arrowup", " "].includes(key)) event.preventDefault();
      if (key === "arrowleft" && !collides(activePiece, activePiece.x - 1, activePiece.y)) {
         activePiece.x -= 1;
      } else if (key === "arrowright" && !collides(activePiece, activePiece.x + 1, activePiece.y)) {
         activePiece.x += 1;
      } else if (key === "arrowdown") {
         dropPiece(true);
         return;
      } else if (key === "arrowup") {
         rotatePiece();
         return;
      } else if (key === " ") {
         while (!collides(activePiece, activePiece.x, activePiece.y + 1)) {
            activePiece.y += 1;
            tetrisScore += 2;
         }
         scoreElement.textContent = String(tetrisScore);
         lockPiece();
      }
      drawTetris();
   }

   startButton.addEventListener("click", () => {
      if (tetrisOver) return;
      tetrisRunning = true;
      startButton.disabled = true;
      pauseButton.disabled = false;
      tetrisStatus.textContent = "Game on! You’ve got this ✨";
      setGravity();
      tetrisCanvas.focus();
   });
   pauseButton.addEventListener("click", togglePause);
   page.querySelector('[data-tetris-action="restart"]').addEventListener("click", () => resetTetris(true));
   document.addEventListener("keydown", handleTetrisKeys);
   resetTetris(false);

   // Tic-tac-toe
   const xoBoard = page.querySelector("[data-xo-board]");
   const xoStatus = page.querySelector("[data-xo-status]");
   const playerScoreElement = page.querySelector("[data-xo-player-score]");
   const botScoreElement = page.querySelector("[data-xo-bot-score]");
   const tieScoreElement = page.querySelector("[data-xo-tie-score]");
   const winLines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
   ];
   let xoCells = Array(9).fill("");
   let roundFinished = false;
   let botIsPlaying = false;
   let perfectBotRound = false;
   let playerWins = 0;
   let botWins = 0;
   let ties = 0;

   function resultFor(board) {
      for (const [first, second, third] of winLines) {
         if (board[first] && board[first] === board[second] && board[first] === board[third]) {
            return board[first];
         }
      }
      return board.every(Boolean) ? "tie" : "";
   }

   function minimax(board, player) {
      const result = resultFor(board);
      if (result === "O") return 10;
      if (result === "X") return -10;
      if (result === "tie") return 0;

      const scores = [];
      board.forEach((cell, index) => {
         if (cell) return;
         board[index] = player;
         scores.push(minimax(board, player === "O" ? "X" : "O"));
         board[index] = "";
      });
      return player === "O" ? Math.max(...scores) : Math.min(...scores);
   }

   function bestBotMoves() {
      let bestScore = -Infinity;
      const bestMoves = [];
      xoCells.forEach((cell, index) => {
         if (cell) return;
         xoCells[index] = "O";
         const score = minimax(xoCells, "X");
         xoCells[index] = "";
         if (score > bestScore) {
            bestScore = score;
            bestMoves.length = 0;
            bestMoves.push(index);
         } else if (score === bestScore) {
            bestMoves.push(index);
         }
      });
      return bestMoves;
   }

   function renderXoBoard() {
      xoBoard.replaceChildren();
      xoCells.forEach((mark, index) => {
         const cell = document.createElement("button");
         cell.type = "button";
         cell.className = "xo-cell";
         cell.textContent = mark;
         cell.dataset.xoIndex = String(index);
         if (mark) cell.dataset.mark = mark;
         cell.disabled = Boolean(mark) || roundFinished || botIsPlaying;
         cell.setAttribute("aria-label", `Square ${index + 1}${mark ? `, ${mark}` : ", empty"}`);
         xoBoard.append(cell);
      });
   }

   function finishRound(result) {
      roundFinished = true;
      if (result === "X") {
         playerWins += 1;
         playerScoreElement.textContent = String(playerWins);
         xoStatus.textContent = "You win! Cute and clever ✨";
      } else if (result === "O") {
         botWins += 1;
         botScoreElement.textContent = String(botWins);
         xoStatus.textContent = "The bot got this one! Run it back ♡";
      } else {
         ties += 1;
         tieScoreElement.textContent = String(ties);
         xoStatus.textContent = "It’s a tie! Nice game ♡";
      }
      renderXoBoard();
   }

   function playBotTurn() {
      botIsPlaying = true;
      xoStatus.textContent = "Bot is thinking…";
      renderXoBoard();
      botTimer = window.setTimeout(() => {
         botIsPlaying = false;
         const bestMoves = bestBotMoves();
         const emptyMoves = xoCells.map((cell, index) => cell ? -1 : index).filter((index) => index >= 0);
         const imperfectMoves = emptyMoves.filter((index) => !bestMoves.includes(index));
         const choices = perfectBotRound || imperfectMoves.length === 0 ? bestMoves : imperfectMoves;
         const chosen = choices[Math.floor(Math.random() * choices.length)];
         xoCells[chosen] = "O";
         const result = resultFor(xoCells);
         if (result) finishRound(result);
         else {
            xoStatus.textContent = "Your turn — pick a square ♡";
            renderXoBoard();
         }
      }, 350);
   }

   function startXoRound() {
      window.clearTimeout(botTimer);
      xoCells = Array(9).fill("");
      roundFinished = false;
      botIsPlaying = false;
      perfectBotRound = Math.random() < 0.3;
      xoStatus.textContent = "Your turn — pick a square ♡";
      renderXoBoard();
   }

   xoBoard.addEventListener("click", (event) => {
      const cell = event.target.closest("[data-xo-index]");
      if (!cell || roundFinished || botIsPlaying) return;
      const index = Number(cell.dataset.xoIndex);
      if (xoCells[index]) return;
      xoCells[index] = "X";
      const result = resultFor(xoCells);
      if (result) finishRound(result);
      else playBotTurn();
   });
   page.querySelector("[data-xo-reset]").addEventListener("click", startXoRound);
   startXoRound();

   function switchGame(gameName, focusTab = false) {
      const selectedTab = page.querySelector(`[data-game-tab="${gameName}"]`);
      const selectedPanel = page.querySelector(`#${gameName}`);
      if (!selectedTab || !selectedPanel) return;

      if (activeGame === "tetris" && gameName !== "tetris" && tetrisRunning && !tetrisPaused) {
         togglePause();
      }

      activeGame = gameName;
      page.querySelectorAll("[data-game-tab]").forEach((tab) => {
         const isSelected = tab === selectedTab;
         tab.setAttribute("aria-selected", String(isSelected));
         tab.tabIndex = isSelected ? 0 : -1;
      });
      page.querySelectorAll(".game-window").forEach((panel) => {
         panel.hidden = panel !== selectedPanel;
      });
      if (focusTab) selectedTab.focus();
   }

   page.querySelectorAll("[data-game-tab]").forEach((tab, index, tabs) => {
      tab.addEventListener("click", () => switchGame(tab.dataset.gameTab));
      tab.addEventListener("keydown", (event) => {
         let nextIndex = index;
         if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
         else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
         else if (event.key === "Home") nextIndex = 0;
         else if (event.key === "End") nextIndex = tabs.length - 1;
         else return;

         event.preventDefault();
         switchGame(tabs[nextIndex].dataset.gameTab, true);
      });
   });
})();
