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

    const toCents = (value) => {
      const raw = String(value === undefined || value === null || value === "" ? "0" : value).trim();
      if (!/^\\d{1,14}(?:\\.\\d{1,2})?$/.test(raw)) return null;
      const [whole, fraction = ""] = raw.split(".");
      return BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
    };
    const normalizedLines = lines.map((line, index) => {
      if (!line || typeof line !== "object" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(line.account_id || ""))) {
        throw new Error("Invalid journal line at index " + index + ".");
      }
      const debitCents = toCents(line.debit);
      const creditCents = toCents(line.credit);
      if (debitCents === null || creditCents === null ||
          !((debitCents > 0n && creditCents === 0n) || (creditCents > 0n && debitCents === 0n))) {
        throw new Error("Invalid journal line at index " + index + ".");
      }
      return {
        account_id: line.account_id,
        description: line.description ? String(line.description).slice(0, 500) : null,
        debit: (debitCents / 100n).toString() + "." + (debitCents % 100n).toString().padStart(2, "0"),
        credit: (creditCents / 100n).toString() + "." + (creditCents % 100n).toString().padStart(2, "0"),
        debitCents,
        creditCents
      };
    });
    const debitTotal = normalizedLines.reduce((sum, line) => sum + line.debitCents, 0n);
    const creditTotal = normalizedLines.reduce((sum, line) => sum + line.creditCents, 0n);
    if (debitTotal !== creditTotal || debitTotal <= 0n) {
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
      p_lines: normalizedLines.map(({ debitCents, creditCents, ...line }) => line)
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
