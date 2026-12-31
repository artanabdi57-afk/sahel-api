const express = require("express");
const { listAccounts, listJournalEntries, postJournalEntry } = require("../controllers/accountingController");

const router = express.Router();

router.get("/accounts", listAccounts);
router.get("/journals", listJournalEntries);
router.post("/journals", postJournalEntry);

module.exports = router;
