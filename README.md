<p align="center">
  <img src="icon.svg" alt="Tailscale remote access icon" width="96" height="96">
</p>

# dsh-tailscale-remote

通过 Tailscale Serve HTTPS 把现有 DSH Web UI 发布到你的 tailnet，让同一网络里的手机扫码访问。

[English](README.en.md) · [发布与收录](PUBLISHING.md) · [MIT License](LICENSE)

> 社区维护的 DeepSeek Harness 插件，非 DeepSeek 官方发布。

## 功能

- **仅 tailnet 可达**：使用 Tailscale Serve 发布，不启用 Tailscale Funnel，不监听局域网或公网网卡。
- **手机扫码**：在 DSH「设置 → 远程访问」（Settings → Remote access）显示二维码和可复制的登录链接。
- **复用现有 Web UI**：不是另一套聊天客户端；会话、文件、设置和移动端布局都使用 DSH 自己的界面。
- **自动管理映射**：插件启用时创建 Tailscale Serve 映射，停用或卸载时移除自己创建的映射。
- **使用 DSH 原生登录**：启动令牌和浏览器会话 cookie 由 DSH 签发；网关只做回环转发和请求信任校验。
- **中英文界面**。

## 环境要求

- 运行 DSH 的电脑：DSH Desktop 或带 Web 服务的 profile。兼容 DSH `>=0.2.2-rc.2 <0.3.0`（在 0.2.2-rc.2 上实际验证）。
- 这台电脑已安装 Tailscale、登录并连接到 tailnet。
- tailnet 已启用 MagicDNS 和 HTTPS 证书；运行 DSH 的系统用户有权限执行 `tailscale serve`（部分 Linux 安装需要 operator 权限或 root）。
- 手机也连接 Tailscale，并登录同一个 tailnet。
- 可选：在 iPhone 上把 DSH 页面添加到主屏幕，以 PWA 形式使用现有 Web UI（本版本不包含系统推送通知）。

## 安装

### 当前可用：本地目录

本仓库尚未发布到 npm。克隆仓库后：

1. 在 DSH 的「插件」（Plugins）页面选择「添加插件」（Add plugin），指向本仓库目录并启用。
2. 打开 DSH 的「设置 → 远程访问」。

### npm 发布后

发布到 npm 后，标准 Web profile 可执行：

```sh
dsh plugin --profile web add -w @tunging/dsh-tailscale-remote
```

DSH Desktop 的 profile 由桌面应用管理：请在应用的插件页面安装/搜索包名 `@tunging/dsh-tailscale-remote`，按应用提示重启或刷新页面。Web profile 安装后刷新浏览器。

> 当仓库被社区目录收录而 npm 包尚未发布时，目录通常以“浏览”模式展示本仓库，不显示一键安装命令。发布步骤见 [PUBLISHING.md](PUBLISHING.md)。

## 使用

1. 确认这台电脑上的 Tailscale 已连接。
2. 打开 DSH 的「设置 → 远程访问」。
3. 在手机上打开 Tailscale，登录同一个 tailnet，并打开开关。
4. 用手机相机扫描页面上的二维码；也可以点「复制链接」，把链接发到手机上打开。
5. 之后依靠手机浏览器里的 DSH 登录会话继续使用。二维码/链接中的登录令牌属于当前 DSH 进程；如果换到全新浏览器或会话已丢失，回到设置页扫描当前二维码。

## 工作原理

```text
手机 --HTTPS（Tailscale Serve）--> <node>.<tailnet>.ts.net:8443
     --> 127.0.0.1:38999（仅回环网关）
     --> Host/Origin 改写为稳定回环地址 --> DSH 127.0.0.1:<Web 端口>
```

- 网关只监听 `127.0.0.1:38999`，不暴露到局域网或公网。
- Tailscale Serve 保留公开 Host 并转发请求。网关只接受与当前公开 HTTPS 来源一致的 Origin（以及没有 Origin 的非浏览器请求），拒绝跨站的 API、状态、刷新和升级请求；登录链接的跨站顶层文档导航会被允许，并由 DSH 的启动令牌/会话 cookie 认证。
- 网关把 Host/Origin 改写成稳定的 `http://127.0.0.1:<gatewayPort>`，让 DSH 的标准浏览器认证通过，同时让手机 cookie 不随 DSH 内部 Web 端口变化而失效。
- 插件停用或卸载时会关闭网关并移除自己创建的 Tailscale Serve 映射。如果 DSH 异常退出导致映射残留，运行：

```sh
tailscale serve --https=8443 off
```

