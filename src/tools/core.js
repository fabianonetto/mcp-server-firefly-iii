const { apiClient } = require("../config.js");
const { extractVersion, assessVersion, RECOMMENDED_MIN_VERSION } = require("../version.js");

const coreTools = [
  {
    name: "get_about",
    description: `Get system information from Firefly III, including its version. The response adds a version_check field: this server recommends Firefly III >= ${RECOMMENDED_MIN_VERSION}.`,
    inputSchema: { type: "object", properties: {} },
    handler: async () => {
      const data = (await apiClient.get("/about")).data;
      const assessment = assessVersion(extractVersion(data));
      return {
        ...data,
        version_check: {
          detected_version: assessment.version,
          recommended_minimum: RECOMMENDED_MIN_VERSION,
          level: assessment.level,
          warnings: assessment.warnings
        }
      };
    }
  }
];

module.exports = coreTools;
