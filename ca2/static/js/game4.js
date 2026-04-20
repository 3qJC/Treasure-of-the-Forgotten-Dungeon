const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

let SCALE = 3.5;
let TILE_SIZE = 16 * SCALE;

let cheatMode = false;
let originalScale = 3.5;


const camera = {
  x: 0, y: 0,
  width: canvas.width,
  height: canvas.height,
  toScreenX(worldX) { return worldX - this.x; },
  toScreenY(worldY) { return worldY - this.y; },
  follow(targetX, targetY, mapWidthPx, mapHeightPx) {
    let targetCamX = targetX - this.width / 2;
    let targetCamY = targetY - this.height / 2;
    targetCamX = Math.max(0, Math.min(targetCamX, mapWidthPx - this.width));
    targetCamY = Math.max(0, Math.min(targetCamY, mapHeightPx - this.height));
    this.x = targetCamX;
    this.y = targetCamY;
  }
};

let bgmAudio = null;
let audioUnlocked = false;

// ------------------------------------------------------audio---------------
function initAudio() {
  bgmAudio = new Audio("static/audio/bgm.mp3");
  bgmAudio.loop = true;
  bgmAudio.volume = 0.5; 
  bgmAudio.load();
}

function unlockAudio() {
  if (bgmAudio && bgmAudio.paused) {
    bgmAudio.play();
  }
}

function playEffect(src) {
  const sound = new Audio(src);
  sound.volume = 0.3;
  sound.play();
}




const tilesets = {
  dungeon: new Image(),
  props: new Image(),
  furniture: new Image()
};
tilesets.dungeon.src = "static/assets/Dungeon_Tiles.png";
tilesets.props.src = "static/assets/Dungeon_Props.png";
tilesets.furniture.src = "static/assets/Furniture.png";


const playerSprites = {
  down: new Image(),
  up: new Image(),
  side: new Image(),
  attackDown: new Image(),
  attackUp: new Image(),
  attackSide: new Image(),
  collectDown: new Image(),
  collectUp: new Image(),
  collectSide: new Image()
};
playerSprites.down.src = "static/assets/player_down.png";
playerSprites.up.src = "static/assets/player_up.png";
playerSprites.side.src = "static/assets/player_side.png";

playerSprites.attackDown.src = "static/assets/player1_attack_down.png";
playerSprites.attackUp.src = "static/assets/player1_attack_up.png";
playerSprites.attackSide.src = "static/assets/player1_attack_side.png";

playerSprites.collectDown.src = "static/assets/collect_down.png";
playerSprites.collectUp.src = "static/assets/collect_up.png";
playerSprites.collectSide.src = "static/assets/collect_side.png";


let layers = [];
let mapWidth = 0;
let mapHeight = 0;
let currentMapName = "map4";

const TILESET_CONFIG = [
  { firstGid: 1, name: "dungeon", offset: 0 },
  { firstGid: 626, name: "props", offset: 625 },
  { firstGid: 1251, name: "furniture", offset: 1250 }
];

const SPRITE_CONFIG = {
  frameWidth: 64,
  frameHeight: 64,
  totalFrames: 6,
  frameSpeed: 6,
};
const ATTACK_CONFIG = {
  frameWidth: 64,
  frameHeight: 64,
  totalFrames: 8,
  frameSpeed: 2.5,
  duration: 20,
};
const COLLECT_CONFIG = {
  frameWidth: 64,
  frameHeight: 64,
  totalFrames: 8,
  frameSpeed: 3,
  duration: 24,
};

const player = {
  x : 6 * TILE_SIZE,
  y : 6 * TILE_SIZE,
  width: 32 * SCALE,
  height: 32 * SCALE,
  hitboxWidth: 15 * SCALE,
  hitboxHeight: 15 * SCALE,
  speed: 1.2 * SCALE,
  currentFrame: 0,
  frameCounter: 0,
  moving: false,
  facingLeft: false,
  direction: "right",
  isAttacking: false,
  attackFrame: 0,
  attackHitDone: false,
  attackDamage: 20,
  attackRange: 20 * SCALE,
  health: 200,
  maxHealth: 200,
  invincibleFrames: 0,
  invincibleDuration: 30,
  isDead: false,
  deathAnimationDone: false,
  deathFrame: 0,
  deathFrameCounter: 0,
  isCollecting: false,
  collectFrame: 0,
  collectDirection: "down"
};

let keys = {};
document.addEventListener("keyup", e => keys[e.key] = false);

