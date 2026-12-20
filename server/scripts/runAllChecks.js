// Runs every check script one after the other and prints a summary.
// Run with: npm test   (about 2 minutes; needs the database, not an AI key)
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const CHECKS = ['dbCheck', 'authCheck', 'passwordCheck', 'profileCheck', 'accountCheck', 'docsCheck', 'pdfCheck', 'chunkCheck', 'aiCheck', 'geminiCheck', 'chatCheck', 'ragCheck', 'sessionCheck', 'toolsCheck', 'agentCheck', 'dashboardCheck', 'releaseCheck'];

let failed = 0;
for (const name of CHECKS) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, `${name}.js`)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const passes = stdout.match(/^PASS/gm)?.length ?? 0;
  console.log(`${status === 0 ? 'PASS' : 'FAIL'}  ${name} (${passes} checks)`);
  if (status !== 0) {
    failed += 1;
    const problems = stdout.match(/^FAIL.*$/gm);
    console.log(problems ? problems.map((line) => `      ${line}`).join('\n') : stderr.trim());
  }
}
console.log(failed === 0 ? '\nEverything passed.' : `\n${failed} script(s) failed.`);
process.exit(failed === 0 ? 0 : 1);
