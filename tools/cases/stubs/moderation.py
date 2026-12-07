"""Заглушка для сборки демо: модуля жалоб и банов в архиве обновления нет."""
# Причины жалобы для выпадающего списка (в демо раздел жалоб доступен только после входа, а вход отключён).
REPORT_REASONS = ["Читы", "Оскорбления", "Помеха игре", "Другое"]


def init(_app, **_kw):
    return None


def active_counts():
    return (0, 0)


def public_bans(_limit=None):
    return []


def is_staff(_steam_id):
    return False


def notifications_for(_steam_id):
    return []
