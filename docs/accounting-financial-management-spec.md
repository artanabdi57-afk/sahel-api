# MySahel Accounting & Financial Management Module

## Product objective

Build one accounting engine for every MySahel business edition. A shop, school, gym, clinic or trading company should use the same double-entry ledger, while each edition supplies its own operational transactions (sales, fees, memberships, patient invoices, purchases, payroll and expenses).

The ledger is the financial source of truth. Dashboards and statements must be derived from posted journal entries, not separately calculated totals.

## 1. Accounting foundations

### Chart of accounts
Every business has its own chart of accounts. Provide a standard starter chart, allow authorized users to add and deactivate accounts, and prevent deletion of accounts with posted activity.

Account classes:
- Assets: cash, bank, mobile money wallets, accounts receivable, inventory, prepayments, equipment, vehicles, property and accumulated depreciation.
- Liabilities: suppliers/accounts payable, taxes payable, wages payable, loans, customer deposits and other accrued liabilities.
- Equity: owner capital, drawings/distributions, retained earnings and current-year earnings.
- Income: sales, service income, school fees, membership income, other operating income and non-operating income.
- Expenses: cost of goods sold, payroll, rent, utilities, transport, supplies, maintenance, marketing, bank/mobile-money fees, depreciation, taxes and other expenses.

Each account has a code, name, type, optional parent, active flag and system flag. Account codes must be unique within a business.

### Double-entry journal
Every posted journal entry must:
- belong to one business;
- have a date, unique number, description, source/reference and creator;
- contain at least two lines;
- have total debits exactly equal to total credits;
- use accounts belonging to the same business;
- be immutable after posting.

Corrections use reversing entries and replacement entries. Do not silently delete posted financial history. Drafts may be edited or discarded by authorized users.

Use database transactions/RPCs for posting. Posting, stock changes, invoice settlement and payment allocation must succeed or fail together where they represent one business event. Use idempotency keys to prevent duplicate postings on retries.

## 2. Cashbook and bankbook

### Cashbook
- Multiple cash accounts/registers (main till, petty cash, branch cash).
- Cash receipts, cash payments and transfers between cash/bank/mobile-money accounts.
- Opening balances, closing balances and daily cash-up.
- Cash movement list with date, reference, category, counterparty, amount and running balance.
- Cash over/short adjustments with reason and approving user.

### Bankbook
- Multiple bank accounts, each linked to a ledger account.
- Deposits, withdrawals, transfers, bank charges and interest.
- Import bank statements (CSV initially); map statement columns and detect duplicates.
- Reconciliation: match imported statement lines to ledger transactions, record unmatched items, and lock a completed reconciliation period.
- Show book balance, bank statement balance and outstanding differences.

### Mobile money
Treat EVC Plus, ZAAD, eDahab, Sahal and other wallets as payment accounts, not as generic cash. Allow manual recording and transaction/reference IDs first. Add provider integrations only when official API access and authorization are available.
- Record wallet, phone/reference, fee, counterparty and settlement status.
- Reconcile wallet statements just like bank statements.
- Support transfers between wallets, bank and cash without counting transfers as revenue or expense.

## 3. Accounts receivable (money customers owe)

- Customer ledger and statement of account.
- Customer invoices, invoice lines, tax/discount fields where applicable, due date and terms.
- Receipts and partial payments; allocate one receipt across one or more invoices.
- Credit notes, refunds, write-offs and opening balances.
- Aging buckets: current, 1–30, 31–60, 61–90 and 90+ days.
- Outstanding balance, overdue amount and collection history.
- Existing shop credits and itemized goods/cash loans must be migrated or mapped carefully; do not create duplicate receivables for the same sale.

## 4. Accounts payable (money business owes)

- Supplier profiles, supplier statements and opening balances.
- Purchase bills with line items, tax/discount, due dates and attachments.
- Supplier payments and partial payments allocated to bills.
- Supplier credit notes, returns, debit adjustments and write-offs.
- Payables aging and upcoming payment schedule.
- Purchase orders and goods received must be separate from supplier bills: receiving stock is not automatically the same event as paying the supplier.

## 5. Inventory accounting

- Record inventory value and cost at the time stock is received.
- Store sale-time cost snapshots so historical gross profit never changes when a product's current cost is edited.
- Support a documented costing method (start with weighted average; FIFO can be a later option).
- Journal stock receipts, sales/COGS, returns, damage, expiry, write-offs and adjustments.
- Stock movement ledger must retain quantity, unit cost, value, source, user and timestamp.
- Never treat stock transfers between branches as sales or expenses.

## 6. Expenses, income and purchasing