document.addEventListener("keydown", e => { 
  const controlKeys = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Space", "w", "s", "a", "d", "f", "F", "e", "E", "Enter","r","R"];
  if (controlKeys.includes(e.key) || e.key === " " || e.key === "Space") {
    e.preventDefault();
  }

  unlockAudio();

  keys[e.key] = true; 
  
  if ((e.key === " " || e.key === "Space") && !player.isAttacking && !player.isDead && !player.isCollecting) startAttack();
  if ((e.key === "f" || e.key === "F") && !player.isAttacking && !player.isDead && !player.isCollecting && currentMapName === "map5") {
    tryCollectChest();
  }
  if ((e.key === "r" || e.key === "R") && (gameOver || gameComplete)) {
    resetGame();
  }
});

let gameOver = false;
let stageClear = false;        
let pendingNextMap = false;

let chests = [];               
let chestsCollected = 0;
let totalChests = 3;
let gameComplete = false;     
let missionText = "";
let missionProgress = "";



const chestPositions = [
  { tileX: 2, tileY: 3 },
  { tileX: 3, tileY: 18 },
  { tileX: 22, tileY: 18 },
  
];

// -----------------------------------------walkable------------------------------------------------
const WALKABLE_TILES = new Set([
  5,6,7,30,31,32,34,35,51,52,53,56,57,58,59,60,
  206,207,255,258,259,283,284,285,286,
  309,310,333,334,335,326, 327, 328, 329, 330,
  476,477,478,
  501,502,503,526,527,528,
  66, 40, 41, 42, 43, 44, 121, 122, 1847, 1848  
]);

// ------------------------------------------------------------------door------------------
const doors = [
  { id: 0, x: 8, y: 10, w: 3, h: 6, opened: false },
  { id: 1, x: 8, y: 21, w: 3, h: 6, opened: false },
  { id: 2, x: 28, y: 10, w: 3, h: 6, opened: false },
  { id: 3, x: 28, y: 21, w: 3, h: 6, opened: false }
];


function tileToWorld(tileX, tileY, widthInTiles = 1, heightInTiles = 1) {
  return {
    x: tileX * TILE_SIZE,
    y: tileY * TILE_SIZE,
    w: widthInTiles * TILE_SIZE,
    h: heightInTiles * TILE_SIZE
  };
}


function isTileWalkable(row, col) {
  if (row < 0 || row >= mapHeight || col < 0 || col >= mapWidth) return false;
  for (let layer of layers) {
    if (!layer.visible) continue;
    const tile = layer.data[row][col];
    if (tile !== 0 && !WALKABLE_TILES.has(tile)) {
      return false;
    }
  }
  return true;
}

function canMoveTo(newX, newY, width, height) {
  const left = newX;
  const right = newX + width;
  const top = newY;
  const bottom = newY + height;
  const startCol = Math.floor(left / TILE_SIZE);
  const endCol = Math.floor((right - 1) / TILE_SIZE);
  const startRow = Math.floor(top / TILE_SIZE);
  const endRow = Math.floor((bottom - 1) / TILE_SIZE);
  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      if (!isTileWalkable(row, col)) return false;
    }
  }
  return true;
}
function canPlayerMoveTo(newX, newY) { return canMoveTo(newX, newY, player.hitboxWidth, player.hitboxHeight); }
function canEnemyMoveTo(enemy, newX, newY) { return canMoveTo(newX, newY, enemy.hitboxWidth, enemy.hitboxHeight); }

// -------------------------------------------------open door(map4)
function openDoor(door) {
  if (door.opened) return;
  const doorLayer = layers.find(layer => layer.name === "Tile Layer 3");
  if (!doorLayer) return;
  for (let row = door.y; row < door.y + door.h; row++) {
    for (let col = door.x; col < door.x + door.w; col++) {
      if (row >= 0 && row < mapHeight && col >= 0 && col < mapWidth) {
        doorLayer.data[row][col] = 0;
      }
    }
  }
  door.opened = true;
  playEffect("static/audio/door_open.wav");
}

function checkDoorInteraction() {
  if (currentMapName !== "map4") return;
  if (keys["e"] || keys["E"]) {
    for (let door of doors) {
      if (door.opened) continue;
      const doorWorld = tileToWorld(door.x, door.y, door.w, door.h);
      const playerRect = {
        x: player.x,
        y: player.y,
        w: player.hitboxWidth,
        h: player.hitboxHeight
      };
      if (playerRect.x < doorWorld.x + doorWorld.w && playerRect.x + playerRect.w > doorWorld.x &&
          playerRect.y < doorWorld.y + doorWorld.h && playerRect.y + playerRect.h > doorWorld.y) {
        openDoor(door);
        break;
      }
    }
  }
}

// -----------------------------------------open box(map5)-----------------------
function initChests() {
  chests = [];
  for (let pos of chestPositions) {
    chests.push({
      tileX: pos.tileX,
      tileY: pos.tileY,
      collected: false
    });
  }
  chestsCollected = 0;
}


