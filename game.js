// ============ BIRD ============
class Bird {
  constructor(canvasHeight) {
    this.x = 150;                 // horizontal position never changes — bird stays fixed, pipes move instead
    this.y = canvasHeight / 2;    // start vertically centered
    this.radius = 16;
    this.velocity = 0;            // current vertical speed (+ = falling, - = rising)
    this.gravity = 0.5;           // how much velocity increases each frame (constant downward pull)
    this.flapStrength = -8;       // negative = upward burst when flapping
    this.rotation = 0;            // visual tilt angle, purely cosmetic
  }

  flap() {
    // instantly SET velocity (not add to it) — this is what makes flaps feel snappy/responsive
    // instead of gravity fighting a gradual push
    this.velocity = this.flapStrength;
  }

  update() {
    this.velocity += this.gravity; // gravity keeps pulling bird down every frame
    this.y += this.velocity;       // apply that velocity to actual position

    // NEW: Math.max/Math.min together = "clamping" a value between two limits.
    // Here we clamp rotation between -0.5 (tilted up) and 0.9 (tilted down),
    // scaled from velocity, so the bird tilts more the faster it's falling/rising,
    // but never rotates past those limits.
    this.rotation = Math.max(-0.5, Math.min(0.9, this.velocity * 0.08));
  }

  draw(ctx) {
    // NEW: ctx.save() / ctx.restore() — think of this as "bookmark the current
    // drawing settings, do some temporary transforms, then snap back."
    // Without save/restore, the translate+rotate below would permanently
    // affect everything drawn AFTER the bird too.
    ctx.save();

    ctx.translate(this.x, this.y); // move the "origin" (0,0) to the bird's position
    ctx.rotate(this.rotation);     // rotate around that new origin — this is why rotation looks natural (pivots on the bird's center, not the canvas corner)

    ctx.fillStyle = '#ff00cc';
    ctx.shadowColor = '#ff00cc';
    ctx.shadowBlur = 15;           // glow effect
    ctx.beginPath();
    ctx.arc(0, 0, this.radius, 0, Math.PI * 2); // drawn at (0,0) because we already translated there
    ctx.fill();
    ctx.shadowBlur = 0;            // turn glow off so it doesn't leak onto the eye/pipes

    // little eye for character — drawn slightly offset so it still rotates with the bird
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(6, -4, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore(); // undo the translate+rotate, back to normal canvas coordinates
  }

  hitsBounds(canvas) {
    // true if bird's edge goes above the top or below the bottom of the canvas
    return this.y - this.radius < 0 || this.y + this.radius > canvas.height;
  }
}

// ============ PIPE ============
class Pipe {
  constructor(canvasWidth, canvasHeight, gapSize, speed) {
    this.x = canvasWidth;   // spawn just off the right edge of the screen
    this.width = 70;
    this.gapSize = gapSize; // vertical size of the opening the bird flies through
    this.speed = speed;

    // NEW: this picks a random Y position for the TOP of the gap.
    // "- gapSize - 160" and "+ 80" just keep the gap from spawning too close
    // to the very top or very bottom of the canvas, so there's always
    // pipe visible above and below it.
    this.gapY = Math.random() * (canvasHeight - gapSize - 160) + 80;

    this.scored = false; // tracks whether this pipe has already given the player a point
  }

  update() {
    this.x -= this.speed; // pipe scrolls left every frame — this is what creates the "flying forward" illusion
  }

  draw(ctx, canvasHeight) {
    ctx.fillStyle = '#00ffff';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 10;

    // top pipe: a rectangle from the ceiling (y=0) down to where the gap starts
    ctx.fillRect(this.x, 0, this.width, this.gapY);

    // bottom pipe: a rectangle from where the gap ends down to the floor
    ctx.fillRect(this.x, this.gapY + this.gapSize, this.width, canvasHeight - (this.gapY + this.gapSize));

    ctx.shadowBlur = 0;
  }

  isOffScreen() {
    // true once the pipe has fully scrolled past the left edge — used to delete it later
    return this.x + this.width < 0;
  }

  checkCollision(bird) {
    // first: is the bird even horizontally overlapping this pipe right now?
    const withinX = bird.x + bird.radius > this.x && bird.x - bird.radius < this.x + this.width;
    if (!withinX) return false; // no horizontal overlap = can't be colliding, skip the rest

    // if horizontally overlapping, check if bird is above the gap (hits top pipe)
    // or below the gap (hits bottom pipe)
    const hitsTop = bird.y - bird.radius < this.gapY;
    const hitsBottom = bird.y + bird.radius > this.gapY + this.gapSize;
    return hitsTop || hitsBottom;
  }

