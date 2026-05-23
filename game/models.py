import random
from llm.gm_stub import llm_gm, llm_gm_narrate


class NPC:
    def __init__(self, name, x, y, hp=3):
        self.name = name
        self.x = x
        self.y = y
        self.hp = hp
        self.alive = True

    def act(self, game):
        # Простой ИИ: двигаться к игроку или атаковать
        dx = game.player_x - self.x
        dy = game.player_y - self.y
        if abs(dx) + abs(dy) == 1:
            return f"{self.name} атакует вас!"
        else:
            dirs = [(0,1),(0,-1),(1,0),(-1,0)]
            random.shuffle(dirs)
            for d in dirs:
                nx, ny = self.x + d[0], self.y + d[1]
                # проверка границ карты и проходимости
                if 0 <= ny < len(game.map) and 0 <= nx < len(game.map[0]):
                    if game.map[ny][nx] == 0 and not any(
                        n.x == nx and n.y == ny and n.alive for n in game.npcs if n is not self
                    ):
                        self.x, self.y = nx, ny
                        return f"{self.name} перемещается."
        return ""



class Game:
    def __init__(self, game_map, start_x, start_y, start_dir, npcs):
        self.map = game_map
        self.player_x = start_x
        self.player_y = start_y
        self.dir = start_dir
        self.npcs = npcs
        self.turn_log = []
        self.conversation_history = []

    def can_move_forward(self):
        ddx = [0, 1, 0, -1]
        ddy = [-1, 0, 1, 0]
        nx = self.player_x + ddx[self.dir]
        ny = self.player_y + ddy[self.dir]
        if self.map[ny][nx] == 1:
            return False
        for npc in self.npcs:
            if npc.alive and npc.x == nx and npc.y == ny:
                return False
        return True

    def move_forward(self):
        if self.can_move_forward():
            ddx = [0, 1, 0, -1]
            ddy = [-1, 0, 1, 0]
            self.player_x += ddx[self.dir]
            self.player_y += ddy[self.dir]
            return "Вы сделали шаг вперёд."
        return "Путь преграждён."

    def turn_left(self):
        self.dir = (self.dir - 1) % 4
        return "Поворот налево."

    def turn_right(self):
        self.dir = (self.dir + 1) % 4
        return "Поворот направо."

    def turn_around(self):
        self.dir = (self.dir + 2) % 4
        return "Разворот."

    def attack(self):
        ddx = [0, 1, 0, -1]
        ddy = [-1, 0, 1, 0]
        tx = self.player_x + ddx[self.dir]
        ty = self.player_y + ddy[self.dir]
        for npc in self.npcs:
            if npc.x == tx and npc.y == ty and npc.alive:
                npc.hp -= 1
                if npc.hp <= 0:
                    npc.alive = False
                    return f"Вы убили {npc.name}!"
                return f"Вы атакуете {npc.name} (HP: {npc.hp})"
        return "Перед вами никого нет."

    def speak(self, text):
        # Вызов LLM-заглушки
        response = llm_gm(self, text)
        return response

    def process_turn(self, action, param=None):
        self.turn_log = []
        # Действие игрока
        if action == 'forward':
            msg = self.move_forward()
        elif action == 'left':
            msg = self.turn_left()
        elif action == 'right':
            msg = self.turn_right()
        elif action == 'turnaround':
            msg = self.turn_around()
        elif action == 'attack':
            msg = self.attack()
        elif action == 'speak':
            msg = self.speak(param) if param else "Вы молчите."
        else:
            msg = "Неизвестное действие."
        self.turn_log.append(msg)

        # Ход NPC
        for npc in self.npcs:
            if npc.alive:
                npc_msg = npc.act(self)
                if npc_msg:
                    self.turn_log.append(npc_msg)

        # Нарратив от GM (опционально)
        gm_msg = llm_gm_narrate(self)
        if gm_msg:
            self.turn_log.append(gm_msg)

        return self.get_state()

    def get_state(self):
        return {
            'x': self.player_x,
            'y': self.player_y,
            'dir': self.dir,
            'npcs': [{'name': n.name, 'x': n.x, 'y': n.y, 'alive': n.alive} for n in self.npcs],
            'map': self.map,
            'log': self.turn_log
        }