function setChestTile(chest, collected) {
  const chestLayer = layers[1];  
  if (!chestLayer) return;
  const newTileId = collected ? 1847 : 1848;
  chestLayer.data[chest.tileY][chest.tileX] = newTileId;
}

function tryCollectChest() {
  if (gameComplete) return;
  const playerCenterX = player.x + player.hitboxWidth/2;
  const playerCenterY = player.y + player.hitboxHeight/2;
  let nearestChest = null;
  for (let chest of chests) {
    if (chest.collected) continue;
    const chestCenterX = (chest.tileX + 0.5) * TILE_SIZE;
    const chestCenterY = (chest.tileY + 0.5) * TILE_SIZE;
    const dx = playerCenterX - chestCenterX;
    const dy = playerCenterY - chestCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist < 3 * TILE_SIZE) {  //-------------------------the range-------
      nearestChest = chest;
      break;
    }
  }
  if (nearestChest) {
    player.isCollecting = true;
    player.collectFrame = 0;
    player.collectDirection = player.direction;
    player.pendingChest = nearestChest;
  }
}

function finishCollectChest(chest) {
  if (chest.collected) return;
  chest.collected = true;
  chestsCollected++;
  
  setChestTile(chest, true);
  if (chestsCollected >= totalChests && !gameComplete) {
    gameComplete = true;
  }
}


function updateCollectAnimation() {
  if (!player.isCollecting) return;
  player.collectFrame++;
  if (player.collectFrame >= COLLECT_CONFIG.duration) {
    if (player.pendingChest) {
      finishCollectChest(player.pendingChest);
      player.pendingChest = null;
    }
    player.isCollecting = false;
    player.collectFrame = 0;
  }
}

// --------------------------------------------------load map-----------------------------
function loadMap(mapName, resetState = true) {
  fetch(`static/assets/${mapName}.json`)
    .then(res => res.json())
    .then(data => {
      mapWidth = data.width;
      mapHeight = data.height;
      layers = [];
      for (let layer of data.layers) {
        if (layer.type === "tilelayer") {
          let flat = layer.data;
          let layerData = [];
          for (let i = 0; i < mapHeight; i++) {
            let row = flat.slice(i * mapWidth, (i + 1) * mapWidth).map(tile => tile & 0x1FFFFFFF);
            layerData.push(row);
          }
          layers.push({ name: layer.name, data: layerData, opacity: layer.opacity, visible: layer.visible });
        }
      }
      currentMapName = mapName;
      stageClear = false;
      pendingNextMap = false;
      gameComplete = false;
      chestsCollected = 0;
      gameOver = false;
      player.isDead = false;
      player.invincibleFrames = 0;
      player.isAttacking = false;
      player.isCollecting = false;
      player.moving = false;
      player.currentFrame = 0;

      if (mapName === "map4") {
        player.x = 6 * TILE_SIZE;
        player.y = 6 * TILE_SIZE;
        initEnemiesForMap("map4");
        doors.forEach(door => door.opened = false);
      } else if (mapName === "map5") {
        player.x = 35 * TILE_SIZE;
        player.y = 36 * TILE_SIZE;
        player.health = player.health; 
        initChests();
        for (let chest of chests) setChestTile(chest, false);
        enemies = [];
        enemies.push(new Enemy(300 * SCALE, 150 * SCALE));
        enemies.push(new Enemy(500 * SCALE, 400 * SCALE));
        enemies.push(new Enemy(450 * SCALE, 400 * SCALE));
        enemies.push(new Enemy(200 * SCALE, 600 * SCALE));
        enemies.push(new Enemy(150 * SCALE, 300 * SCALE));
      }


      if (cheatMode) {
        applyCheatModeAttributes();
      } else {
        applyNormalModeAttributes();
      }

      updateMissionDisplay();
      const mapWidthPx = mapWidth * TILE_SIZE;
      const mapHeightPx = mapHeight * TILE_SIZE;
      camera.follow(player.x + player.hitboxWidth/2, player.y + player.hitboxHeight/2, mapWidthPx, mapHeightPx);
    });
}


// -------------------------------------------------location of enemy-----------
function initEnemiesForMap(mapName) {
  enemies = [];
  if (mapName === "map4") {
    enemies.push(new Enemy(350 * SCALE, 300 * SCALE));
    enemies.push(new Enemy(400 * SCALE, 300 * SCALE));
    enemies.push(new Enemy(150 * SCALE, 400 * SCALE));
    enemies.push(new Enemy(500 * SCALE, 90 * SCALE));
    enemies.push(new Enemy(500 * SCALE, 450 * SCALE));
  } else if (mapName === "map5") {
    enemies.push(new Enemy(300 * SCALE, 150 * SCALE));
    enemies.push(new Enemy(500 * SCALE, 400 * SCALE));
    enemies.push(new Enemy(450 * SCALE, 400 * SCALE));
    enemies.push(new Enemy(200 * SCALE, 600 * SCALE));
    enemies.push(new Enemy(150 * SCALE, 300 * SCALE));
  }
  
}

