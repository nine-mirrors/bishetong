# 毕设通环境配置清单

> 适用版本：v1.9.1（2026-12-09 工作区快照）  
> 技术栈：Vue 3 + Vite + Pinia + Element Plus / Node.js + Express 5 + Prisma / MySQL 8  
> 本清单已对照 `package.json`、锁文件、`vite.config.js`、Prisma Schema、Dockerfile、CI 与环境变量校验代码核实。

## 一、必需环境

| 软件 | 版本要求 | 验证命令 | 说明 |
| --- | --- | --- | --- |
| Node.js | `^20.19.0` 或 `>=22.12.0`，推荐 **22 LTS** | `node -v` | Vite 8 声明 `^20.19.0 \|\| >=22.12.0`；CI 与 Docker 均使用 Node 22 |
| npm | 随 Node 安装即可 | `npm -v` | 根目录和 `server/` 各有一份锁文件，需分别安装依赖 |
| MySQL | **8.0+**，推荐 8.0.x | `mysql --version` | Prisma 数据源为 `mysql`；字符集使用 `utf8mb4` |
| Git | 拉取源码与查看版本时需要 | `git --version` | 仅运行源码不是必需 |

不需要 Java、Maven、Python 或 Redis。

### 推荐端口

| 服务 | 端口 | 来源 |
| --- | --- | --- |
| Vite 开发服务器 | **5181** | `vite.config.js` |
| 后端 API | **3100** | `server/.env.example`、`docker-compose.yml` |
| Docker 前端（Nginx） | **8080** | `docker-compose.yml` |
| MySQL | **3306** | `DATABASE_URL` |

前端把 `/api` 代理到 `http://localhost:3100`；生产环境由 Nginx 将 `/api/` 转发到后端容器。

## 二、首次配置（本地开发）

### 1. 创建数据库

```sql
CREATE DATABASE bishe_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 2. 创建后端环境变量

复制 `server/.env.example` 为 `server/.env`，至少填写：

```dotenv
DATABASE_URL="mysql://root:你的密码@localhost:3306/bishe_dev"
JWT_SECRET="请替换为足够长的随机字符串"
JWT_EXPIRES_IN="7d"
PORT=3100
CORS_ORIGIN="http://localhost:5173,http://localhost:5181"
```

注意：

- `DATABASE_URL` 与 `JWT_SECRET` 必填，缺失时后端拒绝启动。
- 数据库密码中的 `@`、`#`、`:`、`/` 等特殊字符必须 URL 编码，例如 `@` 写成 `%40`。
- 未设置 `PORT` 时后端代码默认使用 `3000`；请显式设为 `3100`，与前端代理一致。
- `.env` 含密钥，不应提交或打入源码包；交付包只保留 `.env.example`。

### 3. 安装依赖、建表、写入演示数据

在项目根目录逐条执行（Windows PowerShell 不要使用 bash 的 `&&` 串联）：

```powershell
npm install
npm --prefix server install
npm --prefix server run db:push
npm --prefix server run db:seed
```

`db:seed` 会重建演示账号与业务数据，并写入/补齐 `server/uploads/seed` 下的演示文档。

### 4. 启动

打开两个终端，均以项目根目录为工作目录：

```powershell
# 终端 A：后端，热更新
npm run server
```

```powershell
# 终端 B：前端
npm run dev
```

访问 <http://localhost:5181>。健康检查：<http://localhost:3100/api/health>。

### 5. 演示账号

密码均为 `123456`：

| 角色 | 邮箱 |
| --- | --- |
| 学生 | `student@demo.edu` |
| 导师 | `advisor@demo.edu` |
| 盲审导师 | `advisor2@demo.edu` |
| 教务 | `admin@demo.edu` |

其他学生账号见 README。个人中心入口位于左侧导航和左下角用户信息区。

## 三、可选服务与环境变量

完整模板见 `server/.env.example`。以下项目不配置不影响主流程：

