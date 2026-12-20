const { apiClient } = require("../config.js");
const { createdResult } = require("../util.js");

// Fields that describe one specific split. Changing any of these on a
// multi-split transaction without naming the split (transaction_journal_id)
// would be ambiguous, so update_transaction refuses and asks for the ID.
const SPLIT_SPECIFIC_FIELDS = [
  "type", "date", "amount", "foreign_amount", "currency_id", "currency_code",
  "foreign_currency_id", "foreign_currency_code",
  "source_id", "source_name", "destination_id", "destination_name",
  "reconciled", "order", "piggy_bank_id", "piggy_bank_name",
  "internal_reference", "external_id", "external_url",
  "process_date", "interest_date", "book_date", "payment_date", "invoice_date"
];

// Fields that classify a split. On a multi-split transaction without a
// transaction_journal_id these are applied to every split (the usual intent
// behind "categorize this receipt").
const CLASSIFY_FIELDS = [
  "description", "category_id", "category_name", "budget_id", "budget_name",
  "bill_id", "bill_name", "tags", "notes"
];

const SPLIT_UPDATE_FIELDS = [...SPLIT_SPECIFIC_FIELDS, ...CLASSIFY_FIELDS,
  "sepa_cc", "sepa_ct_op", "sepa_ct_id", "sepa_db", "sepa_country", "sepa_ep",
  "sepa_ci", "sepa_batch_id", "latitude", "longitude", "zoom_level"];

function pickFields(source, fields) {
  const picked = {};
  for (const field of fields) {
    if (source[field] !== undefined) picked[field] = source[field];
  }
  return picked;
}

const splitFieldProperties = {
  type: { type: "string", enum: ["withdrawal", "deposit", "transfer"] },
  date: { type: "string", description: "YYYY-MM-DD or full timestamp." },
  amount: { type: "string" },
  description: { type: "string" },
  source_id: { type: "string" },
  source_name: { type: "string" },
  destination_id: { type: "string" },
  destination_name: { type: "string" },
  category_id: { type: "string" },
  category_name: { type: "string", description: "Category name to assign to the transaction." },
  budget_id: { type: "string" },
  budget_name: { type: "string" },
  bill_id: { type: "string" },
  bill_name: { type: "string" },
  tags: { type: "array", items: { type: "string" } },
  notes: { type: "string" },
  foreign_amount: { type: "string" },
  currency_id: { type: "string" },
  currency_code: { type: "string" },
  foreign_currency_id: { type: "string" },
  foreign_currency_code: { type: "string" },
  reconciled: { type: "boolean" },
  order: { type: "number" },
  piggy_bank_id: { type: "string" },
  piggy_bank_name: { type: "string" },
  internal_reference: { type: "string" },
  external_id: { type: "string" },
  external_url: { type: "string" },
  process_date: { type: "string" },
  interest_date: { type: "string" },
  book_date: { type: "string" },
  payment_date: { type: "string" },
  invoice_date: { type: "string" }
};