// --------------------------------------------------draw tile/map------------------------
function getTileSource(tileId) {
  if (tileId === 0) return null;
  let config = null;
  for (let i = TILESET_CONFIG.length - 1; i >= 0; i--) {
    if (tileId >= TILESET_CONFIG[i].firstGid) {
      config = TILESET_CONFIG[i];
      break;
    }
  }
  if (!config) return null;
  const localId = tileId - config.firstGid;
  const tilesetImage = tilesets[config.name];
  if (!tilesetImage.complete || tilesetImage.width === 0) return null;
  const tilesPerRow = tilesetImage.width / 16;
  const sx = (localId % tilesPerRow) * 16;
  const sy = Math.floor(localId / tilesPerRow) * 16;
  return { image: tilesetImage, sx: sx, sy: sy };
}

function drawTile(tileId, screenX, screenY, opacity = 1) {
  if (tileId === 0) return;
  const source = getTileSource(tileId);
  if (!source) return;
  if (opacity < 1) ctx.save(), ctx.globalAlpha = opacity;
  ctx.drawImage(source.image, source.sx, source.sy, 16, 16, screenX, screenY, TILE_SIZE, TILE_SIZE);
  if (opacity < 1) ctx.restore();
}

function drawMap() {
  const startCol = Math.max(0, Math.floor(camera.x / TILE_SIZE));
  const endCol = Math.min(mapWidth, Math.ceil((camera.x + canvas.width) / TILE_SIZE));
  const startRow = Math.max(0, Math.floor(camera.y / TILE_SIZE));
  const endRow = Math.min(mapHeight, Math.ceil((camera.y + canvas.height) / TILE_SIZE));
  for (let layer of layers) {
    if (!layer.visible) continue;
    for (let row = startRow; row < endRow; row++) {
      for (let col = startCol; col < endCol; col++) {
        const tileId = layer.data[row][col];
        if (tileId === 0) continue;
        const worldX = col * TILE_SIZE;
        const worldY = row * TILE_SIZE;
        const screenX = camera.toScreenX(worldX);
        const screenY = camera.toScreenY(worldY);
        drawTile(tileId, screenX, screenY, layer.opacity);
      }
    }
  }
}


function updateDirectionAndAnimation() {
  if (player.isCollecting) return; 
  let isMoving = false;
  let newDirection = player.direction;
  if (keys["ArrowUp"] || keys["w"]) { isMoving = true; newDirection = "up"; }
  if (keys["ArrowDown"] || keys["s"]) { isMoving = true; newDirection = "down"; }
  if (keys["ArrowLeft"] || keys["a"]) { isMoving = true; newDirection = "left"; }
  if (keys["ArrowRight"] || keys["d"]) { isMoving = true; newDirection = "right"; }
  player.direction = newDirection;
  player.moving = isMoving;
  if (player.moving && !player.isAttacking && !player.isCollecting) {
    player.frameCounter++;
    if (player.frameCounter >= SPRITE_CONFIG.frameSpeed) {
      player.frameCounter = 0;
      player.currentFrame = (player.currentFrame + 1) % SPRITE_CONFIG.totalFrames;
    }
  } else if (!player.isAttacking && !player.isCollecting) {
    player.currentFrame = 0;
    player.frameCounter = 0;
  }
}

function movePlayer() {
  if (player.isAttacking || player.isDead || player.isCollecting) return;
  let newX = player.x, newY = player.y;
  if (keys["ArrowUp"] || keys["w"]) newY -= player.speed;
  if (keys["ArrowDown"] || keys["s"]) newY += player.speed;
  if (keys["ArrowLeft"] || keys["a"]) newX -= player.speed;
  if (keys["ArrowRight"] || keys["d"]) newX += player.speed;
  if (newX !== player.x && canPlayerMoveTo(newX, player.y)) player.x = newX;
  if (newY !== player.y && canPlayerMoveTo(player.x, newY)) player.y = newY;
  updateDirectionAndAnimation();
}

//----------------------------------------------attack/damage-----------------------
function startAttack() {
  if (player.isAttacking || player.isDead || player.isCollecting) return;
  player.isAttacking = true;
  player.attackFrame = 0;
  player.attackHitDone = false;
  player.currentFrame = 0;
  player.frameCounter = 0;
  playEffect("static/audio/attack.wav");
}

