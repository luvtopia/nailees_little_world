(() => {
   const params = new URLSearchParams(location.search);
   if (params.get("embed") === "1") {
      document.body.classList.add("is-embed");
   }

   const canvas = document.getElementById("garden-canvas");
   const ctx = canvas.getContext("2d");
   if (!ctx) {
      console.error("The garden canvas could not be initialized.");
      return;
   }
   ctx.imageSmoothingEnabled = false;

   const width = canvas.width;
   const height = canvas.height;
   const hudHearts = document.getElementById("hud-hearts");
   const hudBananas = document.getElementById("hud-bananas");
   const hudWater = document.getElementById("hud-water");
   const hudTip = document.getElementById("hud-tip");
   const buttons = Array.from(document.querySelectorAll("#tool-bar .pixel-btn"));
   const particles = [];
   const sparkles = [];
   let animationFrameId = 0;
   let tick = 0;
   let tool = "pet";
   let hearts = 0;
   let bananas = 0;
   let water = 0;
   let stopped = false;

   const bubu = {
      x: 300,
      y: 245,
      dir: 1,
      speed: 0.65,
      moving: true,
      action: "idle",
      actionTimer: 0,
      restTimer: 0,
      blink: 0,
      happy: 0,
   };

   const rabbits = [
      { x: 115, y: 290, dir: 1, speed: 0.35 },
      { x: 475, y: 275, dir: -1, speed: 0.28 },
      { x: 550, y: 310, dir: 1, speed: 0.22 },
   ];

   function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
   }

   function particle(x, y, color, count = 8) {
      for (let i = 0; i < count; i += 1) {
         particles.push({
            x,
            y,
            vx: (Math.random() - 0.5) * 2.5,
            vy: -Math.random() * 2 - 0.5,
            life: 35,
            color,
         });
      }
   }

   function heartParticle(x, y) {
      sparkles.push({ x, y, life: 70 });
   }

   function drawTree(x, y, size = 1, dark = false) {
      const trunk = dark ? "#704b36" : "#956044";
      const leaves = dark ? "#205b48" : "#327d54";
      const light = dark ? "#347b57" : "#58a76b";

      rect(x - 13 * size, y + 24 * size, 48 * size, 8 * size, "#204d3d");
      rect(x + 5 * size, y - 10 * size, 15 * size, 48 * size, trunk);
      rect(x + 9 * size, y, 4 * size, 30 * size, "#b07b50");
      rect(x - 10 * size, y - 46 * size, 45 * size, 28 * size, leaves);
      rect(x - 2 * size, y - 65 * size, 35 * size, 25 * size, leaves);
      rect(x + 12 * size, y - 79 * size, 15 * size, 19 * size, light);
      rect(x - 18 * size, y - 36 * size, 18 * size, 18 * size, light);
      rect(x + 28 * size, y - 40 * size, 15 * size, 18 * size, light);
   }

   function drawBackground() {
      rect(0, 0, width, height, "#9bd5bd");
      rect(490, 28, 55, 55, "#ffe7a0");
      rect(500, 18, 35, 75, "#ffe7a0");

      for (let i = 0; i < 9; i += 1) {
         drawTree(i * 90 - 20, 145 + (i % 2) * 15, 0.85, true);
      }

      rect(0, 165, width, 195, "#68a96c");
      rect(0, 165, width, 8, "#8acb7b");
      rect(0, 278, width, 82, "#bd986a");
      rect(0, 278, width, 6, "#d7b68a");

      for (let i = 0; i < 20; i += 1) {
         const x = (i * 47 + 20) % width;
         rect(x, 302 + (i % 3) * 13, 9, 3, "#a9815c");
      }

      for (let i = 0; i < 70; i += 1) {
         const x = (i * 73 + 17) % width;
         const y = 180 + (i * 29) % 170;
         if (y > 278 && y < 340) continue;
         rect(x, y, 3, 7, "#438c5c");
         rect(x + 4, y + 2, 3, 5, "#a4d477");
      }

      for (let i = 0; i < 16; i += 1) {
         const x = (i * 83 + 25) % width;
         const y = 195 + (i * 31) % 72;
         rect(x, y, 4, 4, "#fff0a6");
         rect(x - 3, y + 2, 3, 3, "#f49ab2");
         rect(x + 4, y + 2, 3, 3, "#f49ab2");
      }

      drawTree(-15, 195, 1.45);
      drawTree(555, 185, 1.4);
      drawTree(590, 225, 0.8);
   }

   function drawBubu() {
      const x = Math.round(bubu.x);
      const y = Math.round(bubu.y);
      const flip = (pixelX) => bubu.dir === 1 ? pixelX : 32 - pixelX;
      const pixel = (pixelX, pixelY, w, h, color) => {
         rect(x + flip(pixelX), y + pixelY, w, h, color);
      };

      const walking = bubu.moving && bubu.action === "idle";
      const legMove = walking ? Math.floor(tick / 8) % 2 * 3 : 0;

      rect(x + 2, y + 34, 34, 6, "#47764c");

      const tailWave = Math.sin(tick / 8) * 3;
      pixel(1, 13 + tailWave, 5, 5, "#75472d");
      pixel(0, 17 + tailWave, 5, 9, "#75472d");
      pixel(2, 24 + tailWave, 6, 4, "#75472d");
      pixel(6, 25 + tailWave, 5, 4, "#75472d");

      pixel(9, 29, 7, 8 - legMove, "#71452e");
      pixel(21, 29, 7, 8 + legMove, "#71452e");
      pixel(7, 35 - legMove, 9, 4, "#f1b18c");
      pixel(21, 35 + legMove, 9, 4, "#f1b18c");
      pixel(7, 14, 22, 18, "#9b603d");
      pixel(12, 19, 13, 11, "#e9b78b");

      if (bubu.action === "banana" && bubu.actionTimer > 0) {
         pixel(3, 17, 9, 5, "#9b603d");
         pixel(8, 11, 5, 9, "#9b603d");
      } else if (bubu.action === "drink" && bubu.actionTimer > 0) {
         pixel(24, 17, 8, 5, "#9b603d");
         pixel(25, 12, 5, 8, "#9b603d");
      } else {
         pixel(3, 18, 7, 12, "#9b603d");
         pixel(26, 18, 7, 12, "#9b603d");
      }

      pixel(5, 0, 25, 22, "#a66b45");
      pixel(1, 7, 8, 9, "#a66b45");
      pixel(26, 7, 8, 9, "#a66b45");
      pixel(3, 9, 4, 5, "#e9a58a");
      pixel(28, 9, 4, 5, "#e9a58a");
      pixel(9, 7, 17, 14, "#f0c49a");

      if (bubu.blink > 0) {
         pixel(12, 11, 3, 1, "#38251d");
         pixel(21, 11, 3, 1, "#38251d");
      } else {
         pixel(13, 10, 3, 4, "#38251d");
         pixel(22, 10, 3, 4, "#38251d");
         pixel(13, 10, 1, 1, "#ffffff");
         pixel(22, 10, 1, 1, "#ffffff");
      }

      pixel(17, 15, 4, 3, "#75452f");
      pixel(16, 19, 2, 1, "#73432e");
      pixel(19, 19, 2, 1, "#73432e");
      pixel(7, 16, 3, 2, "#ed9b8c");
      pixel(27, 16, 3, 2, "#ed9b8c");

      if (bubu.action === "banana" && bubu.actionTimer > 0) {
         pixel(27, 17, 6, 3, "#ffe36b");
         pixel(29, 20, 5, 3, "#ffe36b");
         pixel(28, 16, 2, 2, "#8a6337");
      } else if (bubu.action === "drink" && bubu.actionTimer > 0) {
         pixel(28, 17, 7, 8, "#72d8e8");
         pixel(27, 17, 9, 2, "#d5faff");
         pixel(30, 19, 3, 3, "#ffffff");
      }

      if (bubu.happy > 0 && tick % 20 < 10) {
         rect(x + 8, y - 15, 5, 5, "#ffb5c8");
         rect(x + 21, y - 22, 5, 5, "#ffb5c8");
      }

      if (bubu.happy > 0 && tick % 12 === 0) {
         heartParticle(x + 17, y - 20);
      }
   }

   function drawRabbit(rabbit) {
      const x = Math.round(rabbit.x);
      const y = Math.round(rabbit.y);
      const leg = Math.floor(tick / 12) % 2 * 2;
      const facingRight = rabbit.dir === 1;

      rect(x, y + 20, 25, 4, "#47764c");
      rect(x + 5, y + 7, 18, 12, "#f5f0e8");
      rect(x + (facingRight ? 17 : 0), y + 3, 12, 12, "#fff9f0");
      rect(x + (facingRight ? 19 : 3), y - 9, 4, 13, "#fff9f0");
      rect(x + (facingRight ? 25 : 8), y - 12, 4, 16, "#fff9f0");
      rect(x + (facingRight ? 20 : 4), y - 7, 2, 8, "#edb2b5");
      rect(x + (facingRight ? 25 : 3), y + 7, 2, 2, "#40372f");
      rect(x + (facingRight ? 1 : 23), y + 12, 6, 6, "#ffffff");
      rect(x + 6 + leg, y + 17, 6, 4, "#e9cfc5");
      rect(x + 17 - leg, y + 17, 6, 4, "#e9cfc5");
   }

   function updateBubu() {
      if (bubu.actionTimer > 0) {
         bubu.actionTimer -= 1;
         if (bubu.actionTimer === 0) {
            bubu.action = "idle";
            bubu.moving = true;
         }
      } else if (bubu.restTimer > 0) {
         bubu.restTimer -= 1;
         if (bubu.restTimer === 0) bubu.moving = true;
      } else {
         if (Math.random() < 0.008) bubu.dir *= -1;
         if (Math.random() < 0.005) {
            bubu.moving = false;
            bubu.restTimer = 72;
         }
      }

      if (bubu.moving && bubu.action === "idle") {
         bubu.x += bubu.dir * bubu.speed;
         if (bubu.x > 560) bubu.dir = -1;
         if (bubu.x < 40) bubu.dir = 1;
      }

      if (bubu.happy > 0) bubu.happy -= 1;
      if (bubu.blink > 0) bubu.blink -= 1;
      else if (Math.random() < 0.015) bubu.blink = 7;
   }

   function updateRabbits() {
      rabbits.forEach((rabbit) => {
         rabbit.x += rabbit.dir * rabbit.speed;
         if (rabbit.x > 590) rabbit.dir = -1;
         if (rabbit.x < 20) rabbit.dir = 1;
      });
   }

   function drawParticles() {
      for (let index = particles.length - 1; index >= 0; index -= 1) {
         const item = particles[index];
         rect(item.x, item.y, 4, 4, item.color);
         item.x += item.vx;
         item.y += item.vy;
         item.vy += 0.025;
         item.life -= 1;
         if (item.life <= 0) particles.splice(index, 1);
      }

      const heart = ["01100110", "11111111", "11111111", "01111110", "00111100", "00011000"];
      for (let index = sparkles.length - 1; index >= 0; index -= 1) {
         const item = sparkles[index];
         for (let y = 0; y < heart.length; y += 1) {
            for (let x = 0; x < heart[y].length; x += 1) {
               if (heart[y][x] === "1") {
                  rect(item.x + x * 2, item.y + y * 2, 2, 2, "#ff8eac");
               }
            }
         }
         item.y -= 0.45;
         item.life -= 1;
         if (item.life <= 0) sparkles.splice(index, 1);
      }
   }

   function updateHUD() {
      hudHearts.textContent = `♡ ${hearts}`;
      hudBananas.textContent = `🍌 ${bananas}`;
      hudWater.textContent = `💧 ${water}`;
   }

   function interact() {
      if (bubu.actionTimer > 0) return;

      bubu.moving = false;
      bubu.restTimer = 0;
      bubu.happy = 100;

      if (tool === "pet") {
         bubu.action = "pet";
         bubu.actionTimer = 55;
         hearts += 1;
         particle(bubu.x + 15, bubu.y, "#ff9eb9", 12);
         hudTip.textContent = "Bubu loves being petted! ♡";
      } else if (tool === "banana") {
         bubu.action = "banana";
         bubu.actionTimer = 90;
         bananas += 1;
         hearts += 1;
         particle(bubu.x + 18, bubu.y, "#ffe36b", 14);
         hudTip.textContent = "Yummy! Bubu loves bananas! 🍌";
      } else if (tool === "water") {
         bubu.action = "drink";
         bubu.actionTimer = 90;
         water += 1;
         hearts += 1;
         particle(bubu.x + 18, bubu.y, "#72d8e8", 14);
         hudTip.textContent = "Bubu feels refreshed! 💧";
      }

      updateHUD();
   }

   function selectTool(nextTool, button) {
      tool = nextTool;
      buttons.forEach((item) => item.classList.toggle("is-active", item === button));
      const tips = {
         pet: "Click on Bubu to pet him ♡",
         banana: "Give Bubu a delicious banana 🍌",
         water: "Give Bubu some fresh water 💧",
      };
      hudTip.textContent = tips[tool];
   }

   buttons.forEach((button) => {
      button.addEventListener("click", () => selectTool(button.dataset.tool, button));
   });

   canvas.addEventListener("click", (event) => {
      const bounds = canvas.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width * width;
      const y = (event.clientY - bounds.top) / bounds.height * height;

      if (
         x >= bubu.x - 8 &&
         x <= bubu.x + 42 &&
         y >= bubu.y - 18 &&
         y <= bubu.y + 45
      ) {
         interact();
      }
   });

   function drawScene() {
      if (stopped) return;
      ctx.clearRect(0, 0, width, height);
      drawBackground();
      updateRabbits();
      rabbits.forEach(drawRabbit);
      updateBubu();
      drawBubu();
      drawParticles();
      tick += 1;
      animationFrameId = window.requestAnimationFrame(drawScene);
   }

   function stopGarden() {
      stopped = true;
      window.cancelAnimationFrame(animationFrameId);
   }

   window.addEventListener("naile:pagehide", stopGarden, { once: true });
   window.addEventListener("pagehide", stopGarden, { once: true });

   updateHUD();
   drawScene();
})();
