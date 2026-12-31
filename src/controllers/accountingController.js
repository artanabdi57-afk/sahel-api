const { supabaseAdmin: supabase } = require("../config/supabase");

const canPostJournals = (user) => !user.staff_member || user.access_level === "full";

const listAccounts = async (req, res, next) => {
  try {
    const { data, error } = await supabase
      .from("accounting_accounts")
      .select("id, code, name, account_type, account_subtype, is_active")
      .eq("shop_id", req.user.shop_id)
      .order("code", { ascending: true });
    if (error) throw error;
    res.json({ data: data || [] });
  } catch (error) {
    next(error);
  }
};

const listJournalEntries = async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    let query = supabase
      .from("accounting_journal_entries")
      .select("id, entry_number, entry_date, memo, reference_type, reference_id, status, posted_at, created_at, accounting_journal_lines(id, account_id, description, debit, credit)")
      .eq("shop_id", req.user.shop_id)
      .order("entry_date", { ascending: false })
      .limit(limit);
    if (req.query.from) query = query.gte("entry_date", req.query.from);
    if (req.query.to) query = query.lte("entry_date", req.query.to);
    const { data, error } = await query;
    if (error) throw error;
    res.json({ data: data || [] });
  } catch (error) {
    next(error);
  }
};

const postJournalEntry = async (req, res, next) => {
  try {
    if (!canPostJournals(req.user)) {
      return res.status(403).json({ message: "Only the workspace owner or a full-access staff member can post journals." });
    }
    const { entry_date, memo, reference_type, reference_id, idempotency_key, lines } = req.body || {};
    if (!req.user.shop_id) return res.status(403).json({ message: "A workspace is required." });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(entry_date || ""))) {
      return res.status(400).json({ message: "entry_date must use YYYY-MM-DD." });
    }
    if (!String(memo || "").trim()) return res.status(400).json({ message: "memo is required." });
    if (!String(idempotency_key || "").trim() || String(idempotency_key).length > 128) {
      return res.status(400).json({ message: "idempotency_key is required and must be 128 characters or fewer." });
    }
    if (!Array.isArray(lines) || lines.length < 2 || lines.length > 200) {
      return res.status(400).json({ message: "Provide between 2 and 200 journal lines." });
    }

    const normalizedLines = lines.map((line, index) => {
      const debit = Number(line.debit || 0);
      const credit = Number(line.credit || 0);
      if (!line.account_id || !Number.isFinite(debit) || !Number.isFinite(credit) ||
          debit < 0 || credit < 0 || !((debit > 0 && credit === 0) || (credit > 0 && debit === 0))) {
        throw new Error("Invalid journal line at index " + index + ".");
      }
      return {
        account_id: line.account_id,
        description: line.description ? String(line.description).slice(0, 500) : null,
        debit: debit.toFixed(2),
        credit: credit.toFixed(2)
      };
    });
    const debitCents = normalizedLines.reduce((sum, line) => sum + Math.round(Number(line.debit) * 100), 0);
    const creditCents = normalizedLines.reduce((sum, line) => sum + Math.round(Number(line.credit) * 100), 0);
    if (debitCents !== creditCents || debitCents <= 0) {
      return res.status(400).json({ message: "Journal debits and credits must balance and be greater than zero." });
    }

    const { data, error } = await supabase.rpc("post_accounting_journal_entry", {
      p_shop_id: req.user.shop_id,
      p_entry_date: entry_date,
      p_memo: String(memo).trim().slice(0, 500),
      p_reference_type: reference_type ? String(reference_type).slice(0, 80) : null,
      p_reference_id: reference_id || null,
      p_idempotency_key: String(idempotency_key).trim(),
      p_created_by: req.user.staff_id || req.user.user_id || null,
      p_lines: normalizedLines
    });
    if (error) throw error;
    const result = Array.isArray(data) ? data[0] : data;
    res.status(result?.was_created ? 201 : 200).json({
      message: result?.was_created ? "Journal entry posted." : "Existing journal entry returned; duplicate was not created.",
      data: result
    });
  } catch (error) {
    if (error.message?.startsWith("Invalid journal line")) {
      return res.status(400).json({ message: error.message });
    }
    next(error);
  }
};

module.exports = { listAccounts, listJournalEntries, postJournalEntry };
