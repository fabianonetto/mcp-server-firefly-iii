const { apiClient } = require("../config.js");
const { createdResult } = require("../util.js");

const systemTools = [
  {
    name: "list_currencies",
    description: "List all currencies.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/currencies")).data
  },
  {
    name: "get_currency",
    description: "Get a single currency by code.",
    inputSchema: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
    handler: async (args) => (await apiClient.get(`/currencies/${args.code}`)).data
  },
  {
    name: "create_currency",
    description: "Store a new currency. Returns the new currency ID.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        code: { type: "string" },
        symbol: { type: "string" },
        decimal_places: { type: "number" }
      },
      required: ["name", "code", "symbol"]
    },
    handler: async (args) => createdResult((await apiClient.post("/currencies", args)).data, "Currency created successfully.")
  },
  {
    name: "update_currency",
    description: "Update an existing currency.",
    inputSchema: {
      type: "object",
      properties: {
        code: { type: "string" },
        enabled: { type: "boolean" }
      },
      required: ["code"]
    },
    handler: async (args) => {
      const { code, ...data } = args;
      return (await apiClient.put(`/currencies/${code}`, data)).data;
    }
  },
  {
    name: "delete_currency",
    description: "Delete a currency.",
    inputSchema: { type: "object", properties: { code: { type: "string" } }, required: ["code"] },
    handler: async (args) => {
      await apiClient.delete(`/currencies/${args.code}`);
      return { message: "Currency deleted successfully." };
    }
  },
  {
    name: "list_preferences",
    description: "List all user preferences.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/preferences")).data
  },
  {
    name: "get_preference",
    description: "Get a specific preference.",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
    handler: async (args) => (await apiClient.get(`/preferences/${args.name}`)).data
  },
  {
    name: "update_preference",
    description: "Update a specific preference. Pass the new value as data (value is accepted as an alias).",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        data: { type: "string", description: "New preference value." },
        value: { type: "string", description: "Alias for data." }
      },
      required: ["name"]
    },
    handler: async (args) => {
      const data = args.data ?? args.value;
      if (data === undefined) throw new Error("update_preference requires a value: pass data (or its alias value).");
      return (await apiClient.put(`/preferences/${args.name}`, { data })).data;
    }
  }
];

module.exports = systemTools;
