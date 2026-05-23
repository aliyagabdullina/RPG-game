// static/js/game.js
const canvas = document.getElementById('view');
const ctx = canvas.getContext('2d');
const logDiv = document.getElementById('log');
let gameState = null;
let attacking = false;

function resizeCanvas() {
    canvas.width = window.innerWidth - 300;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

async function fetchState(url = '/init') {
    const resp = await fetch(url);
    gameState = await resp.json();
    draw();
    updateLog();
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

function escapeHtml(str) {
    return str.replace(/[&<>]/g, function(m) {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

function draw() {
    if (!gameState) return;
    const { x, y, dir, map, npcs } = gameState;
    const screenWidth = canvas.width;
    const screenHeight = canvas.height;
    const fov = Math.PI / 3;
    const angleMap = [0, Math.PI/2, Math.PI, 3*Math.PI/2];
    const playerAngle = angleMap[dir];
    const maxDist = 12;

    // Пол и потолок с градиентом
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, 0, screenWidth, screenHeight/2);
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, screenHeight/2, screenWidth, screenHeight/2);
    // Лёгкий шум (опционально)
    ctx.globalAlpha = 0.05;
    for (let i = 0; i < 200; i++) {
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.5})`;
        ctx.fillRect(Math.random() * screenWidth, Math.random() * screenHeight, 1, 1);
    }
    ctx.globalAlpha = 1.0;

    // Z-буфер для стен
    const zBuffer = new Array(screenWidth).fill(Infinity);
    const sprites = [];

    // Рисуем стены
    for (let col = 0; col < screenWidth; col++) {
        const rayAngle = playerAngle - fov/2 + (col / screenWidth) * fov;
        const sin = Math.sin(rayAngle);
        const cos = Math.cos(rayAngle);
        let dist = 0;
        let hitWall = false;
        let hitSide = 0; // 0: горизонтальная стена (NS), 1: вертикальная (EW)
        let hitX = 0, hitY = 0;
        const stepSize = 0.05;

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
                // Определяем сторону стены
                const dxHit = sampleX - mapX;
                const dyHit = sampleY - mapY;
                if (dxHit < 0.01 || dxHit > 0.99) hitSide = 1; // вертикальная
                else hitSide = 0; // горизонтальная
                hitX = sampleX;
                hitY = sampleY;
                break;
            }
        }

        if (hitWall) {
            const corrDist = dist * Math.cos(playerAngle - rayAngle);
            const wallHeight = screenHeight / (corrDist + 0.1);
            const wallTop = (screenHeight - wallHeight) / 2;
            const shade = Math.min(1, 0.4 + 0.6 * (1 - corrDist / maxDist));

            let r, g, b;
            if (hitSide === 0) { // горизонтальная стена (серо-синяя)
                r = 100 * shade;
                g = 100 * shade;
                b = 140 * shade;
            } else { // вертикальная стена (коричневая)
                r = 120 * shade;
                g = 100 * shade;
                b = 80 * shade;
            }
            // Текстура: вертикальные полосы
            const texX = (hitSide === 0 ? hitX - Math.floor(hitX) : hitY - Math.floor(hitY));
            const pattern = (Math.floor(texX * 8) % 2 === 0) ? 1.0 : 0.6;
            r *= pattern;
            g *= pattern;
            b *= pattern;
            ctx.fillStyle = `rgb(${Math.floor(r)}, ${Math.floor(g)}, ${Math.floor(b)})`;
            ctx.fillRect(col, wallTop, 1, wallHeight);
            zBuffer[col] = corrDist;
        }
    }

    // Собираем видимых NPC
    for (let npc of npcs) {
        if (!npc.alive) continue;
        const dx = npc.x - x;
        const dy = npc.y - y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist > maxDist) continue;
        let angleToNPC = Math.atan2(dy, dx);
        let angleDiff = angleToNPC - playerAngle;
        while (angleDiff < -Math.PI) angleDiff += 2*Math.PI;
        while (angleDiff > Math.PI) angleDiff -= 2*Math.PI;
        if (Math.abs(angleDiff) < fov/2 + 0.2) {
            // Проверка видимости: луч до NPC не пересекает стену?
            let visible = true;
            let checkDist = 0;
            const step = 0.1;
            while (checkDist < dist) {
                checkDist += step;
                const cx = x + Math.cos(angleToNPC) * checkDist;
                const cy = y + Math.sin(angleToNPC) * checkDist;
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
                    screenX: screenX,
                    dist: dist,
                    height: spriteHeight,
                    width: spriteWidth,
                    color: npc.name === "Орк" ? [200, 60, 60] : [100, 180, 60],
                    name: npc.name
                });
            }
        }
    }

    // Сортируем спрайты от дальних к ближним
    sprites.sort((a, b) => b.dist - a.dist);

    // Рисуем спрайты с учётом z-буфера
    for (let s of sprites) {
        const left = s.screenX - s.width/2;
        const right = left + s.width;
        const top = (screenHeight - s.height) / 2;
        const bottom = top + s.height;
        // Рисуем попиксельно
        for (let col = Math.max(0, Math.floor(left)); col < Math.min(screenWidth, Math.ceil(right)); col++) {
            if (zBuffer[col] > s.dist) {
                const texX = (col - left) / s.width;
                const bright = 0.7 + 0.5 * (1 - Math.abs(texX - 0.5) * 2);
                const r = Math.min(255, s.color[0] * bright);
                const g = Math.min(255, s.color[1] * bright);
                const b = Math.min(255, s.color[2] * bright);
                ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
                ctx.fillRect(col, top, 1, s.height);
            }
        }
        // Имя NPC
        ctx.fillStyle = "white";
        ctx.font = "bold 14px monospace";
        ctx.shadowBlur = 2;
        ctx.shadowColor = "black";
        ctx.fillText(s.name, left + s.width/2 - 12, top - 5);
        ctx.shadowBlur = 0;
    }

    // Мини-карта
    const mapSize = 130;
    const cellSize = mapSize / Math.max(map.length, map[0].length);
    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(10, 10, mapSize, mapSize);
    ctx.strokeStyle = "#aaa";
    ctx.lineWidth = 0.5;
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
    // Игрок
    ctx.fillStyle = "#0f0";
    ctx.fillRect(10 + x*cellSize, 10 + y*cellSize, cellSize-1, cellSize-1);
    const dirVectors = [[0,-1],[1,0],[0,1],[-1,0]];
    const dirX = dirVectors[dir][0];
    const dirY = dirVectors[dir][1];
    ctx.beginPath();
    ctx.moveTo(10 + x*cellSize + cellSize/2, 10 + y*cellSize + cellSize/2);
    ctx.lineTo(10 + (x+dirX)*cellSize + cellSize/2, 10 + (y+dirY)*cellSize + cellSize/2);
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

    // Эффект атаки (красная вспышка)
    if (attacking) {
        ctx.fillStyle = "rgba(255,0,0,0.3)";
        ctx.fillRect(0, 0, screenWidth, screenHeight);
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

// Запуск
fetchState('/init');