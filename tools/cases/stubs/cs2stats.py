"""Заглушка для сборки демо: в архиве обновления нет модуля статистики игрового сервера.
Данных с сервера нет — сайт в демо-режиме сам подставляет примеры из demo_data.py."""
from flask import Blueprint

bp = Blueprint("cs2stats", __name__)


def server_live(_server_id):
    return None


def online_total():
    return None  # данных с сервера нет


def players_totals():
    return {"total": 0, "week": 0, "today": 0}


def players_today():
    return []


def players_online():
    return []


def top_players(_limit=100):
    return []


def player_stats(_steam_id):
    return None


def search_players(_q, _limit=12):
    return []


def find_player_by_name(_name):
    return None


def find_player_by_steam(_steam_id):
    return None