function updateAttackAnimation() {
  if (!player.isAttacking) return;
  player.attackFrame++;
  if (!player.attackHitDone && player.attackFrame >= 3) {
    dealAttackDamage();
    player.attackHitDone = true;
  }
  if (player.attackFrame >= ATTACK_CONFIG.duration) {
    player.isAttacking = false;
    player.attackFrame = 0;
    player.attackHitDone = false;
    player.currentFrame = 0;
    player.frameCounter = 0;
  }
}

function dealAttackDamage() {
  let attackRect = { x: player.x, y: player.y, w: player.hitboxWidth, h: player.hitboxHeight };
  
  switch (player.direction) {
    case "right":
      attackRect.x = player.x;
      attackRect.w = player.hitboxWidth + player.attackRange;
      break;
    case "left":
      attackRect.x = player.x - player.attackRange;
      attackRect.w = player.hitboxWidth + player.attackRange;
      break;
    case "down":
      attackRect.x = player.x;
      attackRect.w = player.hitboxWidth;
      attackRect.y = player.y;
      attackRect.h = player.hitboxHeight + player.attackRange;
      break;
    case "up":
      attackRect.x = player.x;
      attackRect.w = player.hitboxWidth;
      attackRect.y = player.y - player.attackRange;
      attackRect.h = player.hitboxHeight + player.attackRange;
      break;
  }
  
  for (let i = 0; i < enemies.length; i++) {
    const enemy = enemies[i];
    if (enemy.state === ENEMY_STATE.DEATH) continue;
    if (attackRect.x < enemy.x + enemy.hitboxWidth && attackRect.x + attackRect.w > enemy.x &&
        attackRect.y < enemy.y + enemy.hitboxHeight && attackRect.y + attackRect.h > enemy.y) {
      enemy.takeDamage(player.attackDamage);
    }
  }
}

function playerTakeDamage(amount) {
  if (player.invincibleFrames > 0 || player.isDead) return;
  player.health -= amount;
  player.invincibleFrames = player.invincibleDuration;
  playEffect("static/audio/hurt.wav");
  if (player.health <= 0) { player.health = 0; player.isDead = true; gameOver = true; }
}


//----------------------------------------------player---------------------------------
function drawPlayer() {
  if (player.isDead) {
    ctx.fillStyle = "rgba(100,100,100,0.5)";
    ctx.fillRect(camera.toScreenX(player.x), camera.toScreenY(player.y), player.width, player.height);
    ctx.fillStyle = "red";
    ctx.font = "bold 16px Arial";
    ctx.fillText("GAME OVER", canvas.width/2 - 50, canvas.height/2);
    return;
  }
  const screenX = camera.toScreenX(player.x);
  const screenY = camera.toScreenY(player.y);
  const drawX = screenX - (player.width - player.hitboxWidth) / 2;
  const drawY = screenY - (player.height - player.hitboxHeight) / 2;
  
  
  if (player.isCollecting) {
    let spriteImage = null, shouldFlip = false;
    const dir = player.collectDirection;
    switch (dir) {
      case "down": spriteImage = playerSprites.collectDown; break;
      case "up": spriteImage = playerSprites.collectUp; break;
      case "left": spriteImage = playerSprites.collectSide; shouldFlip = true; break;
      case "right": spriteImage = playerSprites.collectSide; break;
    }
    if (spriteImage && spriteImage.complete) {
      const collectFrameIndex = Math.floor(player.collectFrame / COLLECT_CONFIG.frameSpeed);
      const sx = collectFrameIndex * COLLECT_CONFIG.frameWidth;
      if (shouldFlip) {
        ctx.save();
        ctx.translate(drawX + player.width/2, drawY + player.height/2);
        ctx.scale(-1,1);
        ctx.drawImage(spriteImage, sx,0, COLLECT_CONFIG.frameWidth, COLLECT_CONFIG.frameHeight, -player.width/2, -player.height/2, player.width, player.height);
        ctx.restore();
      } else {
        ctx.drawImage(spriteImage, sx,0, COLLECT_CONFIG.frameWidth, COLLECT_CONFIG.frameHeight, drawX, drawY, player.width, player.height);
      }
      return;
    }
  }
  
  
  if (player.isAttacking) {
    let spriteImage = null, shouldFlip = false;
    switch (player.direction) {
      case "down": spriteImage = playerSprites.attackDown; break;
      case "up": spriteImage = playerSprites.attackUp; break;
      case "left": spriteImage = playerSprites.attackSide; shouldFlip = true; break;
      case "right": spriteImage = playerSprites.attackSide; break;
    }
    if (spriteImage && spriteImage.complete) {
      const attackFrameIndex = Math.floor(player.attackFrame / ATTACK_CONFIG.frameSpeed);
      const sx = attackFrameIndex * ATTACK_CONFIG.frameWidth;
      if (shouldFlip) {
        ctx.save();
        ctx.translate(drawX + player.width/2, drawY + player.height/2);
        ctx.scale(-1,1);
        ctx.drawImage(spriteImage, sx,0, ATTACK_CONFIG.frameWidth, ATTACK_CONFIG.frameHeight, -player.width/2, -player.height/2, player.width, player.height);
        ctx.restore();
      } else {
        ctx.drawImage(spriteImage, sx,0, ATTACK_CONFIG.frameWidth, ATTACK_CONFIG.frameHeight, drawX, drawY, player.width, player.height);
      }
      return;
    }
  }
  
  
  let spriteImage = null, shouldFlip = false;
  switch (player.direction) {
    case "down": spriteImage = playerSprites.down; break;
    case "up": spriteImage = playerSprites.up; break;
    case "left": spriteImage = playerSprites.side; shouldFlip = true; break;
    case "right": spriteImage = playerSprites.side; break;
  }
  //-------------------------------------------------------------------invincible frame----
  const sx = player.currentFrame * SPRITE_CONFIG.frameWidth;
  let alpha = 1;
  if (player.invincibleFrames > 0) alpha = Math.sin(Date.now() * 0.02) * 0.3 + 0.7;
  ctx.globalAlpha = alpha;
  if (shouldFlip) {
    ctx.save();
    ctx.translate(drawX + player.width/2, drawY + player.height/2);
    ctx.scale(-1,1);
    ctx.drawImage(spriteImage, sx,0, SPRITE_CONFIG.frameWidth, SPRITE_CONFIG.frameHeight, -player.width/2, -player.height/2, player.width, player.height);
    ctx.restore();
  } else {
    ctx.drawImage(spriteImage, sx,0, SPRITE_CONFIG.frameWidth, SPRITE_CONFIG.frameHeight, drawX, drawY, player.width, player.height);
  }
  ctx.globalAlpha = 1;
  drawPlayerHealthBar(screenX, screenY);
}