| 能力 | 变量 | 未配置时 |
| --- | --- | --- |
| 阿里云 OSS | `OSS_REGION`、`OSS_BUCKET`、`OSS_ACCESS_KEY_ID`、`OSS_ACCESS_KEY_SECRET`、`OSS_ENDPOINT`、`OSS_PREFIX` | 使用本地 `server/uploads` |
| 千问 AI | `QWEN_API_KEY`、`QWEN_BASE_URL`、`QWEN_MODEL` | 不可真实模型对话；AI 助教使用内置规则 |
| DeepSeek | `DEEPSEEK_API_KEY`、`DEEPSEEK_BASE_URL`、`DEEPSEEK_MODEL` | 同上 |
| AI 渠道选择 | `AI_PROVIDER=qwen` 或 `deepseek` | 自动选择已配置 Key 的渠道 |
| SMTP 邮件 | `SMTP_HOST`、`SMTP_PORT`、`SMTP_SECURE`、`SMTP_USER`、`SMTP_PASS`、`SMTP_FROM`、`MAIL_OVERRIDE_TO` | 仅保留站内通知 |
| RFC 3161 时间戳 | `TSA_URL` | 归档时尝试默认 DigiCert TSA；无外网时可能失败，不影响本地归档内容生成 |

AI 流式接口使用 SSE。Nginx 已配置 `X-Accel-Buffering: no`，服务端每 15 秒发送注释心跳；若在校验严格的企业网关后部署，仍需确认网关允许长时间 POST 流式响应。

## 四、Docker 一键启动（可选）

需要 Docker Desktop / Docker Compose。在项目根目录 `.env`（不是 `server/.env`）设置：

```dotenv
MYSQL_ROOT_PASSWORD=请替换为强密码
JWT_SECRET=请替换为随机长字符串
```

两个变量均为必填，未设置时 Compose 直接报错。然后执行：

```powershell
docker compose up -d --build
# 首次写入演示数据（可选）
docker compose exec server npm run db:seed
```

- 前端：<http://localhost:8080>
- 后端健康检查：<http://localhost:3100/api/health>
- MySQL 与上传文件分别使用命名卷 `mysql_data`、`uploads`。
- 当前容器启动使用 `prisma db push`，仅适合演示/比赛初始化；生产应改用 `prisma migrate deploy`。

## 五、测试与构建环境

| 用途 | 命令 | 额外要求 |
| --- | --- | --- |
| 前端 lint | `npm run lint` | 无 |
| 前端单元测试 | `npm run test:unit` | jsdom，无需浏览器 |
| 后端测试 | `npm test` | 多数使用 mock，不依赖真实数据库 |
| 生产构建 | `npm run build` | 无 |
| E2E | `npm run test:e2e` | 首次需 `npx playwright install chromium firefox webkit`；需可用的 MySQL 与种子数据 |
| 并发测试 | `npm run test:concurrency` | 需真实数据库与演示数据 |
| 演示数据自检 | `npm run db:check` | 需数据库与 `server/uploads` 文件 |

本地已启动服务时，如环境中存在 `CI=true`，Playwright 会拒绝复用 3100 端口的现有后端。本地验收可在当前 PowerShell 会话执行 `$env:CI=''` 后重跑；CI 环境仍由流水线自行启动服务。

## 六、本机实测（2026-12-09）

| 项目 | 实测 |
| --- | --- |
| Node / npm | v24.16.0 / 11.6.2，满足声明范围 |
| MySQL | 8.0.43，服务运行中，3306 监听正常 |
| Docker / Git | 29.8.2 / 2.54.0 |
| 前端依赖 | 已安装；实际解析版本见两份锁文件 |
| 演示数据 | 15 张表均有记录，8 条文档与磁盘文件匹配 |

## 七、打包与迁移说明

源码压缩包不包含：

- `node_modules/`、`server/node_modules/`
- `dist/`、测试报告与浏览器缓存
- 真实 `.env`、根目录 `.env`
- `.git/`
- 运行期上传文件（`server/uploads/` 仅保留可由种子脚本重建的 `seed/` 演示文件）

迁移到新电脑后，按本文第二节执行即可。不要把旧电脑的 `.env` 直接发给无关人员；如需迁移密钥，应通过安全渠道单独传递。
