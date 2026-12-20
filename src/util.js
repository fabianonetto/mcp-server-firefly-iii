// Shared helpers for tool handlers.

// Wraps a Firefly create response so callers always get the new resource ID
// at the top level (for chaining: attach, link, update) while keeping the
// full API payload under `data` for backward compatibility.
function createdResult(responseData, message) {
  const data = responseData && typeof responseData === "object" ? responseData.data : undefined;
  const result = { message, id: data && data.id !== undefined ? data.id : null };
  if (data !== undefined) result.data = data;
  return result;
}

module.exports = { createdResult };