function drawPlayerHealthBar(screenX, screenY) {
  const barWidth = 40 * SCALE;
  const barHeight = 6 * SCALE;
  const barX = screenX + (player.hitboxWidth - barWidth) / 2;
  const barY = screenY - 10 * SCALE;
  const healthPercent = player.health / player.maxHealth;
  ctx.fillStyle = "rgba(0,0,0,0.6)";
  ctx.fillRect(barX-1, barY-1, barWidth+2, barHeight+2);
  ctx.fillStyle = "red";
  ctx.fillRect(barX, barY, barWidth, barHeight);
  ctx.fillStyle = "lime";
  ctx.fillRect(barX, barY, barWidth * healthPercent, barHeight);
}


const ENEMY_STATE = { WALK: "walk", DEATH: "death" };
const ENEMY_SPRITE_CONFIG = {
  walk: { frames:6, frameWidth:64, frameHeight:64, frameSpeed:6 },
  death: { frames:6, frameWidth:64, frameHeight:64, frameSpeed:5, oneShot:true }
};
const enemySprites = { walk: new Image(), death: new Image() };
enemySprites.walk.src = "static/assets/enemy_walk.png";
enemySprites.death.src = "static/assets/enemy_death.png";
let enemies = [];


//--------------------------------------Enemy------------------------------------------
class Enemy {
  constructor(x, y) {
    this.x = x; this.y = y;
    this.width = 32 * SCALE; this.height = 32 * SCALE;
    this.hitboxWidth = 15 * SCALE; this.hitboxHeight = 15 * SCALE;
    this.speed = 0.6 * SCALE;
    this.health = 40; this.maxHealth = 40;
    this.damage = 10;
    this.detectRange = 150 * SCALE;
    this.collisionDamageCooldown = 0;
    this.collisionCooldownMax = 30;
    this.state = ENEMY_STATE.WALK;
    this.currentFrame = 0;
    this.frameCounter = 0;
    this.facingLeft = false;
    this.deathAnimationDone = false;
  }
  update(playerX, playerY) {
    if (this.state === ENEMY_STATE.DEATH) { this.updateAnimation(); return; }
    const dx = playerX - this.x, dy = playerY - this.y;
    const distance = Math.hypot(dx, dy);
    if (distance < this.detectRange && distance > 5) {
      const moveX = (dx / distance) * this.speed;
      const moveY = (dy / distance) * this.speed;
      let newX = this.x + moveX, newY = this.y + moveY;
      if (canEnemyMoveTo(this, newX, this.y)) this.x = newX;
      if (canEnemyMoveTo(this, this.x, newY)) this.y = newY;
      if (dx < 0) this.facingLeft = true;
      else if (dx > 0) this.facingLeft = false;
    }
    if (this.collisionDamageCooldown > 0) this.collisionDamageCooldown--;
    this.updateAnimation();
  }
  checkCollisionWithPlayer(player) {
    if (this.state === ENEMY_STATE.DEATH) return false;
    if (player.invincibleFrames > 0 || player.isDead) return false;
    if (this.collisionDamageCooldown > 0) return false;
    if (this.x < player.x + player.hitboxWidth && this.x + this.hitboxWidth > player.x &&
        this.y < player.y + player.hitboxHeight && this.y + this.hitboxHeight > player.y) {
      this.collisionDamageCooldown = this.collisionCooldownMax;
      return true;
    }
    return false;
  }
  setState(newState) {
    if (this.state === newState) return;
    this.state = newState;
    this.currentFrame = 0;
    this.frameCounter = 0;
  }
  updateAnimation() {
    let config = (this.state === ENEMY_STATE.WALK) ? ENEMY_SPRITE_CONFIG.walk : ENEMY_SPRITE_CONFIG.death;
    this.frameCounter++;
    if (this.frameCounter >= config.frameSpeed) {
      this.frameCounter = 0;
      this.currentFrame++;
      if (this.currentFrame >= config.frames) {
        if (this.state === ENEMY_STATE.DEATH) { this.deathAnimationDone = true; this.currentFrame = config.frames - 1; }
        else this.currentFrame = 0;
      }
    }
  }
  takeDamage(amount) {
    if (this.state === ENEMY_STATE.DEATH) return;
    this.health -= amount;
    if (this.health <= 0) this.setState(ENEMY_STATE.DEATH);
  }
  draw(ctx) {
    let spriteImage = null, config = null;
    if (this.state === ENEMY_STATE.WALK) { spriteImage = enemySprites.walk; config = ENEMY_SPRITE_CONFIG.walk; }
    else { spriteImage = enemySprites.death; config = ENEMY_SPRITE_CONFIG.death; }
    const screenX = camera.toScreenX(this.x);
    const screenY = camera.toScreenY(this.y);
    const drawX = screenX - (this.width - this.hitboxWidth) / 2;
    const drawY = screenY - (this.height - this.hitboxHeight) / 2;
    const sx = this.currentFrame * config.frameWidth;
    if (this.facingLeft) {
      ctx.save();
      ctx.translate(drawX + this.width/2, drawY + this.height/2);
      ctx.scale(-1,1);
      ctx.drawImage(spriteImage, sx,0, config.frameWidth, config.frameHeight, -this.width/2, -this.height/2, this.width, this.height);
      ctx.restore();
    } else {
      ctx.drawImage(spriteImage, sx,0, config.frameWidth, config.frameHeight, drawX, drawY, this.width, this.height);
    }
    const barWidth = this.width;
    const barHeight = 4 * SCALE;
    const healthPercent = this.health / this.maxHealth;
    ctx.fillStyle = "red";
    ctx.fillRect(drawX, drawY - 8*SCALE, barWidth, barHeight);
    ctx.fillStyle = "lightblue";
    ctx.fillRect(drawX, drawY - 8*SCALE, barWidth * healthPercent, barHeight);

  }
}

