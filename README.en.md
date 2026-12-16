<p align="center">
  <img src="icon.svg" alt="Tailscale remote access icon" width="96" height="96">
</p>

# dsh-tailscale-remote

Publish the existing DeepSeek Harness (DSH) Web UI to your Tailscale network over Tailscale Serve HTTPS, and let a phone on the same tailnet connect by scanning a QR code.

[中文](README.md) · [Publishing and catalog listing](PUBLISHING.md) · [MIT License](LICENSE)

> Community-maintained DeepSeek Harness plugin; not an official DeepSeek release.

## Features

- **Tailnet-only exposure.** Published through Tailscale Serve; Tailscale Funnel is not enabled and no LAN/public interface is bound.
- **Phone QR login.** Settings → Remote access shows a QR code and a copyable login link.
- **Reuse the existing Web UI.** Sessions, files, settings, and layout are DSH's own interface, not a second chat client.
- **Automatic Serve lifecycle.** The plugin creates its Tailscale Serve mapping while enabled and removes that mapping when disabled or removed.
- **Native DSH authentication.** The launch token and signed browser cookie come from DSH; the gateway only forwards over loopback and enforces request-trust checks.
- **English and Chinese UI.**

## Requirements

- A host running DSH Desktop or a DSH profile with the Web server. Supports DSH `>=0.2.2-rc.2 <0.3.0` (tested on 0.2.2-rc.2).
- Tailscale installed, signed in, and connected on the host.
- MagicDNS and HTTPS certificates enabled for the tailnet. The user running DSH must be able to run `tailscale serve` (some Linux setups need an operator or root).
- A phone connected to Tailscale and signed in to the same tailnet.
- Optional: add the DSH page to the iPhone Home Screen for a PWA-style launch. This version does not include system push notifications.

## Install

### Available now: local checkout

This repository is not published to npm yet. After cloning:

1. Open DSH's **Plugins** page, choose **Add plugin**, point it at this repository directory, and enable it.
2. Open **Settings → Remote access**.

### After npm publication

For a standard Web profile:

```sh
dsh plugin --profile web add -w @tunging/dsh-tailscale-remote
```

The DSH Desktop profile is managed by the desktop app: install or search for `@tunging/dsh-tailscale-remote` from the app's Plugins page, then follow its restart/reload prompt. Refresh the browser after a Web profile install.

> When a community catalog lists the repository before the npm package is published, it generally shows the repository in browse mode without an install command. Package publication is available once the npm release is made; see [PUBLISHING.md](PUBLISHING.md) (Chinese).

## Usage

1. Confirm Tailscale is connected on the host.
2. Open **Settings → Remote access** in DSH.
3. Open Tailscale on the phone, sign in to the same tailnet, and turn it on.
4. Scan the QR code with the phone camera, or use **Copy link** and open the link on the phone.
5. Keep using the DSH session in the phone browser. The login token in the QR/link belongs to the current DSH process; if you switch to a brand-new browser or lose the session, scan the current code again from Settings.

## How it works

```text
phone --HTTPS (Tailscale Serve)--> <node>.<tailnet>.ts.net:8443
      --> 127.0.0.1:38999 (loopback-only gateway)
      --> Host/Origin rewritten to a stable loopback authority --> DSH 127.0.0.1:<web port>
```

- The gateway listens only on `127.0.0.1:38999` and is never exposed on the LAN or public network.
- Tailscale Serve preserves the public Host and forwards requests. The gateway accepts only the configured public HTTPS origin (and non-browser requests with no Origin), refuses cross-site API/status/refresh/upgrade requests, and allows a cross-site top-level document navigation to the login link because DSH authenticates it with its launch token/cookie.
- Host and Origin are rewritten to a stable `http://127.0.0.1:<gatewayPort>`. DSH's regular browser authentication then succeeds, and phone cookies do not break when DSH's internal Web port changes.
- When disabled or removed, the plugin closes its gateway and removes the Tailscale Serve mapping it created. If DSH exits abnormally and leaves a mapping behind, run:

```sh
tailscale serve --https=8443 off
```