## 安全说明

- 二维码和登录链接包含当前 DSH 进程的启动令牌。任何能访问这台机器、并在链接有效期内拿到链接的人都能以 owner 身份登录。请把它当作密码保管，不要公开分享。
- 只有 tailnet 内的设备能到达入口；Tailscale ACL 仍然适用。本插件不会启用 Tailscale Funnel，也不会把 DSH 暴露到公网。
- 手机登录后保存 DSH 的签名浏览器 cookie（默认 30 天）。链接中的令牌只属于当前 DSH 进程；在另一个浏览器或新会话中登录时，请重新扫码。
- `/tailscale-remote/status`、`/tailscale-remote/refresh` 等路由受 DSH 的 Host/Origin 校验和浏览器认证保护。
- 不要把登录链接放到明文 HTTP 的公网入口；本插件要求 HTTPS（Tailscale Serve）。

## 配置

插件行的可选配置（默认值）：

```yaml
- id: tailscale-remote
  name: '@tunging/dsh-tailscale-remote'
  config:
    gatewayPort: 38999    # 仅监听 127.0.0.1 的网关端口
    servePort: 8443       # Tailscale Serve HTTPS 端口
    refreshSeconds: 10    # Tailscale/Serve 状态轮询间隔
    # tailscaleBin: /path/to/tailscale
```

- 如果 `servePort` 已被另一个 Tailscale Serve 服务占用，插件会报告端口冲突并拒绝覆盖。换一个端口后重新加载插件。
- 修改 `gatewayPort` 会改变手机 cookie 绑定的稳定回环 authority，已有手机浏览器会话需要重新扫码。
- 修改 `servePort` 会改变公开地址，同样需要重新扫码。

## 限制

- 需要 Tailscale Serve 和 HTTPS；不提供直连 tailnet IP 的 HTTP 模式。
- 手机端复用现有 DSH Web UI，不是独立的手机原生应用；本版本不包含系统推送通知。
- 仅在 macOS + DSH Desktop profile 上做过实机验证。其他 Tailscale 安装方式或操作系统依赖 `tailscaleBin` 以及该系统的 Tailscale Serve 权限。
- 同一节点运行多个 DSH 实例时，每个实例需要不同的 `gatewayPort` / `servePort`。
- 插件只管理自己配置端口的 Serve 映射；如果同一端口还有其他服务，会报告冲突而不是覆盖。

## DSH 插件收录

DSH 官方没有内置统一的第三方插件目录；社区目录（例如 1024Store）通常通过 GitHub 公开仓库和 `dsh-plugin` topic 自动发现插件。本仓库已按静态收录条件准备：

- 公开 GitHub 仓库，并包含 `dsh-plugin` topic。
- `package.json` 不是 `private`，包含 `name`、`version`、`description`、`icon`、`author`、`license`、`repository`、`homepage`、`engines.dsh` 等元数据。
- 声明非空 `dsh.bundle.patch`，指向仓库内存在的 `cordis.patch.yml`。
- 中英文插件元数据、图标、README 和 MIT LICENSE。

仓库已可被社区目录自动发现。npm 包尚未发布，因此目录目前最多提供浏览模式和仓库链接；发布 npm 后才会出现一键安装命令。完整步骤和发布后检查见 [PUBLISHING.md](PUBLISHING.md)。

## 开发与验证

- 纯 ESM JavaScript，无构建步骤：Host 入口 `index.js`，Client 入口 `client.js`，bundle patch `cordis.patch.yml`。
- 唯一运行依赖是 `qrcode`（在主机端生成二维码 SVG）。
- 在 macOS、DSH Desktop 0.2.2-rc.2、Tailscale Serve 上实际验证过：
  - 插件安装并启用；`tailscale-remote` 设置页注册到当前 Web 页面。
  - Tailscale Serve 将 HTTPS 入口发布到只监听回环的网关。
  - 未认证首页/状态接口返回 401；带启动令牌的登录链接返回 303 并设置 cookie；认证后首页和状态接口返回 200；同源刷新 POST 返回 200；跨站 API/状态/刷新请求返回 403；跨站登录顶层导航允许通过；`/api/remote.mux` WebSocket 升级返回 101。
  - 停用插件移除 Serve 映射并关闭网关；重新启用后恢复。
  - 远程首页 HTML 包含客户端插件模块。
- 未使用真实手机做自动化验证：实体扫码、手机宽度下的页面外观、明暗主题和图标渲染请在运行中的页面确认。

## 许可

[MIT](LICENSE)
