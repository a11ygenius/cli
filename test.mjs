import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const run = (...args) => spawnSync(process.execPath,['audit.mjs','audit',...args],{encoding:'utf8',env:{...process.env,A11YGENIUS_API_KEY:''}});
test('source checks, thresholds and incomplete scans', t => {
  const dir = mkdtempSync(join(tmpdir(),'a11y-cli-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  assert.equal(run(dir).status,2);
  const file = join(dir,'sample.html');
  writeFileSync(file,'<img src="brand.png">');
  const output = run(dir,'--format','json','--fail-on','minor');
  assert.equal(output.status,1,output.stderr);
  const report = JSON.parse(output.stdout);
  assert.equal(report.findings[0].ruleId,'image-alt');
  assert.equal(report.findings[0].snippet,undefined);
  assert.equal(run(file).status,0);
  writeFileSync(file,'<img alt="Company" src="brand.png">');
  assert.equal(run(dir,'--fail-on','minor').status,0);
});
test('invalid options, missing key and unapproved upload',()=>{
  assert.equal(run('--fail-on','any').status,2);
  assert.match(run('http://localhost.:3000').stderr,/upload-snapshot/);
  assert.match(run('http://localhost:3000').stderr,/upload-snapshot/);
  assert.match(run('https://example.com').stderr,/API_KEY/);
});
