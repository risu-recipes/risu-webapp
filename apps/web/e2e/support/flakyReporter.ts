import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { appendFileSync } from "node:fs";
import process from "node:process";

/**
 * Lists the tests that failed and then passed on a retry. Playwright's own summary only counts them, and a green
 * run hides them; here they show up as a warning annotation and in the job summary of GitHub Actions.
 */
export default class FlakyReporter implements Reporter {
  private flaky = new Set<string>();

  onTestEnd(test: TestCase, result: TestResult): void {
    if (result.status === "passed" && result.retry > 0) {
      this.flaky.add(test.titlePath().slice(1).join(" > "));
    }
  }

  onEnd(_result: FullResult): void {
    if (this.flaky.size === 0) {
      return;
    }
    const names = [...this.flaky];
    process.stdout.write(`\nPassed only on a retry (${names.length}):\n${names.map((name) => `  - ${name}`).join("\n")}\n`);
    if (process.env.GITHUB_ACTIONS) {
      for (const name of names) {
        process.stdout.write(`::warning title=Flaky e2e test::${name} failed and passed on a retry\n`);
      }
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Flaky e2e tests (passed only on a retry)\n\n${names.map((name) => `- ${name}`).join("\n")}\n`);
    }
  }

  printsToStdio(): boolean {
    return false;
  }
}
