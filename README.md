# Mobilerun n8n node

This repository contains [`@mobilerun/n8n-nodes-mobilerun`](packages/mobilerun), the n8n community node for the Mobilerun Cloud API. See the [package README](packages/mobilerun/README.md) for installation and usage.

## Development checks

Use npm for this repository. `package-lock.json` is the authoritative lockfile,
matching the release workflow.

```sh
npm ci --ignore-scripts
npm run build
npm run lint
npm audit --audit-level=high
npm pack --dry-run -w @mobilerun/n8n-nodes-mobilerun
```

Pull requests run these checks before release. Regenerate and commit the npm
lockfile when updating dependencies.

Security overrides live in the root `package.json`, because the n8n package scan does
not allow them in the published package. They retain the existing dependency major
versions while selecting patched transitive packages. The n8n workflow development
version matches the existing node API; consumers continue to provide their own peer
dependency.
