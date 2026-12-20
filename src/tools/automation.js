const { apiClient } = require("../config.js");
const { createdResult } = require("../util.js");

// Firefly III >= 6.4.0 webhook values (see GET /configuration/webhook.triggers
// etc. on a live instance; enums verified against the Firefly III docs and
// the v6.5.5 OpenAPI spec).
const WEBHOOK_TRIGGERS = [
  "ANY",
  "STORE_TRANSACTION", "UPDATE_TRANSACTION", "DESTROY_TRANSACTION",
  "STORE_BUDGET", "UPDATE_BUDGET", "DESTROY_BUDGET", "STORE_UPDATE_BUDGET_LIMIT"
];
const WEBHOOK_RESPONSES = ["TRANSACTIONS", "ACCOUNTS", "BUDGET", "RELEVANT", "NONE"];
const WEBHOOK_DELIVERIES = ["JSON"];

// Pre-6.4.0 singular values looked like "TRIGGER_STORE_TRANSACTION" and
// "RESPONSE_TRANSACTIONS". Normalize them to the current enum values.
function normalizeEnumValue(value, prefix) {
  if (typeof value !== "string") return value;
  const upper = value.trim().toUpperCase();
  return upper.startsWith(prefix) ? upper.slice(prefix.length) : upper;
}

function normalizeEnumArray(values, allowed, prefix, fieldName) {
  if (values === undefined || values === null) return undefined;
  const list = (Array.isArray(values) ? values : [values]).map(v => normalizeEnumValue(v, prefix));
  for (const value of list) {
    if (!allowed.includes(value)) {
      throw new Error(`Invalid ${fieldName} value "${value}". Allowed values: ${allowed.join(", ")}.`);
    }
  }
  return list;
}

// Builds the Firefly >= 6.4.0 webhook body from modern array fields or the
// legacy singular fields (trigger/response/delivery).
function buildWebhookBody(args, { forUpdate = false } = {}) {
  const body = {};
  if (args.title !== undefined) body.title = args.title;
  if (args.url !== undefined) body.url = args.url;
  if (args.active !== undefined) body.active = args.active;

  const triggers = normalizeEnumArray(
    args.triggers !== undefined ? args.triggers : args.trigger,
    WEBHOOK_TRIGGERS, "TRIGGER_", "triggers"
  );
  if (triggers !== undefined) body.triggers = triggers;

  const responses = normalizeEnumArray(
    args.responses !== undefined ? args.responses : args.response,
    WEBHOOK_RESPONSES, "RESPONSE_", "responses"
  );
  if (responses !== undefined) {
    body.responses = responses;
  } else if (!forUpdate) {
    // RELEVANT is valid for every trigger combination, including ANY and
    // mixed transaction+budget trigger sets (which forbid the specific
    // responses), so it is the safe default.
    body.responses = ["RELEVANT"];
  }

  const deliveries = normalizeEnumArray(
    args.deliveries !== undefined ? args.deliveries : args.delivery,
    WEBHOOK_DELIVERIES, "", "deliveries"
  );
  if (deliveries !== undefined) {
    body.deliveries = deliveries;
  } else if (!forUpdate) {
    body.deliveries = ["JSON"];
  }

  if (!forUpdate && body.active === undefined) body.active = true;
  if (forUpdate && args.secret !== undefined) body.secret = args.secret;
  return body;
}

const webhookFieldProperties = {
  title: { type: "string", description: "Unique webhook title." },
  url: { type: "string", description: "HTTPS URL that receives the webhook payload." },
  active: { type: "boolean", description: "Whether the webhook is active. Defaults to true on create." },
  triggers: {
    type: "array",
    items: { type: "string", enum: WEBHOOK_TRIGGERS },
    description: "Events that fire the webhook. A webhook may have multiple triggers."
  },
  responses: {
    type: "array",
    items: { type: "string", enum: WEBHOOK_RESPONSES },
    description: "Payload to send. Defaults to RELEVANT, which is required for ANY and for mixed transaction+budget trigger sets."
  },
  deliveries: {
    type: "array",
    items: { type: "string", enum: WEBHOOK_DELIVERIES },
    description: "Delivery formats. JSON is currently the only option and the default."
  },
  trigger: { type: "string", description: "Legacy singular trigger (pre-6.4.0 style). Mapped to triggers: [trigger]. Prefer triggers." },
  response: { type: "string", description: "Legacy singular response (pre-6.4.0 style). Mapped to responses: [response]. Prefer responses." },
  delivery: { type: "string", description: "Legacy singular delivery (pre-6.4.0 style). Mapped to deliveries: [delivery]. Prefer deliveries." }
};

