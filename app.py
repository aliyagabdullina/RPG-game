from flask import Flask, render_template, jsonify, request
from game.state import get_current_game, reset_game
from llm.gm_stub import llm_gm, llm_gm_narrate

app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/init')
def init():
    reset_game()
    return jsonify(get_current_game().get_state())

@app.route('/action', methods=['POST'])
def handle_action():
    data = request.get_json()
    action = data.get('action')
    param = data.get('param')
    game = get_current_game()
    state = game.process_turn(action, param)
    return jsonify(state)

if __name__ == '__main__':
    app.run(debug=True)