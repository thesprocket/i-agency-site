"""Заглушка для сборки демо: магазина моделей в архиве обновления нет."""
from flask import Blueprint

bp = Blueprint("cs2models_shop", __name__)


def set_balance_hooks(**_kw):
    return None