  checkScored(bird) {
    // award a point the first time this pipe's right edge passes the bird's x position
    // (i.e. the bird has fully cleared it) — "!this.scored" makes sure it only counts ONCE
    if (!this.scored && this.x + this.width < bird.x) {
      this.scored = true;
      return true;
    }
    return false;
  }
}

// ============ GAME ============
class Game {
  constructor(canvas, ctx) {
    this.canvas = canvas;
    this.ctx = ctx;

    this.bird = new Bird(canvas.height);
    this.pipes = []; // will hold multiple Pipe objects at once

    this.gapSize = 170;
    this.pipeSpeed = 3;
    this.spawnInterval = 90; // spawn a new pipe every 90 frames (~1.5 sec at 60fps)
    this.frameCount = 0;      // counts up every frame, used to time pipe spawns

    this.score = 0;
    this.best = 0;
    this.state = 'playing'; // 'playing' | 'gameover'

    this.setupInput();
  }

  setupInput() {
    // NEW: this is a named function stored in a variable (arrow function),
    // so we can reuse the SAME logic for both keyboard and mouse input
    // instead of writing the flap/restart logic twice.
    const flapAction = () => {
      if (this.state === 'playing') {
        this.bird.flap();
      } else if (this.state === 'gameover') {
        this.restart();
      }
    };

    document.addEventListener('keydown', (e) => {
      if (e.key === ' ') flapAction(); // spacebar
    });

    // NEW: listening on the canvas specifically (not document) for mouse clicks —
    // means clicking elsewhere on the page won't trigger a flap
    this.canvas.addEventListener('mousedown', flapAction);
  }

  restart() {
    // simplest way to "reset" — just replace the bird and pipes with fresh ones
    this.bird = new Bird(this.canvas.height);
    this.pipes = [];
    this.frameCount = 0;
    this.score = 0;
    this.state = 'playing';
  }

  spawnPipe() {
    this.pipes.push(new Pipe(this.canvas.width, this.canvas.height, this.gapSize, this.pipeSpeed));
  }

  update() {
    if (this.state !== 'playing') return; // freeze everything once game is over

    this.bird.update();

    this.frameCount++;
    // NEW: "%" is the modulo operator — it gives the remainder of division.
    // frameCount % 90 === 0 is true every 90 frames (90, 180, 270...),
    // which is a common trick for "do this every N frames" without a separate timer.
    if (this.frameCount % this.spawnInterval === 0) {
      this.spawnPipe();
    }

    this.pipes.forEach(pipe => {
      pipe.update();
      if (pipe.checkCollision(this.bird)) {
        this.state = 'gameover';
      }
      if (pipe.checkScored(this.bird)) {
        this.score++;
      }
    });

    // NEW: .filter() creates a NEW array containing only the items where the
    // condition is true. Here: keep every pipe that is NOT off-screen —
    // this is how old pipes get "deleted" (they're just left out of the new array).
    this.pipes = this.pipes.filter(pipe => !pipe.isOffScreen());

    if (this.bird.hitsBounds(this.canvas)) {
      this.state = 'gameover';
    }

    if (this.score > this.best) this.best = this.score;
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.pipes.forEach(pipe => pipe.draw(ctx, this.canvas.height));
    this.bird.draw(ctx);

    ctx.fillStyle = '#ffffff';
    ctx.font = '28px Courier New';
    ctx.textAlign = 'center'; // NEW: changes how fillText positions text relative to the x you give it — 'center' means x is the midpoint of the text, not the left edge
    ctx.fillText(`${this.score}`, this.canvas.width / 2, 50);
    ctx.textAlign = 'left'; // reset back to default so it doesn't mess up other text later

    if (this.state === 'gameover') {
      ctx.fillStyle = '#ff0033';
      ctx.font = '48px Courier New';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#ff0033';
      ctx.shadowBlur = 20;
      ctx.fillText('GAME OVER', this.canvas.width / 2, this.canvas.height / 2);
      ctx.shadowBlur = 0;
      ctx.font = '18px Courier New';
      ctx.fillText(`Score: ${this.score}  Best: ${this.best}`, this.canvas.width / 2, this.canvas.height / 2 + 35);
      ctx.fillText(`Click or press SPACE to retry`, this.canvas.width / 2, this.canvas.height / 2 + 65);
      ctx.textAlign = 'left';
    }
  }

  loop() {
    this.update();
    this.draw();
    requestAnimationFrame(() => this.loop());
  }
}

// ============ START ============
const canvas = document.getElementById('gameCanvas'); // get the htmpl element
const ctx = canvas.getContext('2d'); // create a 2d sheet to draw the game on
const game = new Game(canvas, ctx);
game.loop();