//-------------------------------------------------------Quest text---------------------------------
function updateMissionDisplay() {
  if (currentMapName === "map4") {
    const remainingEnemies = enemies.filter(e => e.state !== ENEMY_STATE.DEATH).length;
    missionText = "Main Quest: Eliminate all enemies";
    missionProgress = `Enemies remaining: ${remainingEnemies}`;
  } else if (currentMapName === "map5") {
    missionText = "Main Quest: Collect ancient chests";
    missionProgress = `Chest progress: ${chestsCollected} / ${totalChests}`;
  } else {
    missionText = "";
    missionProgress = "";
  }
}

function drawMissionPanel() {
  if (gameOver || gameComplete) return;
  if (!missionText && !missionProgress) return;
  
  ctx.font = "bold 20px 'Courier New', monospace";
  ctx.shadowBlur = 0;
  const padding = 12;
  const boxWidth = 380;
  const boxX = 15;
  const boxY = 15;
  
  ctx.fillStyle = "rgba(0, 0, 0, 0.7)";
  ctx.fillRect(boxX, boxY, boxWidth, 70);
  ctx.strokeStyle = "rgba(219, 180, 92, 1)";
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxWidth, 70);
  
  ctx.fillStyle = "rgba(247, 217, 140, 1)";
  ctx.font = "bold 16px 'Courier New', monospace";
  ctx.fillText(missionText, boxX + padding, boxY + 25);
  
  ctx.fillStyle = "rgba(255, 205, 126, 1)";
  ctx.font = "14px 'Courier New', monospace";
  ctx.fillText(missionProgress, boxX + padding, boxY + 52);
  
}

