"""Payout disbursement service abstraction for provider withdrawals.

Structured around `payout_service.send(...)` so manual MFS payouts (with admin-verified TrxID)
and future automated gateway integrations (e.g., bKash B2C Payout API) share one boundary.
"""
from dataclasses import dataclass
from django.utils import timezone
from .models import WithdrawalRequest, WithdrawalStatus


@dataclass
class PayoutResult:
    success: bool
    provider_ref: str
    channel: str
    message: str


class PayoutService:
    """Disbursement adapter for completing approved provider withdrawals."""

    def send(self, withdrawal: WithdrawalRequest, actor=None, trx_id: str = '', note: str = '') -> PayoutResult:
        """Complete an approved withdrawal and record the disbursement reference.

        In manual MFS mode, records the admin-entered bKash/Nagad/Rocket TrxID.
        Future bKash Business B2C Payout API calls will plug in right here before finalizing status.
        """
        if withdrawal.status != WithdrawalStatus.PENDING:
            raise ValueError('Only pending withdrawal requests can be paid out.')

        clean_trx = str(trx_id or '').strip()[:120]
        clean_note = str(note or '').strip()
        now = timezone.now()

        # Future bKash Payout API hook: call gateway disbursement and capture returned trxID here.
        withdrawal.status = WithdrawalStatus.COMPLETED
        if clean_trx:
            withdrawal.payoutTransactionId = clean_trx
        if clean_note:
            withdrawal.reviewNote = clean_note
        withdrawal.reviewedBy = actor
        withdrawal.reviewedAt = now
        withdrawal.save(
            update_fields=[
                'status',
                'payoutTransactionId',
                'reviewNote',
                'reviewedBy',
                'reviewedAt',
                'updatedAt',
            ]
        )

        return PayoutResult(
            success=True,
            provider_ref=clean_trx or withdrawal.referenceCode,
            channel=f'MANUAL_{withdrawal.method}',
            message=f'Disbursed ৳{withdrawal.amount:,.0f} via {withdrawal.get_method_display()}',
        )


payout_service = PayoutService()