## Security

- The QR code and login link contain the current DSH process's launch token. Anyone who can reach this machine and obtains the link while it is valid can sign in as the owner. Treat it like a password and do not share it publicly.
- Only devices on your tailnet can reach the entry point; Tailscale ACLs still apply. The plugin does not enable Tailscale Funnel and does not expose DSH to the public internet.
- After login, the phone keeps DSH's signed browser cookie (30 days by default). The link's token belongs to the current DSH process; in another browser or a fresh session, scan a current QR code again.
- `/tailscale-remote/status`, `/tailscale-remote/refresh`, and the other plugin routes stay behind DSH's Host/Origin checks and browser authentication.
- Do not place the login link on a plain-HTTP public entry; this plugin requires HTTPS (Tailscale Serve).

## Configuration

Optional configuration for the plugin row (defaults shown):

```yaml
- id: tailscale-remote
  name: '@tunging/dsh-tailscale-remote'
  config:
    gatewayPort: 38999    # loopback-only gateway port
    servePort: 8443       # Tailscale Serve HTTPS port
    refreshSeconds: 10    # Tailscale/Serve polling interval
    # tailscaleBin: /path/to/tailscale
```

- If `servePort` is already used by another Tailscale Serve service, the plugin reports a conflict and refuses to overwrite it. Choose another port and reload the plugin.
- Changing `gatewayPort` changes the stable loopback authority bound into phone cookies, so existing phone sessions must sign in again.
- Changing `servePort` changes the public URL and likewise requires a fresh scan.

## Limitations

- Requires Tailscale Serve over HTTPS; direct HTTP access through the tailnet IP is not provided.
- The phone uses the existing DSH Web UI, not a dedicated native app. This version has no system push notifications.
- Only exercised on macOS with the DSH Desktop profile. Other Tailscale installations or operating systems depend on `tailscaleBin` and that system's Tailscale Serve permissions.
- Multiple DSH instances on one node need distinct `gatewayPort` / `servePort` values.
- The plugin manages only its configured Serve port; if another service shares that port, it reports a conflict instead of overwriting it.

## DSH plugin catalog eligibility

DSH has no built-in central third-party catalog; community catalogs (for example 1024Store) commonly discover plugins from public GitHub repositories carrying the `dsh-plugin` topic. This repository is prepared for the static listing requirements:

- Public GitHub repository with the `dsh-plugin` topic.
- Non-private `package.json` with `name`, `version`, `description`, `icon`, `author`, `license`, `repository`, `homepage`, and `engines.dsh`.
- A non-empty `dsh.bundle.patch` pointing at the committed `cordis.patch.yml`.
- Bilingual plugin metadata, an icon, README files, and the MIT LICENSE.

The repository can be discovered by community catalogs now. Since no npm package has been published yet, catalogs can list it in browse mode with a repository link; a one-click install command appears only after the npm release. See [PUBLISHING.md](PUBLISHING.md) for the release checklist.

## Development and verification

- Plain ESM JavaScript with no build step: Host entry `index.js`, Client entry `client.js`, bundle patch `cordis.patch.yml`.
- The only runtime dependency is `qrcode` (generates the QR SVG on the host).
- Verified on macOS with DSH Desktop 0.2.2-rc.2 and Tailscale Serve:
  - The plugin installs and activates; the `tailscale-remote` settings section appears in the live Web page.
  - Tailscale Serve publishes the HTTPS endpoint to the loopback gateway.
  - Unauthenticated index and plugin status return 401; a login link with a launch token returns 303 and sets a cookie; the authenticated index and status return 200; a same-origin refresh POST returns 200; cross-site API/status/refresh requests return 403; a cross-site top-level login navigation is accepted; `/api/remote.mux` WebSocket upgrade returns 101.
  - Disabling the plugin removes the Serve mapping and closes the gateway; re-enabling restores both.
  - The remote index HTML includes the client plugin module.
- No automated physical-phone test: a real QR scan, phone-width layout, light/dark appearance, and icon rendering should be checked in the running page.

## License

[MIT](LICENSE)