const transactionsTools = [
  {
    name: "list_transactions",
    description: "List recent transactions.",
    inputSchema: { type: "object", properties: { limit: { type: "number", default: 10 } } },
    handler: async (args) => (await apiClient.get("/transactions", { params: { limit: args.limit || 10 } })).data
  },
  {
    name: "get_transaction",
    description: "Get a single transaction by ID.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => (await apiClient.get(`/transactions/${args.id}`)).data
  },
  {
    name: "create_transaction",
    description: "Create a simple withdrawal, deposit, or transfer. Type defaults to withdrawal. Returns the new transaction ID.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["withdrawal", "deposit", "transfer"], description: "Defaults to withdrawal." },
        amount: { type: "string" },
        description: { type: "string" },
        source_name: { type: "string" },
        destination_name: { type: "string" },
        category_name: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
        date: { type: "string", description: "YYYY-MM-DD format. Defaults to today." }
      },
      required: ["amount", "description", "source_name", "destination_name"]
    },
    handler: async (args) => {
      const today = new Date().toISOString().split('T')[0];
      const payload = {
        error_if_duplicate_hash: false,
        transactions: [{ type: "withdrawal", ...args, date: args.date || today }]
      };
      const response = await apiClient.post("/transactions", payload);
      const result = createdResult(response.data, "Transaction created successfully.");
      const splits = response.data?.data?.attributes?.transactions || [];
      result.transaction_journal_ids = splits.map(s => s.transaction_journal_id).filter(id => id !== undefined);
      return result;
    }
  },
  {
    name: "create_split_transaction",
    description: "Create a single transaction divided into multiple splits (e.g., one receipt with different categories). Returns the new transaction ID and split journal IDs.",
    inputSchema: {
      type: "object",
      properties: {
        group_title: { type: "string", description: "Optional title for the transaction group." },
        splits: {
          type: "array",
          items: {
            type: "object",
            properties: {
              type: { type: "string", enum: ["withdrawal", "deposit", "transfer"] },
              amount: { type: "string" },
              description: { type: "string" },
              source_name: { type: "string" },
              destination_name: { type: "string" },
              category_name: { type: "string" },
              tags: { type: "array", items: { type: "string" } }
            },
            required: ["type", "amount", "description", "source_name", "destination_name"]
          }
        }
      },
      required: ["splits"]
    },
    handler: async (args) => {
      const payload = {
        group_title: args.group_title,
        transactions: args.splits.map(s => ({ ...s, date: s.date || new Date().toISOString().split('T')[0] }))
      };
      const response = await apiClient.post("/transactions", payload);
      const result = createdResult(response.data, "Split transaction created successfully.");
      const splits = response.data?.data?.attributes?.transactions || [];
      result.transaction_journal_ids = splits.map(s => s.transaction_journal_id).filter(id => id !== undefined);
      return result;
    }
  },
  {
    name: "update_transaction",
    description: "Update an existing transaction safely. Fetches the transaction first, then submits every split back with its transaction_journal_id so untouched splits are preserved (Firefly deletes splits that are not submitted). " +
      "Pass transaction_journal_id to change one specific split (see get_transaction for the IDs). Without it, classification fields (description, category, budget, bill, tags, notes) apply to all splits, " +
      "while split-specific fields (amount, date, source/destination, type) require a transaction_journal_id on multi-split transactions. " +
      "For full control, pass a transactions array of per-split updates, each with its transaction_journal_id.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Transaction (group) ID." },
        transaction_journal_id: { type: "string", description: "Target one specific split. Required for split-specific changes on multi-split transactions." },
        group_title: { type: ["string", "null"], description: "New group title, or null to clear it. Omit to keep the current title." },
        apply_rules: { type: "boolean", description: "Re-apply Firefly automation rules after the update." },
        fire_webhooks: { type: "boolean", description: "Fire webhooks after the update." },
        ...splitFieldProperties,
        transactions: {
          type: "array",
          description: "Per-split updates. Each entry must include transaction_journal_id; splits not listed are preserved unchanged.",
          items: {
            type: "object",
            properties: { transaction_journal_id: { type: "string" }, ...splitFieldProperties },
            required: ["transaction_journal_id"]
          }
        }
      },
      required: ["id"]
    },
    handler: async (args) => {
      const { id } = args;
      if (!id) throw new Error("update_transaction requires the transaction id.");

      // 1. Fetch the current transaction group. Firefly deletes any split
      //    that is not submitted back, so we need every journal ID.
      const current = (await apiClient.get(`/transactions/${id}`)).data;
      const attributes = current?.data?.attributes;
      const splits = attributes?.transactions;
      if (!Array.isArray(splits) || splits.length === 0) {
        throw new Error(`Transaction ${id} has no splits to update (unexpected GET /transactions/${id} response).`);
      }
      for (const split of splits) {
        if (split.transaction_journal_id === undefined || split.transaction_journal_id === null) {
          throw new Error(
            `Transaction ${id} returned a split without a transaction_journal_id; refusing to update because Firefly would delete unsubmitted splits.`
          );
        }
      }
      const journalIds = splits.map(s => String(s.transaction_journal_id));

      // 2. Collect per-split changes.
      const updates = new Map(); // journalId (string) -> fields
      const addUpdate = (journalId, fields) => {
        const key = String(journalId);
        if (!journalIds.includes(key)) {
          throw new Error(
            `transaction_journal_id ${journalId} does not belong to transaction ${id}. Known journal IDs: ${journalIds.join(", ")}.`
          );
        }
        updates.set(key, { ...(updates.get(key) || {}), ...fields });
      };

      // Flat fields (simple path).
      const flatFields = pickFields(args, SPLIT_UPDATE_FIELDS);
      if (Object.keys(flatFields).length > 0) {
        if (args.transaction_journal_id !== undefined && args.transaction_journal_id !== null) {
          addUpdate(args.transaction_journal_id, flatFields);
        } else if (splits.length === 1) {
          addUpdate(journalIds[0], flatFields);
        } else {
          const specific = SPLIT_SPECIFIC_FIELDS.filter(f => flatFields[f] !== undefined);
          if (specific.length > 0) {
            throw new Error(
              `Transaction ${id} has ${splits.length} splits, so split-specific fields (${specific.join(", ")}) need a transaction_journal_id to say which split to change. ` +
              `Known journal IDs: ${journalIds.join(", ")} (see get_transaction). Classification fields (description, category, budget, bill, tags, notes) can be applied to all splits without one.`
            );
          }
          for (const journalId of journalIds) addUpdate(journalId, flatFields);
        }
      }

      // Explicit per-split updates (advanced path) override flat fields.
      if (Array.isArray(args.transactions)) {
        for (const entry of args.transactions) {
          if (!entry || entry.transaction_journal_id === undefined || entry.transaction_journal_id === null) {
            throw new Error("Every entry in transactions must include its transaction_journal_id; submitting a split without one would create a new split and delete the old one.");
          }
          addUpdate(entry.transaction_journal_id, pickFields(entry, SPLIT_UPDATE_FIELDS));
        }
      }

      const hasGroupChange = args.group_title !== undefined;
      if (updates.size === 0 && !hasGroupChange && args.apply_rules === undefined && args.fire_webhooks === undefined) {
        throw new Error("update_transaction: no changes provided. Pass at least one field to change (e.g. description, category_name, tags, amount with transaction_journal_id), a group_title, or a transactions array.");
      }

      // 3. Build the envelope. Untouched splits are submitted with only
      //    their journal ID, which Firefly treats as "leave unchanged" —
      //    every other field (including ones this server does not know
      //    about) is preserved server-side. Targeted splits carry only the
      //    caller's changed fields, for the same reason.
      const envelope = {
        transactions: splits.map(split => ({
          transaction_journal_id: split.transaction_journal_id,
          ...(updates.get(String(split.transaction_journal_id)) || {})
        }))
      };
      if (hasGroupChange) {
        envelope.group_title = args.group_title;
      } else if (attributes.group_title !== undefined) {
        // Resend the current title so an omitted field can never clear it.
        envelope.group_title = attributes.group_title;
      }
      if (args.apply_rules !== undefined) envelope.apply_rules = args.apply_rules;
      if (args.fire_webhooks !== undefined) envelope.fire_webhooks = args.fire_webhooks;

      return (await apiClient.put(`/transactions/${id}`, envelope)).data;
    }
  },
  {
    name: "delete_transaction",
    description: "Permanently delete a transaction.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      await apiClient.delete(`/transactions/${args.id}`);
      return { message: "Transaction deleted successfully." };
    }
  },
  {
    name: "search_transactions",
    description: "Search for transactions.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" }, limit: { type: "number", default: 10 } },
      required: ["query"]
    },
    handler: async (args) => (await apiClient.get("/search/transactions", { params: { query: args.query, limit: args.limit || 10 } })).data
  }
];

module.exports = transactionsTools;
