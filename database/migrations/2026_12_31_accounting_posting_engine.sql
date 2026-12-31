-- Atomic accounting journal posting engine.
-- Apply only after the accounting foundation migration has been reviewed and tested.

alter table public.accounting_journal_entries
  add column if not exists idempotency_key text;

create unique index if not exists accounting_journal_entries_shop_idempotency_uidx
  on public.accounting_journal_entries(shop_id, idempotency_key)
  where idempotency_key is not null;

create or replace function public.post_accounting_journal_entry(
  p_shop_id uuid,
  p_entry_date date,
  p_memo text,
  p_reference_type text,
  p_reference_id uuid,
  p_idempotency_key text,
  p_created_by uuid,
  p_lines jsonb
)
returns table (journal_entry_id uuid, entry_number bigint, was_created boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_entry public.accounting_journal_entries%rowtype;
  v_line_count integer;
  v_debit_total numeric(18,2);
  v_credit_total numeric(18,2);
  v_account_count integer;
  v_distinct_account_count integer;
begin
  if p_shop_id is null or p_entry_date is null then
    raise exception 'Shop and entry date are required.';
  end if;
  if nullif(btrim(p_memo), '') is null then
    raise exception 'Journal memo is required.';
  end if;
  if nullif(btrim(p_idempotency_key), '') is null then
    raise exception 'An idempotency key is required.';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Journal lines must be a JSON array.';
  end if;

  select e.* into v_entry
  from public.accounting_journal_entries e
  where e.shop_id = p_shop_id and e.idempotency_key = p_idempotency_key
  for update;
  if found then
    return query select v_entry.id, v_entry.entry_number, false;
    return;
  end if;

  select count(*),
         coalesce(sum(x.debit), 0)::numeric(18,2),
         coalesce(sum(x.credit), 0)::numeric(18,2)
    into v_line_count, v_debit_total, v_credit_total
  from jsonb_to_recordset(p_lines) as x(
    account_id uuid, debit numeric, credit numeric, description text
  );

  if v_line_count < 2 then
    raise exception 'A journal entry requires at least two lines.';
  end if;
  if exists (
    select 1
    from jsonb_to_recordset(p_lines) as x(
      account_id uuid, debit numeric, credit numeric, description text
    )
    where x.account_id is null or x.debit is null or x.credit is null
       or x.debit < 0 or x.credit < 0
       or not ((x.debit > 0 and x.credit = 0) or (x.credit > 0 and x.debit = 0))
  ) then
    raise exception 'Each journal line must have one positive debit or credit amount.';
  end if;
  if v_debit_total <= 0 or v_debit_total <> v_credit_total then
    raise exception 'Journal is not balanced. Debits: %, credits: %.', v_debit_total, v_credit_total;
  end if;

  select count(*) into v_distinct_account_count
  from (
    select distinct x.account_id
    from jsonb_to_recordset(p_lines) as x(
      account_id uuid, debit numeric, credit numeric, description text
    )
  ) requested;

  select count(*) into v_account_count
  from (
    select distinct x.account_id
    from jsonb_to_recordset(p_lines) as x(
      account_id uuid, debit numeric, credit numeric, description text
    )
  ) requested
  join public.accounting_accounts a
    on a.id = requested.account_id
   and a.shop_id = p_shop_id
   and a.is_active = true;

  if v_account_count <> v_distinct_account_count then
    raise exception 'One or more accounts are missing, inactive, or outside this shop.';
  end if;

  insert into public.accounting_journal_entries (
    shop_id, entry_date, memo, reference_type, reference_id,
    idempotency_key, created_by, status
  ) values (
    p_shop_id, p_entry_date, btrim(p_memo), p_reference_type, p_reference_id,
    p_idempotency_key, p_created_by, 'draft'
  )
  on conflict (shop_id, idempotency_key) where idempotency_key is not null
  do nothing
  returning * into v_entry;

  if not found then
    select e.* into v_entry
    from public.accounting_journal_entries e
    where e.shop_id = p_shop_id and e.idempotency_key = p_idempotency_key
    for update;
    return query select v_entry.id, v_entry.entry_number, false;
    return;
  end if;

  insert into public.accounting_journal_lines (
    shop_id, journal_entry_id, account_id, description, debit, credit
  )
  select p_shop_id, v_entry.id, x.account_id, x.description,
         x.debit::numeric(18,2), x.credit::numeric(18,2)
  from jsonb_to_recordset(p_lines) as x(
    account_id uuid, debit numeric, credit numeric, description text
  );

  update public.accounting_journal_entries
  set status = 'posted'
  where id = v_entry.id and shop_id = p_shop_id;

  return query select v_entry.id, v_entry.entry_number, true;
end;
$$;

-- The trusted API server invokes this using its service-role client only after
-- verifying the user's signed application JWT and deriving shop_id from claims.
revoke all on function public.post_accounting_journal_entry(
  uuid, date, text, text, uuid, text, uuid, jsonb
) from public, anon, authenticated;
grant execute on function public.post_accounting_journal_entry(
  uuid, date, text, text, uuid, text, uuid, jsonb
) to service_role;
