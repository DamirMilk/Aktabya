"""Render a test sheet of a built font: python specimen.py [out/Aktabya.otf] [specimen.png]"""
import sys
from render import Font, render

font = Font(sys.argv[1] if len(sys.argv) > 1 else 'out/Aktabya.otf')
render([
    (font, '+ AKTABYA +   aktabya', 200, None),
    (font, 'The Tarn · Into the Woods · Salt Cedar · The Chapel', 110, None),
    (font, 'Two tall turtles totaled ten tomatoes that Tom toted to town to taste.', 70, None),
    (font, 'the quick brown fox jumps over the lazy dog', 80, None),
    (font, 'THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG', 80, None),
    (font, 'Čuvari šume, Ćuprija, Žica, Đurđevak · čćšžđ', 80, None),
    (font, '0123456789  . , : ; ! ? \' " ‘ ’ “ ” - – — ( ) / & … * ·', 70, None),
], sys.argv[2] if len(sys.argv) > 2 else 'specimen.png', width=2700)
