const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const logDiv = document.getElementById('log');
let gameState = null;
let attacking = false;
let imagesLoaded = false;
const images = {};

// Загрузка изображений
function loadImages(callback) {
    const imageNames = ['orc', 'goblin', 'health_potion', 'key'];
    let loaded = 0;
    imageNames.forEach(name => {
        const img = new Image();
        img.onload = () => {
            loaded++;
            if (loaded === imageNames.length) {
                imagesLoaded = true;
                if (callback) callback();
            }
        };
        img.onerror = () => {
            console.warn(`Не удалось загрузить /static/images/${name}.png`);
            loaded++;
            if (loaded === imageNames.length) {
                imagesLoaded = true;
                if (callback) callback();
            }
        };
        img.src = `/static/images/${name}.png`;
        images[name] = img;
    });
}

function resizeCanvas() {
    canvas.width = window.innerWidth - 300;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

async function fetchState(url = '/init') {
    const resp = await fetch(url);
    gameState = await resp.json();
    if (!imagesLoaded) {
        loadImages(() => {
            draw();
            updateLog();
            updateInventory();
            updateHealth();
        });
    } else {
        draw();
        updateLog();
        updateInventory();
        updateHealth();
    }
}

async function action(cmd, param = null) {
    const body = { action: cmd };
    if (param) body.param = param;
    const resp = await fetch('/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    gameState = await resp.json();
    draw();
    updateLog();
    updateInventory();
    updateHealth();
    if (cmd === 'attack') {
        attacking = true;
        setTimeout(() => { attacking = false; draw(); }, 150);
    }
}

async function speak() {
    const text = document.getElementById('speech').value;
    if (!text) return;
    await action('speak', text);
    document.getElementById('speech').value = '';
}

function updateLog() {
    if (!gameState || !gameState.log) return;
    logDiv.innerHTML = gameState.log.map(msg => `<div>${escapeHtml(msg)}</div>`).join('');
    logDiv.scrollTop = logDiv.scrollHeight;
}

function updateInventory() {
    const list = document.getElementById('inv-list');
    if (!list) return;
    const inv = gameState.inventory || [];
    list.innerHTML = inv.map(item => `<li>${escapeHtml(item.name)}</li>`).join('');
}

function updateHealth() {
    let hpDiv = document.getElementById('hp-display');
    if (!hpDiv && document.getElementById('inventory-panel')) {
        document.getElementById('inventory-panel').insertAdjacentHTML('afterbegin', '<div id="hp-display"></div>');
        hpDiv = document.getElementById('hp-display');
    }
    if (hpDiv && gameState) {
        hpDiv.innerHTML = `❤️ Здоровье: ${gameState.player_hp}/${gameState.max_hp}`;
    }
}

function escapeHtml(str) {
    if (!str) return '';
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

function draw() {
    if (!gameState) return;
    const { x, y, dir, map, npcs, items, player_hp } = gameState;
    const screenWidth = canvas.width;
    const screenHeight = canvas.height;
    const fov = Math.PI / 3;
    const angleMap = [0, Math.PI/2, Math.PI, 3*Math.PI/2];
    const playerAngle = angleMap[dir];
    const maxDist = 12;

    // Пол и потолок
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, screenWidth, screenHeight/2);
    ctx.fillStyle = '#3a3a3a';
    ctx.fillRect(0, screenHeight/2, screenWidth, screenHeight/2);
    ctx.globalAlpha = 0.05;
    for (let i = 0; i < 200; i++) {
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`;
        ctx.fillRect(Math.random() * screenWidth, Math.random() * screenHeight, 1, 1);
    }
    ctx.globalAlpha = 1.0;

    const zBuffer = new Array(screenWidth).fill(Infinity);
    const sprites = [];

    // Стены
    // Стены с улучшенной видимостью
for (let col = 0; col < screenWidth; col++) {
    const rayAngle = playerAngle - fov/2 + (col / screenWidth) * fov;
    const sin = Math.sin(rayAngle);
    const cos = Math.cos(rayAngle);
    let dist = 0;
    let hitWall = false;
    let hitSide = 0; // 0 = горизонтальная стена (NS), 1 = вертикальная (EW)
    let hitX = 0, hitY = 0;
    const stepSize = 0.05;
    let maxDist = 12;

    while (!hitWall && dist < maxDist) {
        dist += stepSize;
        const sampleX = x + cos * dist;
        const sampleY = y + sin * dist;
        const mapX = Math.floor(sampleX);
        const mapY = Math.floor(sampleY);
        if (mapY < 0 || mapY >= map.length || mapX < 0 || mapX >= map[0].length) {
            hitWall = true;
            break;
        }
        if (map[mapY][mapX] === 1) {
            hitWall = true;
            const dxHit = sampleX - mapX;
            const dyHit = sampleY - mapY;
            // Определяем сторону: если разница с целой частью по X мала — вертикальная стена
            if (dxHit < 0.01 || dxHit > 0.99) hitSide = 1;
            else hitSide = 0;
            hitX = sampleX;
            hitY = sampleY;
            break;
        }
    }

    if (hitWall) {
        // Коррекция «рыбий глаз»
        const corrDist = dist * Math.cos(playerAngle - rayAngle);
        const wallHeight = screenHeight / (corrDist + 0.1);
        const wallTop = (screenHeight - wallHeight) / 2;

        // Яркость: ближе — ярче (коэффициент от 0.9 до 1.2)
        let brightness = 0.8 + 0.5 * (1 - Math.min(1, corrDist / maxDist));
        brightness = Math.min(1.2, brightness);

        // Базовые цвета для разных сторон (насыщенные)
        let r, g, b;
        if (hitSide === 0) { // горизонтальная стена (идёт с запада на восток)
            r = 80; g = 120; b = 200; // ярко-синий
        } else { // вертикальная стена (идёт с севера на юг)
            r = 200; g = 120; b = 80; // терракотовый/оранжевый
        }

        // Текстура: кирпичи через чередование (больше контраста)
        const texCoord = (hitSide === 0 ? hitX - Math.floor(hitX) : hitY - Math.floor(hitY));
        // 6 полос на стену (частота)
        const pattern = Math.floor(texCoord * 12) % 2 === 0 ? 1.0 : 0.6;

        r = Math.min(255, r * brightness * pattern);
        g = Math.min(255, g * brightness * pattern);
        b = Math.min(255, b * brightness * pattern);

        ctx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
        ctx.fillRect(col, wallTop, 1, wallHeight);

        // Запоминаем расстояние стены для z-буфера (если нужно)
        // zBuffer[col] = corrDist;
    }
}

    // Сбор NPC спрайтов
    for (let npc of npcs) {
        if (!npc.alive) continue;
        const dx = npc.x - x;
        const dy = npc.y - y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist > maxDist) continue;
        let angleTo = Math.atan2(dy, dx);
        let angleDiff = angleTo - playerAngle;
        while (angleDiff < -Math.PI) angleDiff += 2*Math.PI;
        while (angleDiff > Math.PI) angleDiff -= 2*Math.PI;
        if (Math.abs(angleDiff) < fov/2 + 0.2) {
            // Проверка видимости
            let visible = true;
            let checkDist = 0;
            const step = 0.1;
            while (checkDist < dist) {
                checkDist += step;
                const cx = x + Math.cos(angleTo) * checkDist;
                const cy = y + Math.sin(angleTo) * checkDist;
                const mx = Math.floor(cx), my = Math.floor(cy);
                if (mx<0 || my<0 || mx>=map[0].length || my>=map.length) break;
                if (map[my][mx] === 1 && checkDist < dist - 0.2) {
                    visible = false;
                    break;
                }
            }
            if (visible) {
                const screenX = (angleDiff + fov/2) / fov * screenWidth;
                const spriteHeight = Math.min(screenHeight / (dist + 0.2) * 40, screenHeight * 0.8);
                const spriteWidth = spriteHeight * 0.6;
                sprites.push({
                    screenX: screenX, dist: dist, height: spriteHeight, width: spriteWidth,
                    name: npc.name, type: 'npc', imgKey: npc.name === "Орк" ? 'orc' : 'goblin'
                });
            }
        }
    }

    // Сбор спрайтов предметов
    if (items) {
        for (let item of items) {
            const dx = item.x - x;
            const dy = item.y - y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist > maxDist) continue;
            let angleTo = Math.atan2(dy, dx);
            let angleDiff = angleTo - playerAngle;
            while (angleDiff < -Math.PI) angleDiff += 2*Math.PI;
            while (angleDiff > Math.PI) angleDiff -= 2*Math.PI;
            if (Math.abs(angleDiff) < fov/2 + 0.2) {
                let visible = true;
                let checkDist = 0;
                const step = 0.1;
                while (checkDist < dist) {
                    checkDist += step;
                    const cx = x + Math.cos(angleTo) * checkDist;
                    const cy = y + Math.sin(angleTo) * checkDist;
                    const mx = Math.floor(cx), my = Math.floor(cy);
                    if (mx<0 || my<0 || mx>=map[0].length || my>=map.length) break;
                    if (map[my][mx] === 1 && checkDist < dist - 0.2) {
                        visible = false;
                        break;
                    }
                }
                if (visible) {
                    const screenX = (angleDiff + fov/2) / fov * screenWidth;
                    const spriteHeight = Math.min(screenHeight / (dist + 0.5) * 20, screenHeight * 0.2);
                    const spriteWidth = spriteHeight;
                    let imgKey = null;
                    if (item.type === 'health_potion') imgKey = 'health_potion';
                    else if (item.type === 'key') imgKey = 'key';
                    sprites.push({
                        screenX: screenX, dist: dist, height: spriteHeight, width: spriteWidth,
                        name: item.name, type: 'item', imgKey: imgKey
                    });
                }
            }
        }
    }

    // Сортировка спрайтов (дальние сначала)
    sprites.sort((a, b) => b.dist - a.dist);

    // Рисуем спрайты без z-буфера (всегда поверх стен)
for (let s of sprites) {
    const left = s.screenX - s.width/2;
    const top = (screenHeight - s.height) / 2;
    let img = (s.imgKey && images[s.imgKey]) ? images[s.imgKey] : null;
    if (img && imagesLoaded) {
        ctx.drawImage(img, left, top, s.width, s.height);
    } else {
        // fallback — цветные прямоугольники с буквами
        ctx.fillStyle = (s.type === 'npc') ? '#d44' : '#fd0';
        ctx.fillRect(left, top, s.width, s.height);
        ctx.fillStyle = 'white';
        ctx.font = `${Math.max(12, s.height * 0.5)}px monospace`;
        ctx.fillText(s.name[0], left + s.width/2 - 8, top + s.height/2 + 6);
    }
    // Имя
    ctx.fillStyle = "white";
    ctx.font = "bold 12px monospace";
    ctx.shadowBlur = 2;
    ctx.fillText(s.name, left + s.width/2 - 12, top - 5);
    ctx.shadowBlur = 0;
}

    // Мини-карта
    const mapSize = 130;
    const cellSize = mapSize / Math.max(map.length, map[0].length);
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(10, 10, mapSize, mapSize);
    for (let i = 0; i < map.length; i++) {
        for (let j = 0; j < map[0].length; j++) {
            if (map[i][j] === 1) {
                ctx.fillStyle = "#666";
                ctx.fillRect(10 + j*cellSize, 10 + i*cellSize, cellSize-1, cellSize-1);
            } else {
                ctx.fillStyle = "#222";
                ctx.fillRect(10 + j*cellSize, 10 + i*cellSize, cellSize-1, cellSize-1);
            }
        }
    }
    // Игрок на миникарте
    ctx.fillStyle = "#0f0";
    ctx.fillRect(10 + x*cellSize, 10 + y*cellSize, cellSize-1, cellSize-1);
    const dirV = [[0,-1],[1,0],[0,1],[-1,0]];
    const dxDir = dirV[dir][0], dyDir = dirV[dir][1];
    ctx.beginPath();
    ctx.moveTo(10 + x*cellSize + cellSize/2, 10 + y*cellSize + cellSize/2);
    ctx.lineTo(10 + (x+dxDir)*cellSize + cellSize/2, 10 + (y+dyDir)*cellSize + cellSize/2);
    ctx.strokeStyle = "#0f0";
    ctx.lineWidth = 2;
    ctx.stroke();
    // NPC на миникарте
    for (let npc of npcs) {
        if (npc.alive) {
            ctx.fillStyle = "#f00";
            ctx.fillRect(10 + npc.x*cellSize, 10 + npc.y*cellSize, cellSize-1, cellSize-1);
        }
    }
    // Предметы на миникарте
    if (items) {
        for (let item of items) {
            ctx.fillStyle = "#ff0";
            ctx.fillRect(10 + item.x*cellSize, 10 + item.y*cellSize, cellSize-1, cellSize-1);
        }
    }

    // Эффект атаки
    if (attacking) {
        ctx.fillStyle = "rgba(255,0,0,0.3)";
        ctx.fillRect(0, 0, screenWidth, screenHeight);
    }

    // Game over
    if (gameState.player_hp <= 0) {
        ctx.fillStyle = "rgba(0,0,0,0.7)";
        ctx.fillRect(0, 0, screenWidth, screenHeight);
        ctx.fillStyle = "red";
        ctx.font = "bold 30px monospace";
        ctx.fillText("GAME OVER", screenWidth/2-100, screenHeight/2);
    }
}

// Привязка событий
document.querySelectorAll('.btn[data-action]').forEach(btn => {
    btn.addEventListener('click', () => action(btn.dataset.action));
});
document.getElementById('speak-btn').addEventListener('click', speak);
document.getElementById('speech').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') speak();
});
document.getElementById('use-btn').addEventListener('click', () => {
    const itemName = document.getElementById('use-item').value;
    if (itemName) action('use', itemName);
    document.getElementById('use-item').value = '';
});

fetchState('/init');