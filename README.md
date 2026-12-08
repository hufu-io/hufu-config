# HuFu Config H5 DApp

FullOn 主网 `hufu.config` 合约管理工具。正式地址：**https://config.hufu.io/**。

在 HuFu 中选择 **FullOn 主网**钱包，打开上述地址并点击「连接 HuFu」。普通浏览器可只读访问、搜索、导出；链上管理员或 `hufu.config` 合约账户可提交管理交易。管理员从链上 `global` 实时读取，不硬编码。连接流程参考 numguess DApp：通过原生 `HuFuJSProvider` 准备 FullOn 链，轮询等待 provider 注入，取得账户后使用有超时的 RPC 核对主网。按钮显示连接进度，账户选择与网络查询失败可重试。连接后点击右上角账户名打开下拉菜单，查看权限、主网、配置版本、链上管理员和合约浏览器入口，并可切换账户或断开连接。正文直接展示配置列表；目录分为内容管理、网络与资产、系统设置。手机端目录默认展开，可点击收起；桌面保留分组侧栏。仅识别到 FLON 链族并不视为主网验证通过。每次写入依次核对主网 chain ID、钱包账户、链上管理员、配置版本及 ABI，展示变更后调用 `window.HuFu.transact`，由钱包确认、签名和广播。

支持 DApp 目录、分类、首页推荐、Banner、启动页、网络节点、网络分组、跨链资产、FullOn 代币、功能开关、PQB 费用、交易入口、全局配置；包含 Spark 专用更新、批量资产、DApp 分组调整、更换管理员和递增配置版本。受合约限制的记录不能删除。Spark 100/101 使用 `setspark`，其他网络使用 `setnetwork`。无需服务端账户或私钥。

## 本地开发与验证

依赖 Node.js 22+，无第三方运行时依赖、无需安装包或构建。

```sh
node scripts/serve.mjs        # http://127.0.0.1:4178
node --test test/*.test.mjs
node --check public/app.mjs
node --check public/core.mjs
```

`test/abi.fixture.json` 是 2026-12-08 读取的主网 ABI，仅用于测试；页面每次启动从主网读取当前 ABI。所有 uint64 采用十进制字符串，避免 JavaScript 大整数精度丢失。可选布尔扩展（如交易入口 enable）提供启用、停用和保留原设置三态选择，保留原设置时不传该字段。导出会读取当前表全部分页，搜索只针对已加载记录。

浏览器回归脚本使用已启动的本地 Chromium CDP，不使用真实钱包或私钥，只注入模拟原生桥接及延迟注入的 request-only 钱包，并在提交阶段返回取消。脚本验证线上数据、手机和桌面布局、只读权限、表单与预览、取消和账户切换拦截：

```sh
# 在本地启动测试 Chromium（替换为自己的 Chromium 路径）
"/path/to/chrome" --headless --remote-debugging-port=9228 about:blank
BASE_URL=http://127.0.0.1:4178/ node scripts/browser-check.mjs
# 正式站点回归
BASE_URL=https://config.hufu.io/ node scripts/browser-check.mjs
```

截图位于被 Git 忽略的 `test-artifacts/`。浏览器测试要求主网管理员仍为测试中的 `flonian`；管理员发生变更时应更新测试夹具。脚本从不广播真实交易。

## 部署

现有入口链路：`config.hufu.io → Cloudflare → gw nginx:443 → gw 127.0.0.1:18118 → SSH → a3 127.0.0.1:20118 → nginx:8080`。

- a3 文件：`/data/hufu-config/releases/v0.1.6/`；Docker Compose 项目 `hufu-config`，容器 `hufu-config-web-1`。
- a3 配置：`deploy/compose.yaml`、`deploy/a3.nginx.conf`，静态文件只读挂载，容器使用非 root 用户并丢弃所有 capabilities。
- gw 虚拟主机：`/etc/nginx/conf.d/config.hufu.io.conf`，来源 `deploy/gw.conf`。
- gw 转发：`hufu-config-tunnel.service`，来源 `deploy/gw-tunnel.service`；使用服务器上已有的受限隧道密钥，不存储在仓库。
- gw 证书：`/etc/letsencrypt/live/config.hufu.io/`，Certbot 自动续期，现有 deploy hook 重载 nginx。
- 静态页面与脚本全部 `Cache-Control: no-store`。CSP 仅允许本站脚本和 `https://n4.flon.network` 的 RPC 请求。

后续部署应复制 `public/` 和 `deploy/` 到新的版本目录，验证后以相同 Compose 项目名切换：

```sh
cd /data/hufu-config/releases/<release>
docker compose -p hufu-config -f deploy/compose.yaml config --quiet
docker compose -p hufu-config -f deploy/compose.yaml up -d
curl -fI http://127.0.0.1:20118/
```

回滚时在上一个版本目录执行相同 `docker compose ... up -d`。gw 仅在代理或转发配置变化时需要更新，先 `nginx -t` 再 reload。

## 验收边界

当前已完成主网只读验证、单元测试、正式站点浏览器模拟钱包回归及 HTTPS/代理验证。未使用真实 HuFu 管理员钱包签名，未修改链上配置；真实设备钱包签名、广播与链上最终确认需由管理员完成。界面明确区分广播回执与链上确认，不将钱包返回的交易 ID 视作最终不可逆确认。
