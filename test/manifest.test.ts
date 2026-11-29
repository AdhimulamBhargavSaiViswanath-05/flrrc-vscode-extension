import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

test("package manifest has one dependencies key and pins the Gradio client", () => {
  const manifestPath = resolve(__dirname, "../../package.json");
  const manifestText = readFileSync(manifestPath, "utf8");
  const dependencyKeys = manifestText.match(/^\s*"dependencies"\s*:/gm) ?? [];
  const manifest = JSON.parse(manifestText) as {
    dependencies?: Record<string, string>;
    displayName?: string;
    description?: string;
    version?: string;
    activationEvents?: string[];
    contributes?: {
      commands?: Array<{ command: string; title: string }>;
    };
  };
  const lock = JSON.parse(
    readFileSync(resolve(__dirname, "../../package-lock.json"), "utf8")
  ) as {
    packages?: {
      "": {
        dependencies?: Record<string, string>;
      };
    };
  };

  assert.equal(dependencyKeys.length, 1);
  assert.equal(manifest.dependencies?.["@gradio/client"], "2.8.0");
  assert.equal(lock.packages?.[""]?.dependencies?.["@gradio/client"], "2.8.0");
  assert.equal(manifest.displayName, "FLRRC Engine");
  assert.equal(manifest.version, "0.1.0");
  assert.match(manifest.description ?? "", /decision-support assistant/);
  assert.ok(manifest.activationEvents?.includes("onCommand:flrrcEngine.showIntroduction"));
  assert.ok(
    manifest.contributes?.commands?.some(
      command =>
        command.command === "flrrcEngine.showIntroduction" &&
        command.title === "FLRRC Engine: Show Introduction"
    )
  );
});
