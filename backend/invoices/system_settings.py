from django.conf import settings
from django.db.utils import OperationalError, ProgrammingError


def _env_defaults() -> dict:
    try:
        comm_rate = float(getattr(settings, 'PLATFORM_COMMISSION_RATE', 0.10))
    except (TypeError, ValueError):
        comm_rate = 0.10
    try:
        min_wd = max(0.0, float(getattr(settings, 'MIN_WITHDRAWAL_AMOUNT', 0.0)))
    except (TypeError, ValueError):
        min_wd = 0.0
    try:
        daily_max = max(0.0, float(getattr(settings, 'DAILY_MAX_WITHDRAWAL_AMOUNT', 5000.0)))
    except (TypeError, ValueError):
        daily_max = 5000.0
    try:
        due_limit = max(
            0.0,
            float(getattr(settings, 'COMMISSION_DUE_LIMIT', getattr(settings, 'COMMISSION_DUE_SUSPEND_LIMIT', 500.0))),
        )
    except (TypeError, ValueError):
        due_limit = 500.0
    try:
        grace_hrs = max(0.0, float(getattr(settings, 'DUE_GRACE_HOURS', 168.0)))
    except (TypeError, ValueError):
        grace_hrs = 168.0

    block_pending_raw = getattr(settings, 'BLOCK_MULTIPLE_PENDING_WITHDRAWALS', True)
    block_pending = (
        block_pending_raw.lower() in ('true', '1', 'yes')
        if isinstance(block_pending_raw, str)
        else bool(block_pending_raw)
    )
    return {
        'commissionPercentage': round(max(0.0, min(100.0, comm_rate * 100.0)), 4),
        'minOnlineWithdraw': round(min_wd, 2),
        'dailyMaxOnlineWithdraw': round(daily_max, 2),
        'blockMultiplePendingWithdrawals': block_pending,
        'commissionDueLimit': round(due_limit, 2),
        'dueGraceHours': round(grace_hrs, 2),
        'updatedAt': None,
        'updatedByName': None,
    }


def get_system_settings_row():
    from .models import SystemSettings

    try:
        return SystemSettings.objects.select_related('updatedBy').filter(key='default').first()
    except (OperationalError, ProgrammingError):
        return None


def get_effective_system_settings() -> dict:
    defaults = _env_defaults()
    row = get_system_settings_row()
    if not row:
        return defaults
    return {
        'commissionPercentage': round(max(0.0, min(100.0, float(row.commissionPercentage))), 4),
        'minOnlineWithdraw': round(max(0.0, float(row.minOnlineWithdraw)), 2),
        'dailyMaxOnlineWithdraw': round(max(0.0, float(row.dailyMaxOnlineWithdraw)), 2),
        'blockMultiplePendingWithdrawals': bool(row.blockMultiplePendingWithdrawals),
        'commissionDueLimit': round(max(0.0, float(row.commissionDueLimit)), 2),
        'dueGraceHours': round(max(0.0, float(row.dueGraceHours)), 2),
        'updatedAt': row.updatedAt.isoformat() if row.updatedAt else None,
        'updatedByName': row.updatedBy.name if row.updatedBy else None,
    }


def get_commission_rate() -> float:
    return round(get_effective_system_settings()['commissionPercentage'] / 100.0, 6)


def get_suspend_limit() -> float:
    return float(get_effective_system_settings()['commissionDueLimit'])


def get_warn_limit() -> float:
    limit = get_suspend_limit()
    try:
        env_warn = float(getattr(settings, 'COMMISSION_DUE_WARN_LIMIT', 400.0))
    except (TypeError, ValueError):
        env_warn = 400.0
    if get_system_settings_row():
        return round(max(0.0, limit * 0.8), 2)
    return env_warn


def get_grace_hours() -> float:
    return float(get_effective_system_settings()['dueGraceHours'])


def get_min_withdrawal_amount() -> float:
    return float(get_effective_system_settings()['minOnlineWithdraw'])


def get_daily_max_withdrawal_amount() -> float:
    return float(get_effective_system_settings()['dailyMaxOnlineWithdraw'])


def get_block_multiple_pending_withdrawals() -> bool:
    return bool(get_effective_system_settings()['blockMultiplePendingWithdrawals'])
