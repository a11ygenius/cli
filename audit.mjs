#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { scanFiles } from '@a11ygenius/mcp/dist/static-scan.js';
import { captureComplete } from '@a11ygenius/mcp/dist/verification.js';
import * as api from '@a11ygenius/mcp/dist/api.js';

const usage = 'a11ygenius audit [file|directory|URL] [--format text|json] [--fail-on critical|serious|moderate|minor|none] [--upload-snapshot]';
const levels = ['critical', 'serious', 'moderate', 'minor'];
async function audit(target, upload) {
  if (!/^https?:\/\//i.test(target)) {
    const path = resolve(target);
    const info = await lstat(path);
    if (!info.isDirectory() && !info.isFile()) throw Error('Choose a regular file or directory.');
    const report = info.isDirectory() ? await scanFiles(path) : await scanFiles(process.cwd(), [path]);
    if (!report.filesScanned) throw Error('No supported source files were scanned.');
    const {findings, ...details} = report;
    return {mode: 'source', ...details, incomplete: report.truncated || report.skipped.length > 0,
      findings: findings.map(({snippet, ...finding}) => finding)};
  }
  const url = new URL(target);
  if (url.username || url.password) throw Error('Remove credentials from the URL.');
  const local = /^(localhost|127(?:\.\d+){3}|\[::1\])$/.test(url.hostname.replace(/\.+$/, ''));
  if (local && !upload) throw Error('Local audits send rendered HTML to A11yGenius. Review the data and pass --upload-snapshot to consent.');
  if (!process.env.A11YGENIUS_API_KEY) throw Error('Set A11YGENIUS_API_KEY for URL audits.');
  api.configure(process.env.A11YGENIUS_API_KEY);
  let report;
  if (local) {
    const { openPage } = await import('@a11ygenius/mcp/dist/capture.js');
    const { captureSnapshot } = await import('@a11ygenius/mcp/dist/snapshot.js');
    const page = await openPage({url: url.href});
    try {
      const snapshot = await captureSnapshot(page.page);
      if (!captureComplete(snapshot) || new URL(snapshot.sourceUrl).origin !== url.origin)
        throw Error('Capture was incomplete or redirected to another origin. Snapshot upload canceled.');
      const {snapshotId} = await api.uploadSnapshot(snapshot.html, snapshot.sourceUrl);
      report = await api.scanSnapshot(snapshotId);
    } finally { await page.close(); }
  } else report = await api.auditUrl(url.href);
  const findings = report.violations.map(({ruleId, impact, message, instances}) =>
    ({ruleId, severity: impact, message, instances}));
  return {mode: local ? 'snapshot' : 'url', verdict: report.verdict, rulesRun: report.rulesRun,
    incomplete: !Number.isInteger(report.rulesRun) || report.rulesRun < 1 ||
      !/^(No violations found in the applicable checks that ran|\d+ rule\(s\) failing$)/.test(report.verdict) ||
      (findings.length ? parseInt(report.verdict,10) !== findings.length : !report.verdict.startsWith('No violations')), findings};
}

async function main() {
  const {positionals, values} = parseArgs({allowPositionals: true, options: {
    format: {type:'string', default:'text'}, 'fail-on': {type:'string', default:'none'},
    'upload-snapshot': {type:'boolean'}, help: {type:'boolean', short:'h'}, version: {type:'boolean', short:'v'}
  }});
  if (values.help) return console.log(usage);
  if (values.version) return console.log('0.1.0');
  const [command,target = '.'] = positionals;
  const threshold = values['fail-on'];
  if (command !== 'audit' || positionals.length > 2 || !['text','json'].includes(values.format)
    || ![...levels,'none'].includes(threshold)) throw Error(usage);
  const result = await audit(target, values['upload-snapshot']);
  if (result.findings.some(f => !levels.includes(f.severity))) result.incomplete = true;
  const blocking = result.findings.filter(f => !f.needsLiveScan && levels.includes(f.severity)
    && levels.indexOf(f.severity) <= levels.indexOf(threshold)).length;
  if (values.format === 'json') console.log(JSON.stringify({...result, blocking}));
  else {
    console.log(result.verdict ?? ('Scanned ' + result.filesScanned + ' source files. ' + result.confirmed + ' confirmed, ' + result.suspected + ' need review.'));
    for (const f of result.findings) console.log([f.file ? f.file + ':' + f.line : '', f.severity, f.ruleId,
      f.needsLiveScan ? '(review)' : '', f.message].filter(Boolean).join(' '));
    if (result.incomplete) console.error('Incomplete scan. Check skipped files, limits or rule results.');
  }
  process.exitCode = result.incomplete ? 2 : blocking ? 1 : 0;
}
main().catch(error => { console.error('A11yGenius: ' + error.message); process.exitCode = 2; });