const automationTools = [
  {
    name: "list_rules",
    description: "List all automation rules.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/rules")).data
  },
  {
    name: "get_rule",
    description: "Get a single rule.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => (await apiClient.get(`/rules/${args.id}`)).data
  },
  {
    name: "create_rule",
    description: "Store a new rule. Returns the new rule ID.",
    inputSchema: {
      type: "object",
      properties: { title: { type: "string" }, trigger: { type: "string" }, rule_group_id: { type: "string" } },
      required: ["title", "trigger", "rule_group_id"]
    },
    handler: async (args) => createdResult((await apiClient.post("/rules", args)).data, "Rule created successfully.")
  },
  {
    name: "update_rule",
    description: "Update a rule.",
    inputSchema: { type: "object", properties: { id: { type: "string" }, title: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      const { id, ...data } = args;
      return (await apiClient.put(`/rules/${id}`, data)).data;
    }
  },
  {
    name: "delete_rule",
    description: "Delete a rule.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      await apiClient.delete(`/rules/${args.id}`);
      return { message: "Rule deleted successfully." };
    }
  },
  {
    name: "list_rule_groups",
    description: "List all rule groups.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/rule-groups")).data
  },
  {
    name: "get_rule_group",
    description: "Get a single rule group.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => (await apiClient.get(`/rule-groups/${args.id}`)).data
  },
  {
    name: "trigger_rule_group",
    description: "Manually run rule group.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      await apiClient.post(`/rule-groups/${args.id}/trigger`);
      return { message: "Rule group triggered successfully." };
    }
  },
  {
    name: "list_webhooks",
    description: "List webhooks.",
    inputSchema: { type: "object", properties: {} },
    handler: async () => (await apiClient.get("/webhooks")).data
  },
  {
    name: "get_webhook",
    description: "Get a single webhook by ID.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => (await apiClient.get(`/webhooks/${args.id}`)).data
  },
  {
    name: "create_webhook",
    description: "Create a webhook (Firefly III >= 6.4.0 array shape). Firefly generates the webhook secret; it is included in the returned data. Returns the new webhook ID. Note: webhooks must be enabled in Firefly settings (/settings/configuration) to fire.",
    inputSchema: {
      type: "object",
      properties: webhookFieldProperties,
      required: ["title", "url"]
    },
    handler: async (args) => {
      const body = buildWebhookBody(args);
      if (!body.triggers || body.triggers.length === 0) {
        throw new Error(`create_webhook requires at least one trigger. Allowed values: ${WEBHOOK_TRIGGERS.join(", ")}.`);
      }
      return createdResult((await apiClient.post("/webhooks", body)).data, "Webhook created successfully.");
    }
  },
  {
    name: "update_webhook",
    description: "Update an existing webhook. Only the fields you pass are changed. Firefly generates webhook secrets itself; pass secret only to hint that it should be reset. Returns the updated webhook.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        ...webhookFieldProperties,
        secret: { type: "string", description: "Optional 24-character secret hint. Firefly generates secrets itself; omit to keep the current secret." }
      },
      required: ["id"]
    },
    handler: async (args) => {
      const { id, ...rest } = args;
      const body = buildWebhookBody(rest, { forUpdate: true });
      if (Object.keys(body).length === 0) {
        throw new Error("update_webhook: no changes provided. Pass at least one of title, url, active, triggers, responses, deliveries.");
      }
      return (await apiClient.put(`/webhooks/${id}`, body)).data;
    }
  },
  {
    name: "delete_webhook",
    description: "Delete a webhook.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    handler: async (args) => {
      await apiClient.delete(`/webhooks/${args.id}`);
      return { message: "Webhook deleted successfully." };
    }
  }
];

module.exports = automationTools;
