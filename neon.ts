import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  // Declare your Neon services here
  auth: false,
  // Branch policy: per-branch tuning
  branch: (branch) => {
    if (branch.isDefault) {
      // Default branch (production): no overrides, uses project defaults
      return {};
    }
    if (branch.name === "dev") {
      // Long-lived test/dev branch: never expires
      return {};
    }
    if (!branch.exists) {
      // Any other new branch (ephemeral experiments): auto-expire
      // Run `neon checkout <name>` to create a new branch with these settings
      return { ttl: "7d" };
    }
    // Existing branch: no changes
    return {};
  },
});
