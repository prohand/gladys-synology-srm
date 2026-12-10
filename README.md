# Synology SRM

Synology SRM routers: connected devices, throughput, router status

_Routeurs Synology SRM : appareils connectés, débit et état du routeur._

Reads the router locally through the SRM web API (the API the Home Assistant `synology_srm` integration uses): presence of every device connected to the network, router throughput and Internet status, scene triggers, scene actions and a dashboard widget.

An external integration for [Gladys Assistant](https://gladysassistant.com), built with the official SDK [`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js) (`^0.16.1`), from the [official JavaScript template](https://github.com/GladysAssistant/integration-template-js).

> Status: in development. Follow the progress in the [issues](https://github.com/prohand/gladys-synology-srm/issues).

## Install

From Gladys: **Integrations** → external integrations store → **Synology SRM** → **Install**.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

## Develop

```bash
npm install
npm test
npm run lint
npm run format:check
```

Edit in the browser: https://github.dev/prohand/gladys-synology-srm · Open in a codespace: https://codespaces.new/prohand/gladys-synology-srm

The Docker image is published by the **Release** workflow as `ghcr.io/prohand/gladys-synology-srm:1.0.0`. SDK reference: [SDK README](https://github.com/GladysAssistant/integration-sdk-js#readme). Manifest and release process: [template README](https://github.com/GladysAssistant/integration-template-js#readme).

## License

[Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0)
