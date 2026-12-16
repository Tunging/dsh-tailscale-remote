# 发布与 DSH 插件收录

本文记录 `@tunging/dsh-tailscale-remote` 的发布前检查和社区目录收录条件。仓库已按静态收录条件准备好；npm 发布仍需要维护者在一台已登录 npm 的机器上执行。

## 当前状态

- 公开 GitHub 仓库：<https://github.com/Tunging/dsh-tailscale-remote>
- 已具备的收录条件：
  - 仓库公开，并带有 `dsh-plugin` topic。
  - `package.json` 不是 `private`，包含 `name`、`version`、`description`、`icon`、`author`、`license`、`repository`、`homepage`、`engines.dsh`。
  - `dsh.bundle.patch` 指向仓库内已提交的 `cordis.patch.yml`。
  - 中英文插件元数据、图标、README、PUBLISHING 与 MIT LICENSE。
- **尚未发布到 npm**。社区目录（如 1024Store）在没有 npm 包时会以浏览模式展示仓库，不显示一键安装命令；一旦 npm registry 上出现同名包且最新 manifest 声明 `dsh.bundle`，目录会自动识别安装方式。

## 发布前必须确认

1. npm 账号拥有 `@tunging` scope（npm 用户名是 `tunging`，或你有权向该 scope 发布包）。如果 scope 不属于你，请在发布前把以下位置统一改成你的真实 scope：
   - `package.json` 的 `name`
   - `client.js` 的模块 `id`
   - `cordis.patch.yml` 的 `name`
   - 两份 README 和本文件中的包名/命令
2. 本机已登录 npm：
   ```sh
   npm login
   npm whoami
   ```
3. 代码和文档已经通过检查：
   ```sh
   node --check index.js
   node --check client.js
   npm pack --dry-run
   ```
   `npm pack --dry-run` 的列表中应当有 `index.js`、`client.js`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、两份 README、`LICENSE`、`PUBLISHING.md`，不应包含 `node_modules`。
4. 在 DSH 上实际安装/重载并确认「设置 → 远程访问」可用；完整说明见 README 的验证部分。

## 首次发布到 npm

```sh
# 在仓库目录执行
npm login
npm pack --dry-run        # 先确认打包内容
npm publish --access public
npm view @tunging/dsh-tailscale-remote
```

本仓库已经打了 Git 标签 `v0.1.0`；如果发布前修改了内容，请先提交并维护版本号和对应标签。

## 发布新版本

```sh
# 修改代码和 README 后先测试
npm version patch          # 或 minor / major；会自动改 version 并打 tag
git push origin main --follow-tags
npm publish --access public
```

## 在 DSH 中安装

- 标准 Web profile（npm 发布后）：
  ```sh
  dsh plugin --profile web add -w @tunging/dsh-tailscale-remote
  ```
- DSH Desktop：profile 由桌面应用管理，在应用的插件页面输入包名或从支持该包的插件目录安装，随后按应用提示重启/刷新。
- 仓库未发布 npm 时，可在插件页面添加本地目录进行开发安装。

## 社区目录收录

DSH 官方没有内置统一的第三方插件市场。社区目录的常见收录方式：

1. **自动发现**：1024Store（`imsai-sh/awesome-deepseek-harness-plugins`）会扫描带 `dsh-plugin` GitHub topic 的公开仓库；静态检查读取默认分支的 `package.json`、`dsh.bundle.patch` 及其存在的 patch 文件，不执行仓库代码。npm 包发布并声明 `dsh.bundle` 后，目录自动把浏览模式升级为可安装模式。
2. **人工 PR（可选）**：如果希望立即获得审核过的双语描述和分类，可以向社区目录提交一个只新增 `catalog/plugins/tunging--dsh-tailscale-remote.json` 的 PR，按目录的 `CONTRIBUTING.md` 填写 id、仓库、分类和双语描述。目录合并后会自动同步到网站和 README，无需手动修改生成文件。

发布 npm 包前请确认 npm 包名与 `package.json` 完全一致，否则社区目录无法把仓库与 npm 安装命令关联起来。

## 提交前检查

- 不要把 `.dsh` 凭据、Tailscale auth key、npm token、Tailscale 账号或私人主机名写进仓库。
- 不要把 `node_modules`、二维码登录链接或运行中的 DSH launch token 提交进 Git。
- 发布属于外部动作：确认 `npm whoami` 返回的是你的账号；不要在不受信任的机器上保存 npm token。
- 目录收录只表示静态元数据通过检查，不代表对插件行为或安全性的官方审核。
