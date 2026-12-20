// Structured Firefly III API error formatting.
//
// Firefly returns JSON:API-style errors ({ message, errors: { field: [msgs] } }).
// Raw axios errors flatten that into an unhelpful string, so every call path
// (MCP tool calls and the REST bridge) formats errors through here instead.

const TOKEN_HINT =
  "Hint: Firefly III v6.6.0 invalidated all OAuth tokens and clients. If you upgraded Firefly III recently, " +
  "regenerate your Personal Access Token (Profile -> OAuth -> Personal Access Tokens) and update FIREFLY_TOKEN.";

const HINTS = {
  401: TOKEN_HINT,
  403: "Hint: this action may require an owner/admin token (for example, currency updates are owner-only since Firefly III v6.7.0).",
  410: "Hint: 410 Gone usually means a Firefly automation rule deleted the transaction you tried to act on.",
  422: "Hint: Firefly rejected the request as invalid; see the validation details above and adjust the fields."
};

function flattenValidationErrors(errors) {
  if (!errors || typeof errors !== "object") return null;
  const lines = [];
  for (const [field, messages] of Object.entries(errors)) {
    const list = Array.isArray(messages) ? messages : [messages];
    for (const message of list) lines.push(`${field}: ${message}`);
  }
  return lines.length ? lines : null;
}

// Returns a structured, JSON-friendly description of an error thrown by a
// tool handler (axios errors, plain Errors, anything else).
function describeError(error) {
  const response = error && error.response;
  const status = response && typeof response.status === "number" ? response.status : null;
  const data = response ? response.data : null;

  let message = null;
  if (data && typeof data === "object" && typeof data.message === "string" && data.message) {
    message = data.message;
  } else if (typeof data === "string" && data.trim()) {
    message = data.trim();
  } else if (error && error.message) {
    message = error.message;
  } else {
    message = "Unknown error";
  }

  const details = data && typeof data === "object" ? flattenValidationErrors(data.errors) : null;

  let hint = status ? HINTS[status] || null : null;
  if (!status && error && (error.code === "ECONNREFUSED" || error.code === "ENOTFOUND" || error.code === "ETIMEDOUT" || error.code === "ECONNABORTED")) {
    hint = "Hint: could not reach Firefly III. Check that FIREFLY_URL is correct and the instance is running.";
  }

  const described = { error: true, status, message };
  if (details) described.details = details;
  if (hint) described.hint = hint;
  return described;
}

// Human/LLM-readable single-string form used in MCP isError responses.
function formatErrorText(error) {
  const described = describeError(error);
  const parts = [];
  parts.push(described.status ? `Firefly III API error ${described.status}: ${described.message}` : described.message);
  if (described.details) parts.push(`Validation details:\n- ${described.details.join("\n- ")}`);
  if (described.hint) parts.push(described.hint);
  return parts.join("\n");
}

module.exports = { describeError, formatErrorText, flattenValidationErrors, TOKEN_HINT };
