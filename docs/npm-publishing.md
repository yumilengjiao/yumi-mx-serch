# Publishing to npm

The `yumi-mx-search` npm package distributes prebuilt browser extensions. After `npm install yumi-mx-search`, follow the [README installation instructions](../README.md#install) using the appropriate build under `node_modules/yumi-mx-search/dist/`.

## Package contents

The `files` allowlist in `package.json` includes only `dist/chromium/`, `dist/firefox/`, `docs/`, and the third-party notices. npm automatically includes the README, license, and package metadata. Source files, tests, development tools, and local resources are not published.

The project uses the [Apache License 2.0](../LICENSE). See the [third-party notices](../THIRD_PARTY_NOTICES.md) for React, React DOM, and Scheduler licenses.

## Local preparation

Install the development dependencies with the pnpm version declared in the repository. Keep the versions in `package.json` and `src/manifest.json` in sync. Bump both before publishing: npm does not let you overwrite an existing version.

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test:e2e
pnpm pack --pack-destination /tmp/yumi-mx-search-release
```

`prepack` rebuilds both browser variants and checks their versions, entry points, and HTML assets so that stale or incomplete builds are not shipped. Building requires development dependencies; installing the package from npm does not require rebuilding.

Inspect the generated archive, replacing `<version>` with the version being packaged:

```sh
tar -tzf '/tmp/yumi-mx-search-release/yumi-mx-search-<version>.tgz'
```

The archive should contain complete builds for both browsers and no source, tests, local resources, environment files, or browser profiles. You can also extract it to a temporary directory and load `package/dist/chromium/` and `package/dist/firefox/` as described in the README.

## Publish

After completing local checks and committing the release changes, run these commands from the repository root:

```sh
npm login --registry=https://registry.npmjs.org/
pnpm publish --access public
```

`prepublishOnly` runs static checks, unit tests, the Chromium build, and end-to-end tests. Then `prepack` generates the builds for both browsers. Follow the registry's account verification prompts and do not bypass the checks by disabling lifecycle scripts.

These commands publish the npm package; they do not submit it to a browser store or sign the Firefox add-on. The registry determines name availability, account permissions, and verification requirements. Only the publisher should explicitly run the publish command. Preparing and packing locally does not upload anything.
