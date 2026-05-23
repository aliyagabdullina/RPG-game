from game.models import Game, NPC

# Карта и начальные параметры
MAP = [
    [1,1,1,1,1,1,1,1],
    [1,0,0,0,0,0,0,1],
    [1,0,1,1,0,1,0,1],
    [1,0,0,0,0,0,0,1],
    [1,0,1,0,1,1,0,1],
    [1,0,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1]
]
START_X, START_Y = 1, 1
START_DIR = 0   # 0: North, 1: East, 2: South, 3: West

_current_game = None

def reset_game():
    global _current_game
    npcs = [
        NPC("Орк", 3, 2),
        NPC("Гоблин", 4, 4)
    ]
    _current_game = Game(MAP, START_X, START_Y, START_DIR, npcs)

def get_current_game():
    global _current_game
    if _current_game is None:
        reset_game()
    return _current_game