function drawChestMarkers() {
  if (!cheatMode) return;
  if (currentMapName !== "map5") return;
  for (let chest of chests) {
    if (chest.collected) continue;
    const centerX = (chest.tileX + 0.5) * TILE_SIZE;
    const centerY = (chest.tileY + 0.5) * TILE_SIZE;
    const screenX = camera.toScreenX(centerX);
    const screenY = camera.toScreenY(centerY);
    ctx.beginPath();
    ctx.arc(screenX, screenY, 15 * SCALE, 0, Math.PI * 2);
    ctx.strokeStyle = "red";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(screenX, screenY, 15 * SCALE + 3, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,0,0,0.5)";
    ctx.stroke();
  }
}


function applyCheatModeAttributes() {
  player.speed = 3.6 * SCALE;     
  player.attackDamage = 100;
  player.maxHealth = 9999;
  player.attackRange = 40 * SCALE;
  player.health = player.maxHealth;
}

function applyNormalModeAttributes() {
  player.speed = 1.2 * SCALE;
  player.attackDamage = 20;
  player.maxHealth = 200;
  if (player.health > player.maxHealth) player.health = player.maxHealth;
}


function toggleCheatMode() {
  cheatMode = !cheatMode;
  if (cheatMode) {
    originalScale = SCALE;
    SCALE = 2; 
    player.width = 32 * SCALE;
    player.height = 32 * SCALE;  
  } else {
    SCALE = originalScale;
    player.width = 32 * SCALE;
    player.height = 32 * SCALE;
  }
  TILE_SIZE = 16 * SCALE;
  loadMap(currentMapName, true);
}


function resetGame() {
  gameOver = false;
  stageClear = false;
  pendingNextMap = false;
  gameComplete = false;
  chestsCollected = 0;
  enemies = [];
  currentMapName = "map4";
  player.health = player.maxHealth;
  player.isDead = false;
  player.invincibleFrames = 0;
  loadMap("map4", true);
}

function loadMap5() {
  loadMap("map5", true);
}

function startGame() {
  initAudio();
  loadMap("map4", true);
  gameLoop();
}

window.toggleCheatMode = toggleCheatMode;

//-------------------------------------------game loop---------------------------------
function gameLoop() {
  if (!gameOver && !gameComplete) {
    movePlayer();
    updateAttackAnimation();
    updateCollectAnimation();
    if (player.invincibleFrames > 0) player.invincibleFrames--;
    
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      enemy.update(player.x, player.y);
      if (enemy.checkCollisionWithPlayer(player)) playerTakeDamage(enemy.damage);
    }
    enemies = enemies.filter(e => !e.deathAnimationDone);
    
    
    if (currentMapName === "map4" && !stageClear && enemies.length === 0) {
      stageClear = true;
    }
    
    checkDoorInteraction();
    
    //-----------------------------update camera----------------------------------------
    const mapWidthPx = mapWidth * TILE_SIZE;
    const mapHeightPx = mapHeight * TILE_SIZE;
    const targetX = player.x + player.hitboxWidth/2;
    const targetY = player.y + player.hitboxHeight/2;
    camera.follow(targetX, targetY, mapWidthPx, mapHeightPx);
  }
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawMap();
  for (let enemy of enemies) enemy.draw(ctx);
  drawPlayer();
  drawChestMarkers();
  updateMissionDisplay();
  drawMissionPanel();

  //--------------------------------------------clear-----------------
  if (stageClear && !pendingNextMap) {
    ctx.font = "bold 24px Arial";
    ctx.fillStyle = "gold";
    ctx.shadowBlur = 0;
    ctx.fillText("CLEAR! Press ENTER to next stage", canvas.width/2 - 220, canvas.height/2);
      
    if (keys["Enter"]) {
        pendingNextMap = true;
        loadMap5();
    }
  }
  
  
  // -------------------------------victory---------------------
  if (gameComplete && currentMapName === "map5") {
    ctx.font = "bold 32px Arial";
    ctx.fillStyle = "gold";
    ctx.shadowBlur = 0;
    ctx.fillText("VICTORY! Game Complete", canvas.width/2 - 180, canvas.height/2);

    ctx.font = "18px Arial";
    ctx.fillStyle = "white";
    ctx.fillText("Press R to restart", canvas.width/2 - 80, canvas.height/2 + 50);
  }
  
  if (gameOver) {
    ctx.font = "24px Arial";
    ctx.fillStyle = "white";
    ctx.fillText("Press R to restart", canvas.width/2 - 100, canvas.height/2 + 80);
  }
  requestAnimationFrame(gameLoop);
}

startGame();

