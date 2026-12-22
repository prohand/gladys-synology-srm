# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-22

- Maintenance release, no functional change.

## [1.1.0] - 2026-12-10

### Added

- First version of the Synology SRM integration, created from the Gladys JavaScript template.
- Local connection to the router through the SRM web API (HTTPS or HTTP, self-signed certificate accepted), with a **Test the connection** button.
- Router device: Internet connection, download and upload rates, number of connected devices.
- One device per network client known to the router, with a presence feature and a configurable disconnection delay.
- Scene triggers: device connected, device left, new device on the network, Internet connection changed.
- Scene actions: read the router, check a device.
- Dashboard widget **Synology router**: throughput, connected devices, Internet status, router load, refresh button.
- Manifest and documentation in English, French, German and Spanish; cover image.

### Changed

- SDK `@gladysassistant/integration-sdk` checked at its latest version (0.16.1).

### Removed

- Demo devices, Open-Meteo weather example and their manifest entries, tests and documentation from the template.

[Unreleased]: https://github.com/prohand/gladys-synology-srm/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/prohand/gladys-synology-srm/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/prohand/gladys-synology-srm/releases/tag/v1.1.0
