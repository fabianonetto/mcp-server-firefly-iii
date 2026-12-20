// Firefly III version awareness.
//
// The server targets the Firefly III v1 API. Two upstream milestones matter:
// - v6.6.0 invalidated all OAuth tokens/clients, so older tokens stop working.
// - v6.7.18 fixed a rule-engine issue that could lead to system access, so it
//   is the recommended security floor.
// The startup check warns (never blocks) when the connected instance is below
// those floors or its version cannot be determined.

const TOKEN_ERA_VERSION = "6.6.0";
const RECOMMENDED_MIN_VERSION = "6.7.18";

// Parses "6.7.22", "v6.7.22", "6.7.22-beta" etc. into [major, minor, patch].
// Returns null when the value does not look like a version.
function parseVersion(value) {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^v?(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3] || 0)];
}

// Returns -1, 0 or 1. Accepts version strings or parsed arrays.
function compareVersions(a, b) {
  const pa = Array.isArray(a) ? a : parseVersion(a);
  const pb = Array.isArray(b) ? b : parseVersion(b);
  if (!pa || !pb) return null;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

// Extracts the Firefly version string from a GET /about response body.
function extractVersion(aboutData) {
  if (!aboutData || typeof aboutData !== "object") return null;
  const candidates = [aboutData.data && aboutData.data.version, aboutData.version];
  for (const candidate of candidates) {
    if (typeof candidate === "string" && parseVersion(candidate)) return candidate;
  }
  return null;
}

// Assesses a version string (or null) against the known floors.
// Returns { version, level: "ok" | "warn" | "unknown", warnings: [string] }.
function assessVersion(version) {
  const parsed = parseVersion(version);
  if (!parsed) {
    return {
      version: version || null,
      level: "unknown",
      warnings: [
        `Could not determine the Firefly III version from GET /about. This server recommends Firefly III >= ${RECOMMENDED_MIN_VERSION}.`
      ]
    };
  }
  const warnings = [];
  if (compareVersions(parsed, TOKEN_ERA_VERSION) < 0) {
    warnings.push(
      `Firefly III ${version} predates v${TOKEN_ERA_VERSION}, which invalidated all OAuth tokens and clients. ` +
      `Tokens created on this version will stop working after upgrading past v${TOKEN_ERA_VERSION}; ` +
      `also, current webhook and transaction APIs may differ. Upgrading to >= ${RECOMMENDED_MIN_VERSION} is strongly recommended.`
    );
  } else if (compareVersions(parsed, RECOMMENDED_MIN_VERSION) < 0) {
    warnings.push(
      `Firefly III ${version} is below the recommended minimum v${RECOMMENDED_MIN_VERSION} ` +
      `(rule-engine security fix). Upgrading is recommended.`
    );
  }
  return { version, level: warnings.length ? "warn" : "ok", warnings };
}

// Startup check: asks Firefly for its version and logs the outcome.
// Never throws and never blocks startup on failure.
async function checkFireflyVersion(apiClient, log = console.error) {
  try {
    const response = await apiClient.get("/about");
    const version = extractVersion(response.data);
    const assessment = assessVersion(version);
    if (assessment.level === "ok") {
      log(`Connected to Firefly III ${version}.`);
    } else {
      for (const warning of assessment.warnings) log(`WARNING: ${warning}`);
    }
    return assessment;
  } catch (error) {
    log(`WARNING: could not check the Firefly III version (${error.message}). Continuing startup.`);
    return { version: null, level: "unknown", warnings: [] };
  }
}

module.exports = {
  TOKEN_ERA_VERSION,
  RECOMMENDED_MIN_VERSION,
  parseVersion,
  compareVersions,
  extractVersion,
  assessVersion,
  checkFireflyVersion
};
