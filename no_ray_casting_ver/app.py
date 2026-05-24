from __future__ import annotations

from flask import Flask, jsonify, render_template, request

from game import GameEngine

app = Flask(__name__)
engine = GameEngine()


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/state")
def state():
    return jsonify(engine.get_state())


@app.post("/api/action")
def action():
    payload = request.get_json(force=True, silent=True) or {}
    return jsonify(engine.process_tick_action(str(payload.get("action", "wait"))))


@app.post("/api/speak")
def speak():
    payload = request.get_json(force=True, silent=True) or {}
    return jsonify(engine.speak(str(payload.get("text", ""))))


@app.post("/api/reset")
def reset():
    return jsonify(engine.reset())


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)
