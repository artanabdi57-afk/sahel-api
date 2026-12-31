# Accounting API (first implementation)

These endpoints are mounted behind the existing application JWT authentication middleware.

## Read the chart of accounts

`GET /api/accounting/accounts`

Returns only accounts belonging to the authenticated workspace.

## Read journal entries

`GET /api/accounting/journals?from=2026-01-01&to=2026-12-31&limit=50`

Returns the journal header and its debit/credit lines. The maximum page size is 200.

## Post a journal entry

`POST /api/accounting/journals`

The API derives `shop_id` from the verified application JWT. Clients must not send a shop ID.

```json
{
  "entry_date": "2026-12-31",
  "memo": "Opening cash contribution",
  "reference_type": "manual",
  "reference_id": null,
  "idempotency_key": "opening-cash-2026-12-31-001",
  "lines": [
    {
      "account_id": "00000000-0000-4000-8000-000000000001",
      "description": "Cash introduced by owner",
      "debit": "500.00",
      "credit": "0.00"
    },
    {
      "account_id": "00000000-0000-4000-8000-000000000002",
      "description": "Owner capital",
      "debit": "0.00",
      "credit": "500.00"
    }
  ]
}
```

The account IDs above are illustrative only; clients must use IDs returned by the chart-of-accounts endpoint.

The database posting function validates that:
- There are at least two lines.
- Each line has exactly one positive side (debit or credit).
- Debits equal credits to the cent.
- Every account is active and belongs to the authenticated workspace.
- The idempotency key has not already been used for another journal in that workspace.

A retry with the same idempotency key returns the original journal instead of creating a duplicate. Posted journals are immutable; corrections will use reversal journals.

## Current limitations

This is the first journal API layer, not the complete accounting module. The migrations have not been applied to the hosted database. Sales, stock movements, customer receipts, supplier bills, cash/bank books, reconciliations, accounting reports, period closing, and the frontend accounting screens are not yet connected.
