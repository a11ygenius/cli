# A11yGenius CLI

Check a local project for common accessibility issues with Node.js 22 or later.

```sh
npx -y @a11ygenius/cli audit ./src
npx -y @a11ygenius/cli audit ./src --format json --fail-on serious
```

Source checks are free, run offline after installation and never execute your project. They cover HTML, JSX, TSX, Vue, Svelte and Astro. Generated, hidden and public directories are skipped during traversal. Select a directory explicitly to scan it. Review suggestions need a rendered page and do not block the check.

## Scan a rendered page

Set `A11YGENIUS_API_KEY` in your private environment. Hosted scans need an eligible [A11yGenius](https://a11ygenius.com) plan and use audit quota. Only scan pages you have permission to test.

```sh
npx -y @a11ygenius/cli audit https://example.com
npx -y @a11ygenius/cli audit http://localhost:3000 --upload-snapshot
```

For localhost, install Chrome or Edge. The upload flag sends the rendered HTML, styles, source locations and URL to A11yGenius. Use test data and remove sensitive content first.

## Use in automation

Choose `--fail-on critical`, `serious`, `moderate`, `minor`, or `none` (default). The threshold includes more severe issues. Exit 0 means the configured check completed without a blocking finding, 1 means findings met the threshold, and 2 means an error or incomplete scan. Automated checks cover only part of WCAG. Test keyboard navigation and screen reader behavior as well.
