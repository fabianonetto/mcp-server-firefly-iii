const { apiClient } = require("../config.js");
const { createdResult } = require("../util.js");

const billsTools = [
  {
    name: "list_bills",
    description: "List all bills.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/bills")).data
  },
  {
    name: "create_bill",
    description: "Create a new bill. Returns the new bill ID.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        amount_min: { type: "string" },
        amount_max: { type: "string" },
        date: { type: "string" },
        repeat_freq: { type: "string" }
      },
      required: ["name", "amount_min", "amount_max", "date", "repeat_freq"]
    },
    handler: async (args) => createdResult((await apiClient.post("/bills", args)).data, "Bill created successfully.")
  },
  {
    name: "delete_bill",
    description: "Delete a bill.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      await apiClient.delete(`/bills/${args.id}`);
      return { message: "Bill deleted successfully." };
    }
  },
  {
    name: "list_piggy_banks",
    description: "List all piggy banks.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/piggy-banks")).data
  },
  {
    name: "create_piggy_bank",
    description: "Create a new piggy bank. Returns the new piggy bank ID.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        target_amount: { type: "string" },
        account_id: { type: "string" }
      },
      required: ["name", "target_amount", "account_id"]
    },
    handler: async (args) => createdResult((await apiClient.post("/piggy-banks", args)).data, "Piggy bank created successfully.")
  },
  {
    name: "update_piggy_bank",
    description: "Add or remove money from a piggy bank goal. Use action \"remove\" to take money out (sent as a negative amount, which is how Firefly records removals).",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        amount: { type: "string" },
        action: { type: "string", enum: ["add", "remove"], description: "Defaults to add. \"remove\" sends a negative amount." }
      },
      required: ["id", "amount"]
    },
    handler: async (args) => {
      const amount = args.action === "remove" && !String(args.amount).startsWith("-")
        ? `-${args.amount}`
        : args.amount;
      const body = args.action ? { amount, action: args.action } : { amount };
      const response = await apiClient.post(`/piggy-banks/${args.id}/events`, body);
      const result = { message: "Piggy bank updated successfully.", id: args.id };
      if (response.data?.data !== undefined) result.data = response.data.data;
      return result;
    }
  },
  {
    name: "delete_piggy_bank",
    description: "Delete a piggy bank.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      await apiClient.delete(`/piggy-banks/${args.id}`);
      return { message: "Piggy bank deleted successfully." };
    }
  }
];

module.exports = billsTools;
