#!/usr/bin/env node
import { runAllTests } from './engine.test.js';
import { runTrainingTests } from './training.test.js';

const results = [...runAllTests(), ...runTrainingTests()];
let failed = 0;

for (const r of results) {
  if (r.pass) {
    console.log(`PASS: ${r.name}`);
  } else {
    failed++;
    console.error(`FAIL: ${r.name} — ${r.error}`);
  }
}

console.log(`\nSummary: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
