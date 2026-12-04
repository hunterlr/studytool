# 部署说明（Linux + Caddy + systemd）

这只写「上线要补的东西」，本地开发照根目录 `README.md` 跑。

## 1. 环境变量

复制 `.env.example` 到 `/opt/studytool/server/.env`，至少改这四项：

- `DATABASE_URL`：生产库账号，不要用 root
- `JWT_SECRET`：至少 32 位随机串（服务端启动会检查长度）
- `HOST=127.0.0.1`：只监听本机，由 Caddy 反代
- `TRUST_PROXY=true`：让限流按真实客户端 IP 计数

生产不允许 `ALLOW_DEV_LOGIN=true`，启动会直接退出。

## 2. 服务

```bash
sudo cp deploy/studytool-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now studytool-api
journalctl -u studytool-api -f
```

日志走 stdout，由 journald 收；轮转用 journald 自带的：

```bash
sudo mkdir -p /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=500M\nSystemMaxFileSize=50M\n' | \
  sudo tee /etc/systemd/journald.conf.d/studytool.conf
sudo systemctl restart systemd-journald
```

## 3. Caddy

```bash
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddyfile 里已经带了安全响应头和 `X-Forwarded-For`；`/files/public` 可以直接由 Caddy 托管，减轻 Node 压力。

## 4. 备份

```bash
sudo cp deploy/backup.sh /opt/studytool/deploy/ && sudo chmod +x /opt/studytool/deploy/backup.sh
sudo crontab -e
# 每天 03:20 备份，保留 14 天
20 3 * * * /opt/studytool/deploy/backup.sh >> /var/log/studytool-backup.log 2>&1
```

`backup.sh` 用 `mysqldump --single-transaction`，不会锁表；备份文件权限 600。

## 5. 清理没人引用的图片

上传后放弃录入、编辑换图会留下孤儿文件：

```bash
# 每天 04:10 清掉超过 24 小时且没有错题引用的图
10 4 * * * cd /opt/studytool/server && /usr/bin/node tools/cleanup-orphan-files.mjs 24 >> /var/log/studytool-cleanup.log 2>&1
```

## 6. 小程序生产构建

`app/.env.production`（不要提交）必须写：

```
VITE_API_BASE_URL=https://你的域名/api/v1
VITE_PUBLIC_BASE_URL=https://你的域名
VITE_ALLOW_DEV_LOGIN=false
```

没配就构建，客户端会提示「这个版本还没配置服务器地址」，不会静默连 127.0.0.1。

## 7. 发布前检查

- `curl https://你的域名/api/v1/healthz` 返回 `{"status":"ok","db":"ok"}`
- 关掉开发登录后，用真机微信登录一次
- 上传一张图，确认 `/files/:id` 只有本家庭 token 能下
- 连续请求 11 次登录，确认返回 429 且提示中文