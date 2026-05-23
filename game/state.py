from game.models import Game, NPC, Item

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
START_DIR = 0   # N

_current_game = None

def reset_game():
    global _current_game
    npcs = [
        NPC("Орк", 3, 2, hp=4),
        NPC("Гоблин", 4, 4, hp=2)
    ]
    items = [
        Item("Зелье здоровья", "health_potion", 2, 2, effect={"hp": 2}),
        Item("Зелье здоровья", "health_potion", 5, 4, effect={"hp": 2}),
        Item("Серебряный ключ", "key", 3, 5)
    ]
    _current_game = Game(MAP, START_X, START_Y, START_DIR, npcs, items)

def get_current_game():
    global _current_game
    if _current_game is None:
        reset_game()
    return _current_game