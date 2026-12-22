# @mobilerun/n8n-nodes-mobilerun

This is an n8n community node that lets you use MobileRun in your n8n workflows to automate tasks on Android devices via the MobileRun Cloud API.

[n8n](https://n8n.io/) is a fair code licensed workflow automation platform.

- [Installation](#installation)
- [Operations](#operations)
- [Credentials](#credentials)
- [Compatibility](#compatibility)
- [Usage](#usage)
- [Resources](#resources)
- [Version history](#version-history)

## Installation

```bash
npm i @mobilerun/n8n-nodes-mobilerun
```

Follow the n8n community nodes [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

## Operations

This node exposes the following resources and operations:

### App Store
- **List Apps**: Retrieves a list of apps with filtering and search capabilities.

### Device
- **Connect Proxy**: Connect a proxy to the device.
- **Create Device**: Provision a new device. Choose the device type, country, profile and billing mode, and optionally set name, Android version, locale, timezone, apps, files, location, carrier, identifiers and proxy.
- **Delete Device**: Delete a specific device.
- **Disconnect Proxy**: Disconnect the proxy from the device.
- **Get Device**: Get details of a specific device.
- **Get Device Tasks**: Get tasks for a specific device.
- **List Devices**: Retrieves a list of devices with filtering and search.
- **Wait for Device**: Wait for a device to be ready.

### Device Credential
- **Add New Field**: Add a new field to an existing credential.
- **Create Credential Field**: Create a credential with fields for a package.
- **Delete Specific Credential**: Delete a credential and all its fields.
- **Delete Specific Credential Field**: Delete a field from a credential.
- **Get Specific Credential**: Get a specific credential with its fields.
- **Initialize Package**: Initialize a new package or app.
- **List Credentials**: List all credentials.
- **List Package Credentials**: List credentials for a specific package.

### Inspect Task
- **Get Task**: Get details of a task.
- **Get Task Screenshot**: Get a screenshot of a task.
- **Get Task Screenshots**: Get a list of screenshots of a task.
- **Get Task Status**: Get the status of a task.
- **Get Task Trajectory**: Get the trajectory of a task.
- **Get Task UI State**: Get a specific UI state of a task.
- **Get Task UI States**: Get UI states of a task.
- **List Tasks**: List all tasks you have created so far.

### Manage Task
- **Run Task**: Run a task on a device.
  - Supports LLM model selection (fetched from the Mobilerun API).
  - Device selection (fetched from API or manual entry).
  - Apps selection (fetched from API for dropdown).
  - Structured output support via JSON schema.
  - Optional file attachments.
- **Run Task and Wait**: Run a task and wait until it is completed, failed, or cancelled.
- **Stop Task**: Stops a running task.

### Mobilerun Trigger
Starts a workflow when the selected task or device events happen, for example Task Completed or Task Failed. Activating the workflow registers a webhook in Mobilerun and deactivating it removes the webhook. Every delivery is checked against the webhook signing secret, so requests without a valid signature are rejected. Your n8n instance must be reachable from the internet, and the API key needs full access.

## Credentials

This node requires a MobileRun API Token.

- Create a MobileRun account and obtain an API key from your dashboard.
- In n8n, create new credentials of type `MobileRun API` and paste your token.
- The token will be sent as `Authorization: Bearer <token>` to the MobileRun API.

Reference: `https://docs.mobilerun.ai/api-reference/`

## Compatibility

- Built for the n8n Nodes API v1.
- Developed with Node.js >= 20.15.

## Usage

1. Add the `MobileRun` node to your workflow.
2. Select the `Resource` (App Store, Device, Device Credential, Inspect Task, or Manage Task) and choose an `Operation`.
3. Provide required parameters (for example, `Task ID` for inspect operations or `Task` and model settings for `Run Task`).
4. Execute the workflow.

## Resources

- n8n community nodes docs: `https://docs.n8n.io/integrations/#community-nodes`
- MobileRun API reference: `https://docs.mobilerun.ai/api-reference/`
- MobileRun website: `https://droidrun.ai/`

## Version history

- 1.3.0: Adds Create Device. The Mobilerun Trigger now uses the `/v1/webhooks` API, which changes existing workflows:
  - It starts on completed and failed tasks only by default. Select the other events in the node if you need them.
  - The payload has a new shape, so check any expressions that read the trigger output.
  - Deactivate and activate the workflow again after updating so the new webhook gets registered.
- 1.0.3: Initial public release of the Tasks node

## Development checks

Use npm for this repository. `package-lock.json` is the authoritative lockfile,
matching the release workflow.

```sh
npm ci --ignore-scripts
npm run build
npm run lint
npm audit --audit-level=high
npm pack --dry-run
```

Pull requests run these checks before release. Regenerate and commit the npm
lockfile when updating dependencies.

Security overrides retain the existing dependency major versions while selecting
patched transitive packages. The n8n workflow development version matches the
existing node API; consumers continue to provide their own peer dependency.
