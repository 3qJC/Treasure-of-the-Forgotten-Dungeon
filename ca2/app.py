from flask import Flask, render_template,request

app = Flask(__name__)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/game',methods = ['POST'])
def game():
    username = request.form.get('username')
    return render_template('game.html',username=username)

