/// <reference types="node" />
// Vitest global setup: reads specs/ once and hands the decision tables to
// tests, whatever their environment. In a test:
//   const rows = inject("specTables")["INV-002"];
import type { TestProject } from "vitest/node";
import { decisionTable, readSpecs } from "./lib.ts";
import type { DecisionRow } from "./lib.ts";

declare module "vitest" {
  export interface ProvidedContext {
    specTables: Record<string, Array<DecisionRow>>;
  }
}

export default function setup(project: TestProject) {
  const requirements = readSpecs();
  const tables: Record<string, Array<DecisionRow>> = {};
  for (const requirement of requirements) {
    if (requirement.body.split("\n").some((l) => l.trim().startsWith("|"))) {
      tables[requirement.id] = decisionTable(requirements, requirement.id);
    }
  }
  project.provide("specTables", tables);
}
