# 2026-12-08 生产部署验收

部署地址：https://config.hufu.io/。代码位于 `/Users/ray/work/flon/dapps/hufu-config`。

## 实际部署

- a3：`/data/hufu-config/releases/v0.1.0`，容器 `hufu-config-web-1`，仅监听回环 `127.0.0.1:20118`。
- gw：`hufu-config-tunnel.service` 已启用；本地 `18118` 转发至 a3 `20118`，nginx 独立虚拟主机接入。
- a3 已有受限隧道公钥授权增加且仅增加 `permitopen="127.0.0.1:20118"`，保留原有限制和其他转发目的地。修改前备份：`~/.ssh/authorized_keys.before-hufu-config-20261208`。
- 已签发独立 Let's Encrypt 证书，有效期至 2027-03-08；沿用 Certbot 定时续期和 nginx reload hook。
- HTTP 301 跳转 HTTPS；首页、CSS、JS 返回 200，模块 MIME 为 `text/javascript`；CSP、no-store、nosniff、HSTS 生效。

## 验证

- 主网 chain ID：`d4019d7d8633a337973408c6c00e5c4888933ad1b6ce10edddea8145317d8d12`。
- 验收读取到 `global.admin=flonian`、`config_version=146`。
- 全部 13 张表完整读取成功：dapps 11、categories 5、homedapps 3、banners 11、splashes 2、networks 40、netgroups 12、assettokens 27、tokens 7、features 6、pqbfees 1、tradebases 1、global 1。
- 7 项单元测试通过，覆盖 uint64 精度、ABI 参数范围、表操作映射、交易授权与目标、Spark/旧 Banner 兼容、分页及提交前权限检查。
- Chromium 正式 URL 测试通过：390px 手机 / 1280px 桌面无横向溢出、真实 RPC 读取、只读访问、编辑表单、变更预览、模拟钱包取消、提交前切换账户拦截、搜索与配置表切换，无 JavaScript 未捕获异常。
- 检查并兼容节点返回的 `0/1` 布尔字段，避免编辑回显时误关闭已有配置。

未进行真实钱包签名或任何链上写入。管理员应在 HuFu 内打开正式 URL 完成最终真实设备验收。
