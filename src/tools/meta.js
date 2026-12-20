const { apiClient } = require("../config.js");
const { createdResult } = require("../util.js");

const metaTools = [
  {
    name: "list_categories",
    description: "List all categories.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/categories")).data
  },
  {
    name: "create_category",
    description: "Create a new category. Returns the new category ID.",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
    handler: async (args) => createdResult((await apiClient.post("/categories", args)).data, "Category created successfully.")
  },
  {
    name: "list_tags",
    description: "List all tags.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/tags")).data
  },
  {
    name: "create_tag",
    description: "Create a new tag. Returns the new tag ID.",
    inputSchema: { type: "object", properties: { tag: { type: "string" } }, required: ["tag"] },
    handler: async (args) => createdResult((await apiClient.post("/tags", args)).data, "Tag created successfully.")
  }
];

module.exports = metaTools;
