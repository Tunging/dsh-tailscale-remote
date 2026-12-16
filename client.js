window.__ModuleLoader__.load({
  id: '@tunging/dsh-tailscale-remote',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    const NS = 'tailscaleRemote';

    const zh = {
      nav: '远程访问',
      heading: 'Tailscale 远程访问',
      intro: '在同一 Tailscale 网络内的手机上使用现有 DSH Web UI。',
      checkingTitle: '正在检查 Tailscale',
      checkingDetail: '正在读取 Tailscale 连接与远程网关状态。',
      readyStatusTitle: '远程访问已就绪',
      readyStatusDetail: 'Web UI 已通过 HTTPS 发布到你的 tailnet。',
      stoppedTitle: 'Tailscale 未连接',
      stoppedDetail: '请在这台电脑上打开 Tailscale 并连接到 tailnet，然后刷新。',
      unavailableTitle: 'Tailscale 不可用',
      unavailableDetail: '请在这台电脑上启动 Tailscale 应用，然后刷新。',
      conflictTitle: 'Tailscale Serve 端口 {port} 已被占用',
      conflictDetail: '另一个 Tailscale Serve 服务已使用该端口。请在个人配置的 cordis.patch.yml 中为本插件行改用其他 servePort，然后重新加载插件。',
      serveErrorTitle: 'Tailscale Serve 无法发布 Web UI',
      serveErrorDetail: '请确认 tailnet 已启用 HTTPS，并且这台电脑可以运行 tailscale serve，然后刷新。',
      gatewayErrorTitle: '本地网关端口 {port} 不可用',
      gatewayErrorDetail: '该端口可能已被其他程序占用。请在个人配置的 cordis.patch.yml 中为本插件行改用其他 gatewayPort，然后重新加载插件。',
      requestErrorTitle: '无法读取插件状态',
      requestErrorDetail: '请点击“刷新”重试。',
      unknownTitle: '远程访问状态未知',
      unknownDetail: '请点击“刷新”重试。',
      refresh: '刷新',
      refreshing: '正在刷新…',
      staleStatus: '刷新失败：{error}',
      readyTitle: '连接手机',
      readyDetail: '二维码和链接可让手机浏览器通过 HTTPS 登录本次运行的 DSH Web UI。',
      qrAlt: 'Tailscale 远程登录链接的二维码',
      qrUnavailable: '无法生成二维码，请改用“复制链接”。',
      stepsLabel: '连接步骤',
      stepInstall: '在手机上安装 Tailscale，并登录同一个 tailnet。',
      stepEnable: '打开 Tailscale 开关。',
      stepScan: '用手机相机扫描此二维码。',
      stepOpenLink: '复制链接，然后在手机上打开。',
      codeScopeNote: '此二维码对应本次 DSH 运行。如果手机丢失登录会话，请在这里重新扫码。',
      address: 'Tailscale 地址',
      tailnet: 'Tailnet：{name}',
      copyLink: '复制链接',
      copied: '已复制',
      copyFailed: '复制失败',
      copyFailedAnnounce: '复制失败，请改用“显示链接”。',
      showLink: '显示链接',
      hideLink: '隐藏链接',
      loginLink: 'DSH 登录链接',
      securityWarning: '任何能访问你 tailnet 中这台设备、并拿到此链接的人都能以你的身份登录。请像密码一样保管，不要外传。',
      howItWorks: '工作原理与安全说明',
      securityNote: '只有 tailnet 内的设备能访问这个地址，Tailscale ACL 仍然生效。二维码和链接携带本次 DSH 进程的登录令牌；手机随后会保存一个已签名的浏览器会话 Cookie（默认 30 天）。之前 DSH 运行保存的二维码不能用于新浏览器登录；请在页面中重新获取二维码。',
      cleanupNote: '插件通过 Tailscale Serve 发布此地址，并在插件停止时移除映射。如果 DSH 意外退出，请运行 tailscale serve --https={port} off。',
      requirementsNote: '需要这台电脑运行 Tailscale 并启用 MagicDNS 与 HTTPS 证书，且手机登录同一个 tailnet。',
      portsNote: '本机回环网关端口：{gatewayPort}。Tailscale Serve HTTPS 端口：{servePort}。',
      technicalDetail: '技术细节',
    };

    const en = {
      nav: 'Remote access',
      heading: 'Tailscale remote access',
      intro: 'Use the existing DSH Web UI from a phone signed in to the same Tailscale network.',
      checkingTitle: 'Checking Tailscale',
      checkingDetail: 'Reading the Tailscale connection and the remote gateway.',
      readyStatusTitle: 'Remote access is ready',
      readyStatusDetail: 'Your Web UI is available on your tailnet over HTTPS.',
      stoppedTitle: 'Tailscale is not connected',
      stoppedDetail: 'Open Tailscale on this computer, connect to your tailnet, then refresh.',
      unavailableTitle: 'Tailscale is unavailable',
      unavailableDetail: 'Start the Tailscale app on this computer, then refresh.',
      conflictTitle: 'Tailscale Serve port {port} is in use',
      conflictDetail: 'Another Tailscale Serve service already uses this port. In the profile cordis.patch.yml, set a different servePort for this plugin row, then reload the plugin.',
      serveErrorTitle: 'Tailscale Serve could not publish the Web UI',
      serveErrorDetail: 'Make sure HTTPS is enabled for your tailnet and that this computer can run tailscale serve, then refresh.',
      gatewayErrorTitle: 'Local gateway port {port} is unavailable',
      gatewayErrorDetail: 'Another program may be using the port. In the profile cordis.patch.yml, set a different gatewayPort for this plugin row, then reload the plugin.',
      requestErrorTitle: 'Could not read the plugin status',
      requestErrorDetail: 'Choose Refresh to try again.',
      unknownTitle: 'Remote access status is unknown',
      unknownDetail: 'Choose Refresh to check again.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      staleStatus: 'Refresh failed: {error}',
      readyTitle: 'Connect your phone',
      readyDetail: 'The code and link sign a phone browser in to this running DSH Web UI over HTTPS.',
      qrAlt: 'QR code for the Tailscale remote login link',
      qrUnavailable: 'The QR code could not be generated. Use Copy link instead.',
      stepsLabel: 'Steps to connect',
      stepInstall: 'On your phone, install Tailscale and sign in to the same tailnet.',
      stepEnable: 'Turn Tailscale on.',
      stepScan: 'Scan this code with the phone camera.',
      stepOpenLink: 'Copy the link and open it on your phone.',
      codeScopeNote: 'This code is tied to the current DSH run. If the phone loses its session, scan a fresh code here.',
      address: 'Tailscale address',
      tailnet: 'Tailnet: {name}',
      copyLink: 'Copy link',
      copied: 'Copied',
      copyFailed: 'Copy failed',
      copyFailedAnnounce: 'Copy failed. Use Show link instead.',
      showLink: 'Show link',
      hideLink: 'Hide link',
      loginLink: 'DSH login link',
      securityWarning: 'Anyone with this link and a device on your tailnet can sign in as you. Treat it like a password; do not share it.',
      howItWorks: 'How it works and security',
      securityNote: 'Only devices in your tailnet can reach this address, and Tailscale ACLs still apply. The QR and link carry a login token for the current DSH process; the phone then keeps a signed browser session cookie, which lasts 30 days by default. A saved code from an earlier DSH run cannot sign in a new browser; reopen this page for a fresh code.',
      cleanupNote: 'The plugin publishes this address through Tailscale Serve and removes its mapping when the plugin stops. If DSH stops unexpectedly, run tailscale serve --https={port} off.',
      requirementsNote: 'Requires Tailscale on this computer with MagicDNS and HTTPS certificates, and the phone signed in to the same tailnet.',
      portsNote: 'Loopback gateway port: {gatewayPort}. Tailscale Serve HTTPS port: {servePort}.',
      technicalDetail: 'Technical detail',
    };

    const CSS = `
.dsh-tr-section{display:flex;flex-direction:column;gap:12px;max-width:760px;color:var(--dsw-alias-label-primary)}
.dsh-tr-heading{margin:0;font-size:18px;font-weight:600;line-height:26px}
.dsh-tr-intro{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dsh-tr-card{display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.dsh-tr-status{display:flex;flex:1 1 260px;gap:10px;align-items:flex-start;min-width:0}
.dsh-tr-dot{flex:0 0 auto;width:8px;height:8px;margin-top:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary)}
.dsh-tr-dot[data-tone='success']{background:var(--dsw-alias-state-success-primary)}
.dsh-tr-dot[data-tone='warn']{background:var(--dsw-alias-state-warn-primary)}
.dsh-tr-dot[data-tone='error']{background:var(--dsw-alias-state-error-primary)}
.dsh-tr-status-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.dsh-tr-status-title{margin:0;font-size:14px;line-height:20px;font-weight:600}
.dsh-tr-status-detail{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-tr-error{box-sizing:border-box;max-width:100%;max-height:160px;margin:8px 0 0;padding:10px 12px;overflow:auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:18px;white-space:pre-wrap;overflow-wrap:anywhere}
.dsh-tr-button{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:18px;font-weight:500;white-space:nowrap;cursor:pointer}
.dsh-tr-button-primary{border-color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-brand-primary)}
.dsh-tr-button:disabled{opacity:.55;cursor:default}
.dsh-tr-card>.dsh-tr-button{flex:none;margin-left:auto}
@media (hover:hover){.dsh-tr-button:hover:not(:disabled){border-color:var(--dsw-alias-label-secondary)}}
.dsh-tr-button:focus-visible,.dsh-tr-link-input:focus-visible,.dsh-tr-summary:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-tr-ready{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;align-items:start}
.dsh-tr-qr-card{display:flex;flex-direction:column;align-items:center;gap:8px;padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.dsh-tr-qr{display:block;width:min(220px,100%);height:auto;border-radius:8px}
.dsh-tr-qr-missing{box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:min(220px,100%);aspect-ratio:1;padding:12px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;text-align:center}
.dsh-tr-caption{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);text-align:center}
.dsh-tr-steps{display:flex;flex-direction:column;gap:4px;align-self:stretch;margin:0;padding-left:20px;list-style:decimal outside;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dsh-tr-connect{display:flex;flex-direction:column;gap:10px;min-width:0}
.dsh-tr-subheading{margin:0;font-size:14px;line-height:20px;font-weight:600}
.dsh-tr-text{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-tr-url{display:flex;flex-direction:column;gap:2px;min-width:0;margin:0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:18px}
.dsh-tr-url-label{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.dsh-tr-url-value{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;overflow-wrap:anywhere}
.dsh-tr-actions{display:flex;gap:8px;flex-wrap:wrap}
.dsh-tr-link-input{box-sizing:border-box;width:100%;min-width:0;height:34px;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:16px}
.dsh-tr-banner{padding:10px 12px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:10px;background:var(--dsw-alias-bg-layer-1);font-size:13px;line-height:20px}
.dsh-tr-warning{margin:0;padding:9px 11px;border:1px solid var(--dsw-alias-state-warn-primary);border-radius:8px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.dsh-tr-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.dsh-tr-details{padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1)}
.dsh-tr-summary{cursor:pointer;font-size:13px;line-height:20px;font-weight:500;color:var(--dsw-alias-label-primary)}
.dsh-tr-notes{display:flex;flex-direction:column;gap:8px;margin-top:8px}
.dsh-tr-note{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
`;

    function statusUrl() {
      return new URL('tailscale-remote/status', document.baseURI).href;
    }

    function refreshUrl() {
      return new URL('tailscale-remote/refresh', document.baseURI).href;
    }

    function copyForStatus(t, status) {
      switch (status.phase) {
        case 'starting':
        case 'loading':
          return { title: t('checkingTitle'), detail: t('checkingDetail'), tone: 'idle' };
        case 'ready':
          return { title: t('readyStatusTitle'), detail: t('readyStatusDetail'), tone: 'success' };
        case 'tailscale-stopped':
          return { title: t('stoppedTitle'), detail: t('stoppedDetail'), tone: 'warn' };
        case 'tailscale-unavailable':
          return { title: t('unavailableTitle'), detail: t('unavailableDetail'), tone: 'warn' };
        case 'serve-conflict':
          return { title: t('conflictTitle', { port: String(status.servePort ?? '') }), detail: t('conflictDetail'), tone: 'error' };
        case 'serve-error':
          return { title: t('serveErrorTitle'), detail: t('serveErrorDetail'), tone: 'error' };
        case 'gateway-error':
          return { title: t('gatewayErrorTitle', { port: String(status.gatewayPort ?? '') }), detail: t('gatewayErrorDetail'), tone: 'error' };
        case 'request-error':
          return { title: t('requestErrorTitle'), detail: t('requestErrorDetail'), tone: 'error' };
        default:
          return { title: t('unknownTitle'), detail: t('unknownDetail'), tone: 'idle' };
      }
    }

    function RemoteAccessSection(props) {
      const { t } = props;
      const [status, setStatus] = useState({ phase: 'loading' });
      const [refreshing, setRefreshing] = useState(false);
      const [copyState, setCopyState] = useState('idle');
      const [showLink, setShowLink] = useState(false);
      const requestId = useRef(0);
      const mounted = useRef(true);
      const refreshingRef = useRef(false);

      const load = useCallback(async (mode) => {
        const id = ++requestId.current;
        if (mode === 'refresh') {
          refreshingRef.current = true;
          setRefreshing(true);
        }
        try {
          const response = await fetch(mode === 'refresh' ? refreshUrl() : statusUrl(), {
            method: mode === 'refresh' ? 'POST' : 'GET',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'application/json' },
          });
          if (!response.ok) {
            const detail = await response.text().catch(() => '');
            const suffix = detail.trim() === '' ? '' : `: ${detail.trim()}`;
            throw new Error(`${response.status} ${response.statusText}${suffix}`);
          }
          const data = await response.json();
          if (data === null || typeof data !== 'object' || typeof data.phase !== 'string') {
            throw new Error('The plugin returned an invalid status response.');
          }
          if (!mounted.current || id !== requestId.current) return;
          setStatus({ ...data, clientError: null });
        } catch (error) {
          if (!mounted.current || id !== requestId.current) return;
          const message = error instanceof Error ? error.message : String(error);
          setStatus(previous => ({
            ...previous,
            phase: previous.phase === 'loading' ? 'request-error' : previous.phase,
            error: previous.phase === 'loading' ? message : previous.error,
            clientError: message,
          }));
        } finally {
          if (mode === 'refresh') {
            refreshingRef.current = false;
            if (mounted.current) setRefreshing(false);
          }
        }
      }, []);

      useEffect(() => {
        mounted.current = true;
        void load('load');
        const timer = setInterval(() => {
          if (!refreshingRef.current) void load('poll');
        }, 5000);
        return () => {
          mounted.current = false;
          requestId.current += 1;
          clearInterval(timer);
        };
      }, [load]);

      useEffect(() => {
        if (copyState === 'idle') return undefined;
        const timer = setTimeout(() => setCopyState('idle'), 2500);
        return () => clearTimeout(timer);
      }, [copyState]);

      const copy = async () => {
        if (typeof status.url !== 'string' || status.url === '') return;
        try {
          await navigator.clipboard.writeText(status.url);
          setCopyState('copied');
        } catch {
          setCopyState('failed');
        }
      };

      const view = copyForStatus(t, status);
      const canShowReady = status.phase === 'ready'
        && typeof status.publicBaseUrl === 'string'
        && typeof status.url === 'string';
      const qrSource = useMemo(() => (
        typeof status.qrSvg === 'string' && status.qrSvg !== ''
          ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(status.qrSvg)}`
          : null
      ), [status.qrSvg]);

      const children = [
        h('style', { key: 'style' }, CSS),
        h('h2', { key: 'heading', className: 'dsh-tr-heading' }, t('heading')),
        h('p', { key: 'intro', className: 'dsh-tr-intro' }, t('intro')),
      ];

      if (typeof status.clientError === 'string' && status.phase !== 'request-error') {
        children.push(h('div', {
          key: 'stale',
          className: 'dsh-tr-banner',
          role: 'alert',
        }, t('staleStatus', { error: status.clientError })));
      }

      children.push(h('div', { key: 'status', className: 'dsh-tr-card' },
        h('div', { className: 'dsh-tr-status' },
          h('span', { className: 'dsh-tr-dot', 'data-tone': view.tone, 'aria-hidden': 'true' }),
          h('div', { className: 'dsh-tr-status-text', role: 'status', 'aria-live': 'polite' },
            h('div', { className: 'dsh-tr-status-title' }, view.title),
            h('p', { className: 'dsh-tr-status-detail' }, view.detail),
            typeof status.error === 'string' && status.error !== ''
              ? h('pre', { className: 'dsh-tr-error', 'aria-label': t('technicalDetail') }, status.error)
              : null,
          ),
        ),
        h('button', {
          type: 'button',
          className: 'dsh-tr-button',
          disabled: refreshing,
          onClick: () => { if (!refreshingRef.current) void load('refresh'); },
        }, refreshing ? t('refreshing') : t('refresh')),
      ));

      if (canShowReady) {
        const copyLabel = copyState === 'copied'
          ? t('copied')
          : copyState === 'failed'
            ? t('copyFailed')
            : t('copyLink');
        const copyAnnouncement = copyState === 'copied'
          ? t('copied')
          : copyState === 'failed'
            ? t('copyFailedAnnounce')
            : '';
        const qrReady = qrSource !== null;
        const steps = [
          h('li', { key: 'install' }, t('stepInstall')),
          h('li', { key: 'enable' }, t('stepEnable')),
          h('li', { key: 'scan' }, qrReady ? t('stepScan') : t('stepOpenLink')),
        ];
        children.push(h('div', { key: 'ready', className: 'dsh-tr-ready' },
          h('div', { className: 'dsh-tr-qr-card' },
            qrReady
              ? h('img', {
                className: 'dsh-tr-qr',
                src: qrSource,
                alt: t('qrAlt'),
                width: 220,
                height: 220,
              })
              : h('div', { className: 'dsh-tr-qr-missing' }, t('qrUnavailable')),
            h('ol', { className: 'dsh-tr-steps', 'aria-label': t('stepsLabel') }, steps),
            qrReady ? h('p', { className: 'dsh-tr-caption' }, t('codeScopeNote')) : null,
          ),
          h('div', { className: 'dsh-tr-connect' },
            h('h3', { className: 'dsh-tr-subheading' }, t('readyTitle')),
            h('p', { className: 'dsh-tr-text' }, t('readyDetail')),
            h('div', { className: 'dsh-tr-url' },
              h('span', { className: 'dsh-tr-url-label' }, t('address')),
              h('code', { className: 'dsh-tr-url-value' }, status.publicBaseUrl),
            ),
            typeof status.tailnetName === 'string' && status.tailnetName !== ''
              ? h('p', { className: 'dsh-tr-text' }, t('tailnet', { name: status.tailnetName }))
              : null,
            h('div', { className: 'dsh-tr-actions' },
              h('button', {
                type: 'button',
                className: 'dsh-tr-button dsh-tr-button-primary',
                onClick: () => { void copy(); },
              }, copyLabel),
              h('button', {
                type: 'button',
                className: 'dsh-tr-button',
                'aria-expanded': showLink ? 'true' : 'false',
                onClick: () => setShowLink(value => !value),
              }, showLink ? t('hideLink') : t('showLink')),
              h('span', {
                className: 'dsh-tr-sr-only',
                role: 'status',
                'aria-live': 'polite',
              }, copyAnnouncement),
            ),
            showLink
              ? h('input', {
                className: 'dsh-tr-link-input',
                type: 'text',
                readOnly: true,
                value: status.url,
                'aria-label': t('loginLink'),
                onFocus: event => { event.currentTarget.select(); },
              })
              : null,
            h('p', { className: 'dsh-tr-warning', role: 'note' }, t('securityWarning')),
          ),
        ));
      }

      children.push(h('details', { key: 'details', className: 'dsh-tr-details' },
        h('summary', { className: 'dsh-tr-summary' }, t('howItWorks')),
        h('div', { className: 'dsh-tr-notes' },
          h('p', { className: 'dsh-tr-note' }, t('securityNote')),
          typeof status.servePort === 'number'
            ? h('p', { className: 'dsh-tr-note' }, t('cleanupNote', { port: String(status.servePort) }))
            : null,
          h('p', { className: 'dsh-tr-note' }, t('requirementsNote')),
          typeof status.gatewayPort === 'number' && typeof status.servePort === 'number'
            ? h('p', { className: 'dsh-tr-note' }, t('portsNote', {
              gatewayPort: String(status.gatewayPort),
              servePort: String(status.servePort),
            }))
            : null,
        ),
      ));

      return h('section', { className: 'dsh-tr-section' }, children);
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, { zh, en }),
          'tailscale-remote: dictionaries',
        );
        const t = ctx.locale.bind(NS);
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'tailscale-remote',
          order: 25,
          label: () => t('nav'),
          locale: NS,
        }, RemoteAccessSection));
      },
    };
  },
});
