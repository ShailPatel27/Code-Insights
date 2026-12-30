# Releasing Code Insights

## Documentation packs

The editable references and publication tools are maintained separately. This checkout is sufficient to build and package Code Insights. The release inputs in `resources/` contain the compressed built-in catalog, the signed release manifest, its trusted public key and license notices. Ordinary builds read only those files. Keep the key pinned when updating the snapshot. A planned signing-key rotation needs a separate trust review.

Tests use the pinned pack versions. Run `npm run test:data` to build the test code and cache the verified public downloads under `.vscode-test/`. To use an offline set, set `INSIGHTS_PACK_DIR` to a directory containing the matching `<sha256>.pack` files. No GitHub tokens or publishing credentials are needed. `npm run test:packs` exercises signatures, offline loading, removal and integrity checks. Installed-profile tests also exercise real downloads from catalog.lenex.dev.

When updating the release inputs, verify that the new manifest validates against the existing publisher key, review the licenses, and test the updated snapshot. The core snapshot is regenerated outside this project. Third-party reference updates compatible with the current resolver and pack format can be discovered via Manage Libraries without a VSIX update.

## Build and validate the extension

Use Node 24 with npm, VS Code desktop, Python and Chrome or Edge. Set `CHROME_PATH` for a nonstandard browser path. Set `INSIGHTS_TEST_VSCODE` to the VS Code executable to test a specific version. The installation and playground checks use isolated profiles.

```sh
npm ci
npm run release:check
npm run verify:vsix -- --links
```

The release check runs the compiler, lint, unit tests, production build, VSIX verification, panel tests and installed-extension tests. It does not publish anything. The verifier compares the archive contents with the build, checks the bundled catalog and prints the SHA-256 digest. The optional `--links` check visits the public URLs in the packaged listing.

- Run `npm run test:upgrade` with the original `code-insights-1.0.0.vsix` in the project root to exercise the update path. The legacy package is installed in a fresh profile before installing the candidate.
- To retest a specific OS or VS Code version without rebuilding, use the same verified VSIX and run `npm run test:installed` followed by `npm run test:playground`. The UI test needs a desktop session. Also check Restricted Mode, interpreter selection and cancellation.

## Listing and release notes

`MARKETPLACE.md` is the public listing for `Lenex.code-insights`. The repository README links to screenshots using relative paths. The listing loads the screenshots over HTTPS from a specific Git commit. These images stay out of the VSIX.

When refreshing the screenshots, review the captures from `npm run test:panel` under `.vscode-test/` and copy the approved images into `images/`. Commit them before updating the listing so you can use the full commit ID in each raw GitHub URL. After pushing, run the public link check above. Keep the listing, changelog, release notes and package version consistent.

## Service checks

- This repository contains the VS Code extension. The hosted service and billing site are maintained separately. You can build, package and test the extension without service credentials.
- Before launch, check service availability, Google redirects, guest access restrictions and advertised plan limits against the intended environment.
- In a test account, verify Google consent, one hosted reply, a personal key, session revocation and account-specific history. Use an isolated payment environment for subscription and cancellation tests. The live billing page charges real money.
- Test login and checkout against the correct environment. Keep local secret files, credentials, receipts and account data out of Git and the VSIX.

## Publication

Publish the exact verified VSIX with the Lenex publisher account after approval. Do not rebuild it between verification and upload. Confirm the Marketplace version, install it in a fresh profile and run **Code Insights: Check Setup**. Check the hosted service from the published client.

Once the published client can deliver Plus answers, coordinate any changes to early-access messaging with the billing site and hosted service. Recheck offers, consent text and guest access.