- Categorized expenses with receipt/attachment, vendor, payment account, date, tax and approval.
- Distinguish unpaid expense bills from expenses already paid.
- Recurring expenses and scheduled bills.
- Other income and non-operating income.
- Purchases, supplier bills, purchase returns and supplier payments must post to the correct accounts.
- Staff salaries/payroll should post gross wages, deductions and net pay separately when payroll is implemented.

## 7. Financial statements and reports

All reports use a selected business, accounting period, currency and basis. Support date-range filters, comparison periods, drill-down to journal lines, export to PDF/Excel/CSV and print-friendly layouts.

### General ledger
Chronological activity per account: opening balance, debit, credit, running balance, date, journal number, description, source and reference.

### Trial balance
All accounts with opening balance, period debit, period credit and closing balance. Total debits must equal total credits. Allow draft/unposted items to be excluded by default.

### Profit and loss (income statement)
For a selected period:
- Revenue and other income.
- Cost of goods sold.
- Gross profit and gross margin.
- Operating expenses by category.
- Operating profit.
- Finance costs, tax and other items where configured.
- Net profit and net margin.

### Balance sheet
As of a selected date:
- Assets (current and non-current).
- Liabilities (current and long-term).
- Equity, retained earnings and current-period earnings.
- Assets must equal liabilities plus equity.

### Cash flow statement
For a selected period, classify actual cash/bank/mobile-money movements as:
- Operating activities.
- Investing activities.
- Financing activities.
Show opening cash, net movement and closing cash. Transfers between the business's own cash/bank/wallet accounts are excluded from cash flow totals.

### Supporting reports
- Cashbook, bankbook and mobile-money book.
- Accounts receivable/payable aging.
- Customer and supplier statements.
- Expense analysis and budget-vs-actual.
- Sales, gross margin and COGS.
- Inventory valuation and stock movement.
- Tax summary where enabled.
- Fixed asset register and depreciation schedule when asset accounting is released.

## 8. Business-specific transaction adapters

One shared ledger, with separate operational workflows:
- Shop/trading: retail sales, credit sales, purchase orders, goods received, returns, inventory and supplier bills.
- School: tuition invoices, fee receipts, scholarships/discounts, arrears, teacher payroll and school expenses.
- Gym: memberships, renewals, joining fees, personal training, refunds, staff payroll and operating costs.
- Clinic/hospital: service invoices, patient receipts, insurance receivables, pharmacy inventory, supplier bills and payroll. Only enable when the operational module, privacy controls and accounting mappings are production-ready.

## 9. Controls, roles and audit

- Roles: owner, accountant, finance manager, cashier, sales staff and read-only auditor.
- Permissions separately control viewing, creating, approving, posting, voiding, reconciling, exporting and managing the chart of accounts.
- Approval thresholds for payments, refunds, write-offs, journals and expenses.
- Audit log for every create/edit/approve/post/reverse/reconcile action, including actor, timestamp, before/after and reason.
- Period close: lock closed periods; reopening requires elevated permission and an audit reason.
- No hard deletion of posted entries or reconciled bank statement lines.
- Business-level currency and timezone settings; store monetary amounts as fixed-precision decimals, not floating point.
- Cross-business access tests and RLS policies for every accounting table and RPC.

## 10. Recommended implementation sequence

1. Foundation: chart of accounts, journals, balanced posting RPC, period controls, audit log and tenant tests.
2. Cashbook/bankbook/mobile money: account setup, receipts, payments, transfers and reconciliation.
3. Receivables/payables: customers, suppliers, invoices, bills, allocations, aging and statements.
4. Operational integrations: sales, credit collections, purchases, expenses, stock movement and sale-time cost snapshots.
5. Statements: general ledger, trial balance, P&L, balance sheet and cash flow with drill-down.
6. Advanced controls: approvals, recurring transactions, budgets, fixed assets, depreciation and tax reports.
7. Business edition adapters: school and gym, then clinic/hospital only after validation.

## 11. Accounting acceptance tests

Before launch, automated tests must prove:
- Every posted journal balances exactly.
- No journal line can reference another business's account or entry.
- Duplicate API retries cannot double-post.
- Posting a sale updates revenue, receivables/cash, inventory and COGS correctly.
- Collecting a credit reduces receivables and increases the correct payment account without recording revenue twice.
- A supplier bill and its later payment do not double-count inventory or expenses.
- Transfers between cash, bank and wallets do not create income/expense.
- Historical profit is unchanged when today's product cost changes.
- Trial balance balances; balance sheet assets equal liabilities plus equity.
- Cash flow opening + net movement = closing cash.
- Reversals preserve the original posted audit trail.
- Closed periods reject backdated postings unless properly reopened.
- Tenant-isolation tests prevent users from seeing or changing another business's financial data.

## Important release rule

Do not advertise the full accounting suite as available until the posting engine, transaction integrations, reports, permissions, reconciliation and acceptance tests are implemented and verified. The initial database migration is only the foundation.
