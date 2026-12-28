# Releasing Code Insights

## Build and validate the extension

Use Node 24 with npm, VS Code desktop, Python and Chrome or Edge. Set `CHROME_PATH` for a nonstandard browser path. Set `INSIGHTS_TEST_VSCODE` to the VS Code executable to test a specific version. The installation and playground checks use isolated profiles.

```sh
npm ci
npm run release:check
npm run verify:vsix -- --links
```

The release check runs the compiler, lint, unit tests, production build, VSIX verification, panel tests and installed-extension tests. It does not publish anything. The verifier compares the archive contents with the build, checks every catalog topic and prints the SHA-256 digest. The optional `--links` check visits the public URLs in the packaged listing.

- Run `npm run test:upgrade` with the original `code-insights-0.4.0.vsix` in the project root to exercise the update path. The legacy package is installed in a fresh profile before installing 1.0.0.
- To test the full catalog, set `INSIGHTS_PYTHON` to a Python interpreter with NumPy, pandas, Matplotlib, openpyxl, pyarrow and lxml, and `INSIGHTS_JAVA` to the Java executable from JDK 11+. Run `npm run test:examples` after reviewing catalog changes. The examples execute with your permissions.
- To retest a specific OS or VS Code version without rebuilding, use the same verified VSIX and run `npm run test:installed` followed by `npm run test:playground`. The UI test needs a desktop session. Also check Restricted Mode, interpreter selection and cancellation.

## Listing and release notes

`MARKETPLACE.md` is the public listing for `Lenex.code-insights`. The repository README links to screenshots and the developer catalog using relative paths. The listing loads the screenshots over HTTPS from a specific Git commit. These images stay out of the VSIX.

When refreshing the screenshots, review the captures from `npm run test:panel` under `.vscode-test/` and copy the approved images into `images/`. Commit them before updating the listing so you can use the full commit ID in each raw GitHub URL. After pushing, run the public link check above. Keep the listing, changelog, release notes and package version consistent.

## Service checks

- This repository contains the VS Code extension. The hosted service and billing site are maintained separately. You can build, package and test the extension without service credentials.
- Before launch, check service availability, Google redirects, guest access restrictions and advertised plan limits against the intended environment.
- In a test account, verify Google consent, one hosted reply, a personal key, session revocation and account-specific history. Use an isolated payment environment for subscription and cancellation tests. The live billing page charges real money.
- Test login and checkout against the correct environment. Keep local secret files, credentials, receipts and account data out of Git and the VSIX.

## Publication

Publish the exact verified VSIX with the Lenex publisher account after approval. Do not rebuild it between verification and upload. Confirm the Marketplace version, install it in a fresh profile and run **Code Insights: Check Setup**. Check the hosted service from the published client.

Once the published client can deliver Plus answers, coordinate any changes to early-access messaging with the billing site and hosted service. Recheck offers, consent text and guest access.
