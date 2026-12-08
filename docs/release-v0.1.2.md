# v0.1.2

修复在 HuFu 内点击连接无响应的问题。

- 按 numguess 的原生准备流程调用 `HuFuJSProvider.HuFuSwitchChain('FLON')` / `HuFuGetChain()`，处理原生回调并等待 provider 延迟注入，不再仅依赖 `flonChainLoaded`。
- 先取得账户，再确认主网；兼容仅提供 `request` 的 provider 和多种账户返回结构。
- 连接按钮立即显示进度并阻止重复点击；账户选择与网络查询有超时错误提示。
- 原生回调在结束后恢复；签名前不重新打开切链选择器，仍核验实际 Chain ID、管理员和配置版本。不会把仅有 FLON 链族的信息当成主网认证。

验证：13 项单元测试及浏览器回归通过，包括原生桥接单独存在、延迟注入、request-only RPC、回调清理、查询挂起超时、主网拦截、表单预览和模拟钱包取消。真实 HuFu 设备确认仍需用户验收，未执行链上写入。

生产部署：a3 `/data/hufu-config/releases/v0.1.2`，经 gw 提供 https://config.hufu.io/。
