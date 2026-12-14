# 毕设通（bishetong）存量梳理与优化建议

| 项目 | 内容 |
| --- | --- |
| 审查对象 | `nine-mirrors/bishetong`，默认分支 `main` |
| 审查基线 | commit `7930e7a`（工作区 HEAD、本地 `main`、`origin/main` 三者同一提交；当前检出分支 `trae/agent-517c954bf735f959`） |
| 审查方式 | 只读静态审查：通读源码、配置、测试、CI 与文档；未修改任何代码，未提交/推送/部署 |
| 未验证项 | 仓库内无 `node_modules`，本次**未执行** lint / 单测 / E2E / 构建；相关结论均来自源码与配置证据 |
| 代码规模 | `src/` 15651 行（JS/Vue，另 `style.css` 748 行）、`server/src` 3761 行、`server/prisma` 1844 行（含 seed 1463 行） |
| 报告路径 | `/workspace/bishetong-we4qmwe3/docs/architecture-review-2026-12-14.md` |

---

## 0. 一页结论

**项目定位**：面向本科毕业设计的三角色（学生 / 导师 / 教务）全流程管理系统，覆盖「选题申请 → 立项 → 任务书 → 指导记录 → 里程碑 → 合规 → 成绩 → 签章归档 → 盲审 → 优秀论文」闭环，工程完成度明显高于普通课程设计。

**五个关键判断**：

1. **骨架清晰，但单文件职责过载**：`server/src/routes/project.routes.js` 一个文件承载 27 个接口（全站 69 个业务接口的 39%）、8 个业务域、1032 行（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L1-L1032)）。前端 11 个 `.vue` 超过 600 行，违反仓库自定规范（[CLAUDE.md](file:///workspace/bishetong-we4qmwe3/CLAUDE.md#L288)）。
2. **存在 3 个可直接复现的功能缺陷**：教务发布课题会把课题导师记成教务本人；归档按钮前置条件与后端不一致（漏教务签名）；归档与阶段推进两个入口对 `ARCHIVED` 的约束不一致。
3. **业务规则多处复制，已具备漂移条件**：成绩公式、等级阈值、风险权重、合规权重、阶段中文名、角色数据范围在前后端/多文件重复出现（证据见 3.2），任一处改动都可能造成前后端不一致。
4. **性能瓶颈集中在"一次性全量加载"**：看板、优秀论文候选、归档、合规接口会把项目及其文档（含 `LongText` 正文）、签名图（base64）整批读入内存；上传解析在请求内同步执行。
5. **测试覆盖"纯函数厚、业务薄"**：后端 40 个用例中 13 个是 HTTP 装配/鉴权、27 个是纯函数，**0 个**覆盖立项、成绩、归档、盲审等写路径；前端 18 个用例无页面级测试；E2E 仅 3 条（[e2e/app.spec.js](file:///workspace/bishetong-we4qmwe3/e2e/app.spec.js#L30-L79)）。这是后续改造最大的不确定来源。

**风险热力表**（严重度 × 修复紧迫度）：

| 区域 | 严重度 | 紧迫度 | 说明 |
| --- | --- | --- | --- |
| 数据库演进（无 migrations） | 高 | 高 | 生产靠 `db push`，改表有丢数据风险 |
| 业务规则重复 | 中高 | 高 | 改权重/阈值需同步 3–5 处 |
| 写路径测试缺失 | 中高 | 高 | 任何重构都无法自动验证 |
| project 路由过载 | 中 | 中 | 改动冲突面大、评审成本高 |
| 大字段/全量查询 | 中 | 中 | 数据量上千后开始明显 |
| 前端列表页重复 | 低中 | 中 | 维护成本，不影响运行 |
| 安全加固（CSP、限流） | 中 | 低中 | 演示可用，公网需补 |

---

## 1. 项目现状清单

### 1.1 定位与业务闭环

- 三角色：`STUDENT / ADVISOR / ADMIN`（[schema.prisma](file:///workspace/bishetong-we4qmwe3/server/prisma/schema.prisma#L11-L15)）。
- 项目五阶段状态机：`TOPIC → PROPOSAL → MIDTERM → DEFENSE → ARCHIVED`（[project.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/project.service.js#L16-L20)）。
- 15 张业务表：用户、课题、申请、项目、里程碑、文档、通知、审计、任务书、指导记录、成绩、签名、归档、盲审、优秀论文（[schema.prisma](file:///workspace/bishetong-we4qmwe3/server/prisma/schema.prisma#L85-L381)）。

### 1.2 技术栈（含证据）

| 层 | 选型 | 证据 |
| --- | --- | --- |
| 前端 | Vue 3.5 + Vite 8 + Pinia 3 + Vue Router 5 + Element Plus 2.14（按需引入） | [package.json](file:///workspace/bishetong-we4qmwe3/package.json#L20-L39)、[vite.config.js](file:///workspace/bishetong-we4qmwe3/vite.config.js#L9-L13) |
| 后端 | Node 22 + Express 5 + Prisma 6 | [server/package.json](file:///workspace/bishetong-we4qmwe3/server/package.json#L17-L33) |
| 数据库 | MySQL 8（utf8mb4） | [schema.prisma](file:///workspace/bishetong-we4qmwe3/server/prisma/schema.prisma#L6-L9)、[docker-compose.yml](file:///workspace/bishetong-we4qmwe3/docker-compose.yml#L7-L22) |
| 鉴权 | JWT + 每请求查库校验 `isActive` / `tokenVersion` | [auth.js](file:///workspace/bishetong-we4qmwe3/server/src/middlewares/auth.js#L11-L40) |
| 文件 | Multer 内存 + 魔数校验；本地磁盘 / OSS 私有桶，鉴权后转发 | [upload.js](file:///workspace/bishetong-we4qmwe3/server/src/config/upload.js#L22-L110)、[storage.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/storage.service.js#L50-L135) |
| 可选外部 | OSS、千问/DeepSeek、SMTP、RFC3161 TSA | [env.js](file:///workspace/bishetong-we4qmwe3/server/src/config/env.js#L24-L56) |
| 测试 | Vitest + jsdom；node:test；Playwright | [vitest.config.js](file:///workspace/bishetong-we4qmwe3/vitest.config.js#L12-L20)、[server/package.json](file:///workspace/bishetong-we4qmwe3/server/package.json#L14)、[playwright.config.js](file:///workspace/bishetong-we4qmwe3/playwright.config.js#L15-L19) |

### 1.3 目录结构与规模

| 目录 | 文件数 | 行数 | 职责 | 证据 |
| --- | --- | --- | --- | --- |
| `src/app` | 4 | 1395 | 路由守卫、主布局、页面标题、进度条 | `wc -l` 统计 |
| `src/features` | 27 | 11120 | 9 个业务模块，页面 + 项目子组件 | 同上 |
| `src/shared` | 28 | 2853 | API 封装、字典、格式化、通用组件 | 同上 |
| `src/stores` | 3 | 194 | auth、notification | 同上 |
| `server/src/routes` | 15 | 2842 | 15 个路由模块、69 个业务接口 | [app.js](file:///workspace/bishetong-we4qmwe3/server/src/app.js#L61-L79) |
| `server/src/services` | 11 | 约 920 | 风险、合规、归档、文档、存储、AI 等 | 同上 |
| `server/src/middlewares` | 5 | 141 | 鉴权、错误、限流、安全头、异步包装 | 同上 |
| `server/prisma` | 2 | 1844 | schema（381 行）+ seed（1463 行） | 同上 |
| `server/test` | 7 | 522 | 40 个用例 | 同上 |
| `e2e` | 1 | 79 | 3 条端到端用例 | 同上 |

值得注意的"体积热点"：

| 文件 | 行数 |
| --- | --- |
| [MainLayout.vue](file:///workspace/bishetong-we4qmwe3/src/app/layouts/MainLayout.vue#L1-L1189) | 1189 |
| [LoginView.vue](file:///workspace/bishetong-we4qmwe3/src/features/auth/LoginView.vue#L1-L862) | 862 |
| [DashboardView.vue](file:///workspace/bishetong-we4qmwe3/src/features/dashboard/DashboardView.vue#L1-L757) | 757 |
| [TopicListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/topic/TopicListView.vue#L1-L711) | 711 |
| [AiCopilot.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/AiCopilot.vue#L1-L704) | 704 |
| [GradePanel.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/components/GradePanel.vue#L1-L697) | 697 |
| [ProjectDetailView.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/ProjectDetailView.vue#L1-L657) | 657 |
| [UserListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/admin/UserListView.vue#L1-L648) | 648 |
| [CustomCursor.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/CustomCursor.vue#L1-L629) | 629 |
| [ProjectListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/ProjectListView.vue#L1-L601) | 601 |
| [ApplicationListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/application/ApplicationListView.vue#L1-L568) | 568 |

仓库自定单文件上限为 600 行（[CLAUDE.md](file:///workspace/bishetong-we4qmwe3/CLAUDE.md#L288)），以上 11 个文件全部超标。

### 1.4 构建与运行

- 前端：`npm run dev`（Vite，端口 5181，`/api` 代理到 `http://localhost:3100`）——[vite.config.js](file:///workspace/bishetong-we4qmwe3/vite.config.js#L32-L51)。
- 后端：`npm run server` → `node --watch src/index.js`，默认端口取 `PORT`——[server/package.json](file:///workspace/bishetong-we4qmwe3/server/package.json#L7-L8)。
- 数据库初始化：`npm --prefix server run db:push` + `db:seed`（seed 后自动跑 `scripts/check-data.mjs`）——[server/package.json](file:///workspace/bishetong-we4qmwe3/server/package.json#L9-L13)。
- 容器：MySQL + server + nginx 三容器；server 启动即执行 `prisma db push`——[docker-compose.yml](file:///workspace/bishetong-we4qmwe3/docker-compose.yml#L24-L51)。
- 质量门禁：lint / 前端单测 / 后端测试 / 并发测试 / E2E / build——[.github/workflows/ci.yml](file:///workspace/bishetong-we4qmwe3/.github/workflows/ci.yml#L11-L163)。

**运行方式上的 4 个坑（都会让新接手的同学多花时间）**：

1. **默认端口不一致**：`env.js` 默认 `3000`（[env.js](file:///workspace/bishetong-we4qmwe3/server/src/config/env.js#L12)），README 写"默认 3100"（[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L60)），前端代理写死 3100（[vite.config.js](file:///workspace/bishetong-we4qmwe3/vite.config.js#L47)）。不复制 `.env` 直接起后端，前端必然 404/超时。
2. **无数据库迁移目录**：`server/prisma` 只有 `schema.prisma` 与 `seed.js`，全靠 `prisma db push`（[docker-compose.yml](file:///workspace/bishetong-we4qmwe3/docker-compose.yml#L42)、[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L179)）。
3. **Docker 镜像缺 `scripts/`**：`server/Dockerfile` 只 `COPY prisma` 与 `COPY src`（[server/Dockerfile](file:///workspace/bishetong-we4qmwe3/server/Dockerfile#L9-L17)），但 `db:seed` 第二步依赖 `scripts/check-data.mjs`（[server/package.json](file:///workspace/bishetong-we4qmwe3/server/package.json#L11)）。README 指导的 `docker compose exec server npm run db:seed`（[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L176)）会在"数据已写入、自检报错"处失败。
4. **文档数字过期**：README 与测试报告写"前端 16 个用例"（[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L142)、[docs/test-report.md](file:///workspace/bishetong-we4qmwe3/docs/test-report.md#L17)），实际为 18 个 `it()`；测试报告 F-05 写"回到课题中心"（[docs/test-report.md](file:///workspace/bishetong-we4qmwe3/docs/test-report.md#L35)），实际跳 403 错误页（[router.js](file:///workspace/bishetong-we4qmwe3/src/app/router.js#L126-L132)）。

---

## 2. 模块边界、调用关系与耦合点

### 2.1 分层与依赖方向

```
Vue 视图 (features/*.vue)
   │  只通过 shared/api/*.js 发起请求（未发现组件内直接 fetch，除 request.js 自身）
   ▼
shared/api/request.js ── localStorage(bishe_token) ── stores/auth.js（双源，见 C2）
   │  HTTP /api/*
   ▼
server/src/app.js（限流 → 安全头 → CORS → JSON → 15 个 Router）
   │
   ├─ middlewares/authenticate（每请求查 user 表）
   ├─ routes/*.routes.js（校验 + 编排 + 直接写库）
   ├─ services/*.js（纯函数：risk / compliance / excellent / archive；有状态：storage / document / ai / mail / notification / timestamp）
   └─ lib/prisma.js（单例）
```

**关键结构事实**：

- 路由层**既做编排又直接操作 Prisma**，没有 repository/service 中间层；`services/` 里除 risk/compliance/excellent/archive 是纯函数外，其余都是"工具型"服务。
- 69 个业务接口中 `project.routes.js` 占 27 个（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L98-L1030)），实际包含：项目列表/详情/动态、阶段推进、批量催办、文档上传/列表/下载/解析、任务书、指导记录、成绩、合规、签名、归档，共 8 个业务域。
- 前端为"页面自取数"模式：每个 View 在 `onMounted` 自行拉接口，无页面级缓存/共享 store（仅 auth、notification 有 store）。

### 2.2 后端模块职责表

| 路由文件 | 接口数 | 职责 | 备注 |
| --- | --- | --- | --- |
| [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L1-L1032) | 27 | 项目全生命周期 | 过载，见 S1 |
| [blindReview.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/blindReview.routes.js#L1-L278) | 8 | 盲审抽检 + 匿名评阅 | 抽签逻辑与 HTTP 混写 |
| [user.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/user.routes.js#L1-L137) | 4 | 账号 CRUD | — |
| [topic.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/topic.routes.js#L1-L154) | 4 | 课题 + 申请入口 | 缺编辑/关闭 |
| [excellent.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/excellent.routes.js#L1-L180) | 4 | 评优 | 全量加载，见 P3 |
| [auth.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/auth.routes.js#L1-L103) | 4 | 注册/登录/me/改密 | — |
| [notification.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/notification.routes.js#L1-L64) | 3 | 站内通知 | — |
| [export.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/export.routes.js#L1-L157) | 3 | CSV 导出 | — |
| [ai.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/ai.routes.js#L1-L140) | 3 | AI 对话/辅助 | 规则文案硬编码 |
| [milestone.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/milestone.routes.js#L1-L96) | 2 | 提交/批阅 | 无阶段校验，见 F9 |
| [mail.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/mail.routes.js#L1-L44) | 2 | SMTP 自检 | — |
| [application.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/application.routes.js#L1-L185) | 2 | 审核 + 自动立项 | 全仓最严谨的事务 |
| [stats.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/stats.routes.js#L1-L164) | 1 | 看板聚合 | 全量内存聚合 |
| [search.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/search.routes.js#L1-L70) | 1 | 全局搜索 | — |
| [log.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/log.routes.js#L1-L38) | 1 | 审计查询 | — |

### 2.3 三条关键调用链（改造时最需要理解）

**链路 A：申请 → 审核 → 立项 → 生成里程碑**

1. 学生 `POST /api/topics/:id/apply`：校验课题开启、重复申请、已有在研项目、名额（[topic.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/topic.routes.js#L105-L152)），写申请后发通知 + 审计（`notify` / `writeLog`，非事务）。
2. 导师/教务 `PUT /api/applications/:id/review`：单事务内 `FOR UPDATE` 锁课题行、学生行、申请行，复查名额与"一人一项目"，更新申请、建项目、建 3 个里程碑、满额关课题、通知、审计（[application.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/application.routes.js#L107-L179)）。
3. 里程碑模板在 [project.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/project.service.js#L2-L14)，固定 +30/+60/+90 天。

**链路 B：提交 → 批阅**

学生 `PUT /api/milestones/:id/submit`（[milestone.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/milestone.routes.js#L13-L51)）→ 状态 `SUBMITTED` → 通知导师；导师 `PUT /api/milestones/:id/review`（[milestone.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/milestone.routes.js#L53-L94)）→ `APPROVED/REJECTED` → 通知学生。
注意：阶段推进是**独立的人工动作**（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L192-L219)），里程碑通过不会自动推进阶段。

**链路 C：成绩 → 签名 → 归档**

1. `PUT /api/projects/:id/grade` 计算总评（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L641-L699)）。
2. `POST /api/projects/:id/grade/publish` 仅教务，发布后锁定（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L701-L731)）。
3. 三方签名 `POST /api/projects/:id/signatures`（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L781-L829)）。
4. `POST /api/projects/:id/archive`：校验成绩已发布 + 三角色签名齐全 → 生成 HTML（[archive.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/archive.service.js#L25-L156)）→ SHA-256 → 申请 TSA → 单事务写归档、置 `ARCHIVED/COMPLETED`、通知、审计（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L903-L994)）。

### 2.4 六个关键耦合点

| ID | 耦合点 | 证据 | 影响 |
| --- | --- | --- | --- |
| C1 | 成绩公式与等级阈值前后端各一份 | 服务端 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L49-L71) 与 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L661-L678)；前端预览 [GradePanel.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/components/GradePanel.vue#L85-L101) | 调整权重/等级需改两处，前端"预览总评"可能与落库值不一致 |
| C2 | Token 双源：store 与 request 各自读写 localStorage | [auth.js](file:///workspace/bishetong-we4qmwe3/src/stores/auth.js#L8-L44)、[request.js](file:///workspace/bishetong-we4qmwe3/src/shared/api/request.js#L17-L27) | 登出/401 清理逻辑分散，多标签页状态可能不同步 |
| C3 | 前端字典与 Prisma 枚举手工同步 | [dict.js](file:///workspace/bishetong-we4qmwe3/src/shared/types/dict.js#L2-L117) vs [schema.prisma](file:///workspace/bishetong-we4qmwe3/server/prisma/schema.prisma#L11-L83) | 新增枚举值前端会取到 `undefined`（如 `PROJECT_PHASE[unknown].label`，[ProjectDetailView.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/ProjectDetailView.vue#L211)） |
| C4 | 角色数据范围（scope）复制 4 份 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L104-L109)、[stats.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/stats.routes.js#L31)、[export.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/export.routes.js#L41)、[search.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/search.routes.js#L26-L31) | 新增角色/调整可见范围需改 4 处，易漏导致越权 |
| C5 | 业务规则文案与常量三处并存 | [risk.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/risk.service.js#L5-L10)、[compliance.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/compliance.service.js#L23-L68)、[excellent.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/excellent.service.js#L2-L6)；文案重复于 [ai.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/ai.routes.js#L23-L32) 与 [AiCopilot.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/AiCopilot.vue#L129-L170) | 规则改一次，AI 回答就可能开始"教错" |
| C6 | 列表页状态机（URL ↔ 查询 ↔ 分页）复制 6 份 | [TopicListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/topic/TopicListView.vue#L36-L61)、[ProjectListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/ProjectListView.vue#L33-L61)、[ApplicationListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/application/ApplicationListView.vue#L26-L43)、[UserListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/admin/UserListView.vue#L32-L60)、[AuditLogView.vue](file:///workspace/bishetong-we4qmwe3/src/features/admin/AuditLogView.vue#L20-L40)、[NotificationListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/notification/NotificationListView.vue#L28-L45) | 约 6×60 行的同构逻辑，行为差异（是否 `trim`、是否重置页码）已出现 |

---

## 3. 风险与问题清单

> 严重度：**P0** 阻断/数据错误；**P1** 明显缺陷或高维护成本；**P2** 体验/加固。
> 证据索引：表格中的链接文本为文件名，链接目标含绝对路径与行号；离线阅读可按 ID 查文末「附录 A：证据索引（纯文本定位）」。

### 3.1 功能性缺陷

| ID | 级别 | 现象 | 证据 | 影响 | 建议 |
| --- | --- | --- | --- | --- | --- |
| F1 | **P0** | 教务发布课题时 `advisorId` 被写成教务本人；审核通过后项目的 `advisorId` 也是教务账号 | [topic.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/topic.routes.js#L81-L98)（`advisorId: req.user.id`）；立项继承 [application.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/application.routes.js#L144-L153)；前端教务可点"发布课题" [TopicListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/topic/TopicListView.vue#L238) | 项目"导师"变成教务，导师看板/导师负载/盲审回避全部失真；学生看到的导师信息错误 | 二选一：① 仅允许 ADVISOR 发布；② 保留教务代发，但请求体增加 `advisorId` 并校验目标为在用导师 |
| F2 | P1 | 归档按钮在学生+导师签名后即可点击，但后端要求学生/导师/**教务**三方签名 | 前端 `canArchive` 只含两项 [ArchivePanel.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/components/ArchivePanel.vue#L62-L65)、清单也只列三项 [ArchivePanel.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/components/ArchivePanel.vue#L258-L267)；后端三角色校验 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L931-L934) | 教务未签时点击必然 409，用户被"绿灯"误导 | 前端补 `hasAdmin` 与第四项清单；归档前置条件抽成前后端同源常量 |
| F3 | P1 | `ARCHIVED` 有两条入口且约束不同：`PATCH /phase` 只校验"逐级 +1"，不要求归档件存在；`POST /archive` 直接把阶段置为 `ARCHIVED`，可跨阶段跳转 | 逐级校验 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L203-L207)；归档直写 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L959-L962) | 可能出现"阶段已归档但无归档件"或"从 MIDTERM 直接归档"；数据不可自解释 | 状态机只保留一个写入口：`PATCH /phase` 禁止进入 `ARCHIVED`；`/archive` 内部按 `PHASE_ORDER` 校验前置阶段 |
| F4 | P1 | 阶段推进不写审计日志、不发通知，与其他写操作不一致 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L192-L219) 无 `writeLog`；对照 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L470-L475) | 审计链缺环，"谁把项目推到答辩"无法追溯 | 阶段推进纳入 `$transaction` + `writeLog` + 通知 |
| F5 | P1 | 事务内 `notify()` 会立即触发邮件发送，可能"邮件已发、事务已回滚" | [notification.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/notification.service.js#L35-L40)；使用处 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L944-L984) | 归档失败但学生/导师收到成功邮件；对账困难 | `notify` 拆为"写库"与"发信"两段；事务提交后再派发邮件（或写入 outbox 表由后台消费） |
| F6 | P1 | 课题申请的名额校验是"先查后写"，无锁 | [topic.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/topic.routes.js#L128-L135) | 并发申请可超过名额（只影响待审数量，审核侧有锁兜底，但队列语义失真） | 申请阶段改为 `SELECT ... FOR UPDATE` 或接受"超额申请、审核限流"并在文档中明确 |
| F7 | P2 | 盲审匿名编号在事务外递增，并发抽检会撞 `anonymousCode` 唯一约束，中途抛错已建任务不回滚 | 序列计算 [blindReview.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/blindReview.routes.js#L71-L89)；逐条事务 [blindReview.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/blindReview.routes.js#L91-L114)；唯一约束 [schema.prisma](file:///workspace/bishetong-we4qmwe3/server/prisma/schema.prisma#L354) | 两个教务同时抽检 → 部分成功 + 409，任务编号断号 | 用独立序列表或 `SELECT MAX ... FOR UPDATE`；整批抽检放一个事务 |
| F8 | P2 | 学号无唯一约束 | [schema.prisma](file:///workspace/bishetong-we4qmwe3/server/prisma/schema.prisma#L91) | 重复学号，导出/归档出现同号 | 视业务决定是否 `@unique`（需先清洗历史数据） |
| F9 | P2 | 里程碑批阅只校验"已提交"，不校验项目阶段、不校验是否属于当前阶段 | [milestone.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/milestone.routes.js#L62-L75) | 在 `TOPIC` 阶段就能批完"答辩材料"，合规分提前变绿 | 批阅时校验 `milestone.phase` 与项目阶段的关系 |
| F10 | P2 | 课题没有编辑/关闭/重新开放接口 | 仅 4 个课题接口 [topic.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/topic.routes.js#L15-L152)；满额自动关闭后无入口恢复 [application.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/application.routes.js#L156-L161) | 名额变更、误关闭都无法处理，只能改库 | 补 `PATCH /topics/:id`（title/description/capacity/status） |
| F11 | P2 | 前端自定义指针每 350ms 全文档查询一次并读取计算样式 | [CustomCursor.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/CustomCursor.vue#L190-L200)、定时器 [CustomCursor.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/CustomCursor.vue#L302) | 持续触发样式重算，低端机/长列表滚动时掉帧 | 改为事件驱动（开始/结束 loading 时打标记），或 `MutationObserver` + 节流 |
| F12 | P2 | 归档 HTML 中里程碑状态直接输出英文枚举 | [archive.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/archive.service.js#L28-L37)（`escapeHtml(item.status)`） | 正式归档件出现 `SUBMITTED/APPROVED` | 补 `MILESTONE_STATUS` 中文映射 |

### 3.2 重复代码与规则漂移

| ID | 重复内容 | 出现位置 | 风险 |
| --- | --- | --- | --- |
| D1 | 成绩权重 `0.3/0.3/0.4` + 等级阈值 | 服务端 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L49-L62)、[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L661-L678)；前端 [GradePanel.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/components/GradePanel.vue#L85-L101)；看板文案 [DashboardView.vue](file:///workspace/bishetong-we4qmwe3/src/features/dashboard/DashboardView.vue#L187) | 改权重后看板文案、前端预览、落库值三处不一致 |
| D2 | 阶段中文名 `PHASE_LABELS` 三份 + 字典一份 | [stats.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/stats.routes.js#L13-L19)、[export.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/export.routes.js#L14-L20)、[archive.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/archive.service.js#L15-L21)、[dict.js](file:///workspace/bishetong-we4qmwe3/src/shared/types/dict.js#L35-L41) | 新增阶段时至少漏一处 |
| D3 | 角色 → 数据范围映射 4 份 | 见 C4 | 越权/漏筛风险 |
| D4 | 列表页 URL/分页/搜索状态机 6 份 | 见 C6 | 行为不一致，修 bug 要改 6 处 |
| D5 | 文件下载实现两套 | [request.js](file:///workspace/bishetong-we4qmwe3/src/shared/api/request.js#L148-L174) 与 [export.js](file:///workspace/bishetong-we4qmwe3/src/shared/api/export.js#L6-L24) | 401 处理、错误文案分叉；导出层未复用 `handleUnauthorized` |
| D6 | 合规/评优/风险规则在 AI 提示词里复述 | [ai.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/ai.routes.js#L23-L32)、[AiCopilot.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/AiCopilot.vue#L129-L170) | 规则变更后 AI 仍按旧规则回答 |
| D7 | 查重阈值两套口径 | 前端 15/30 提示 [GradePanel.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/components/GradePanel.vue#L159-L182)；后端合规/评优 30 [compliance.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/compliance.service.js#L60-L67)、[excellent.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/excellent.service.js#L2-L6) | "15% 警告"与后端规则无关联，属于纯 UI 魔法数 |
| D8 | seed 单文件 1463 行 | [seed.js](file:///workspace/bishetong-we4qmwe3/server/prisma/seed.js#L1-L1463) | 演示数据调整成本高，难以复用为测试夹具 |

### 3.3 隐式依赖

| ID | 隐式依赖 | 证据 | 后果 |
| --- | --- | --- | --- |
| I1 | 前端依赖后端返回的字段拼装（无契约/类型） | 如 `project.risk` 由后端临时计算注入 [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L135)；前端直接消费 [ProjectListView.vue](file:///workspace/bishetong-we4qmwe3/src/features/project/ProjectListView.vue#L165-L172) | 字段改名只能靠人工搜索 |
| I2 | `getOptionalPagination` 让同一接口有两种返回形态（数组 / `{list,total}`） | [pagination.js](file:///workspace/bishetong-we4qmwe3/server/src/utils/pagination.js#L8-L15) | 调用方必须知道"传没传 page"，否则 TypeError |
| I3 | 前端可写死路由名跳转，路由改名无编译期保护 | [MainLayout.vue](file:///workspace/bishetong-we4qmwe3/src/app/layouts/MainLayout.vue#L40-L70)、[router.js](file:///workspace/bishetong-we4qmwe3/src/app/router.js#L7-L98) | 改名靠全局搜索 |
| I4 | 归档邮件副作用依赖"事务内调用 notify"这一事实 | 见 F5 | 将来把 notify 换实现会静默改变行为 |
| I5 | 服务端依赖 MySQL 行锁语义（`FOR UPDATE`） | [application.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/application.routes.js#L82-L137) | 换到不支持行锁的库（如 SQLite）需重写并发控制 |
| I6 | 上传目录路径由 `config/upload.js` 相对源码位置推导 | [upload.js](file:///workspace/bishetong-we4qmwe3/server/src/config/upload.js#L7-L9) | 打包/改目录结构时静默写错位置 |
| I7 | 前端演示账号与密码硬编码 | [LoginView.vue](file:///workspace/bishetong-we4qmwe3/src/features/auth/LoginView.vue#L30-L35)、[LoginView.vue](file:///workspace/bishetong-we4qmwe3/src/features/auth/LoginView.vue#L55-L59) | 生产包内含可用账号提示，公网部署即风险 |

### 3.4 性能隐患

| ID | 位置 | 问题 | 触发条件/量级 |
| --- | --- | --- | --- |
| P1 | [stats.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/stats.routes.js#L40-L54) | 看板一次 `findMany` 全量项目 + 全部里程碑 + 成绩，再在 Node 内聚合；`computeRisk` 逐项目计算 | 项目数 1000+ 时单请求内存与 CPU 线性上涨；代码注释已自认 [stats.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/stats.routes.js#L37-L39) |
| P2 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L734-L752) | 合规检查 `include: { documents: true }`，把 `textContent`（单文档最多 20 万字符）整批读入 | 每个项目 5 份文档 ≈ 1MB 级内存；前端每次切"评阅与成绩"都触发 |
| P3 | [excellent.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/excellent.routes.js#L16-L39) | 评优候选加载全部项目、全部文档、全部里程碑/指导记录，并对每项算合规 | 项目 500+ 时接口秒级；且无筛选条件 |
| P4 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L907-L924) | 归档时把项目全部文档（含正文）、全部签名（含 base64 图）读入内存再拼 HTML | 大项目单请求数十 MB |
| P5 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L307) | 文档解析在 HTTP 请求内同步执行（PDF 解析库 CPU 密集） | 10MB PDF 上传接口长时间占用连接，前端 60s 超时兜底 [project.js](file:///workspace/bishetong-we4qmwe3/src/shared/api/project.js#L43-L49) |
| P6 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L755-L778) | 签名列表把 `imageData`（每次 ≤40 万字符）全量返回，前端 `<img>` 直接渲染 | 3 方签名 ≈ 1MB+ JSON；列表页/详情页每次刷新都传 |
| P7 | [storage.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/storage.service.js#L123-L135) | 下载先 `readFile`/`get` 全量进内存再 `res.send`，未用流式 | 并发下载 10MB 文件时内存峰值 = 并发数 × 文件大小 |
| P8 | [project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L239-L252) | 批量催办在循环内串行执行 2×N 次写库（N ≤ 50） | 100 次串行往返，慢库时接口数秒 |
| P9 | [CustomCursor.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/CustomCursor.vue#L190-L200) | 见 F11 | 全站持续开销 |
| P10 | [ParticleField.vue](file:///workspace/bishetong-we4qmwe3/src/shared/components/ParticleField.vue#L113-L133) | 每帧 O(n²) 连线计算（n ≤ 96）并合并渲染 | 中低端设备 + 大屏时占满主线程 |
| P11 | 认证中间件 [auth.js](file:///workspace/bishetong-we4qmwe3/server/src/middlewares/auth.js#L23-L36) | 每个请求一次 `user.findUnique` | 压测时 DB QPS ≈ 业务 QPS × 2；当前 50 并发可承受，属于有意识的取舍 |

### 3.5 测试缺口

| ID | 缺口 | 证据 |
| --- | --- | --- |
| T1 | 写路径零覆盖：立项/审核/成绩/发布/归档/盲审抽检/权限矩阵均无用例 | 后端 40 用例构成：纯函数 27、HTTP 装配 13；HTTP 测试只 mock 了 `user.findUnique`（[http.test.js](file:///workspace/bishetong-we4qmwe3/server/test/http.test.js#L10-L25)），无法进入业务分支 |
| T2 | 前端无页面级测试，18 个用例集中在 store/工具/空状态 | `src/**/*.test.js` 实际 18 个 `it()`；[auth.test.js](file:///workspace/bishetong-we4qmwe3/src/stores/auth.test.js#L14-L73) 等 |
| T3 | E2E 仅 3 条，且强依赖 seed 账号 | [e2e/app.spec.js](file:///workspace/bishetong-we4qmwe3/e2e/app.spec.js#L30-L79)；账号口令 [app.spec.js](file:///workspace/bishetong-we4qmwe3/e2e/app.spec.js#L5-L6) |
| T4 | 并发测试只覆盖"审核"两个场景，未覆盖申请、盲审、归档 | [concurrency-test.mjs](file:///workspace/bishetong-we4qmwe3/server/scripts/concurrency-test.mjs#L175-L253) |
| T5 | 服务端不进 lint，风格/未用变量无门禁 | [eslint.config.js](file:///workspace/bishetong-we4qmwe3/eslint.config.js#L8)；[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L149) |

> 影响判断：在没有写路径测试的前提下，4.x 中的"结构优化"属于高风险动作，必须先把测试补齐。

### 3.6 工程与部署

| ID | 问题 | 证据 | 影响 |
| --- | --- | --- | --- |
| E1 | 无 migrations，生产用 `db push` | [server/prisma](file:///workspace/bishetong-we4qmwe3/server/prisma) 目录仅 2 文件；[docker-compose.yml](file:///workspace/bishetong-we4qmwe3/docker-compose.yml#L42) | 字段改名/删列可能直接丢数据，无法回滚 |
| E2 | 生产镜像缺 `scripts/`，README 的 seed 指引在容器内失败 | [server/Dockerfile](file:///workspace/bishetong-we4qmwe3/server/Dockerfile#L9-L17)、[server/package.json](file:///workspace/bishetong-we4qmwe3/server/package.json#L11)、[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L176) | 新环境演示数据初始化中断 |
| E3 | `web` 依赖 `server` 但无健康检查条件 | [docker-compose.yml](file:///workspace/bishetong-we4qmwe3/docker-compose.yml#L44-L51) | 冷启动时前端先就绪、接口 502，演示首屏体验差 |
| E4 | 环境变量默认值与文档不一致 | [env.js](file:///workspace/bishetong-we4qmwe3/server/src/config/env.js#L12)、[README.md](file:///workspace/bishetong-we4qmwe3/README.md#L60) | 本地起服务踩坑 |
| E5 | 文档数字/行为过期 | [README.md](file:///workspace/bishetong-we4qmwe3/README.md#L142)、[docs/test-report.md](file:///workspace/bishetong-we4qmwe3/docs/test-report.md#L35) | 评审/交接时信任度下降 |
| E6 | `docs/4c-competition-plan.md` 仍以"1 条路由、无后端"描述现状 | [docs/4c-competition-plan.md](file:///workspace/bishetong-we4qmwe3/docs/4c-competition-plan.md#L5-L7) 有免责声明，但正文 60–80 行仍是旧盘点 | 读者易误读 |

### 3.7 安全（当前可用，公网需加固）

| ID | 问题 | 证据 |
| --- | --- | --- |
| S1 | 无限流覆盖所有写接口，仅登录/注册/AI | [app.js](file:///workspace/bishetong-we4qmwe3/server/src/app.js#L33-L56) |
| S2 | 限流为进程内 Map，多实例/重启失效 | [rateLimit.js](file:///workspace/bishetong-we4qmwe3/server/src/middlewares/rateLimit.js#L11-L48) |
| S3 | 无 CSP 响应头 | [security.js](file:///workspace/bishetong-we4qmwe3/server/src/middlewares/security.js#L2-L8)、[nginx.conf](file:///workspace/bishetong-we4qmwe3/nginx.conf#L8-L12) |
| S4 | Token 存 `localStorage`，XSS 即可窃取；无刷新令牌/设备失效 | [request.js](file:///workspace/bishetong-we4qmwe3/src/shared/api/request.js#L17-L27) |
| S5 | 注册开放且无邮箱验证，可批量造号 | [auth.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/auth.routes.js#L14-L44) |

### 3.8 已做对的地方（改造时不要误伤）

- **文件安全**：不暴露静态目录、下载必须过鉴权路由、按魔数校验真实类型、`Content-Disposition: attachment` + `nosniff`——[app.js](file:///workspace/bishetong-we4qmwe3/server/src/app.js#L58-L63)、[upload.js](file:///workspace/bishetong-we4qmwe3/server/src/config/upload.js#L95-L110)、[storage.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/storage.service.js#L117-L135)。
- **账号状态即时生效**：每请求校验 `isActive` 与 `tokenVersion`，改密/停用立刻踢下线——[auth.js](file:///workspace/bishetong-we4qmwe3/server/src/middlewares/auth.js#L23-L36)。
- **关键并发**：审核立项用行锁 + 唯一约束双保险——[application.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/application.routes.js#L80-L137)。
- **CSV 公式注入、HTML 转义、归档摘要/时间戳校验**：有意识的安全编码——[csv.js](file:///workspace/bishetong-we4qmwe3/server/src/utils/csv.js#L1-L21)、[archive.service.js](file:///workspace/bishetong-we4qmwe3/server/src/services/archive.service.js#L1-L8)、[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L857-L901)。
- **工程底盘**：lint-staged + husky、6 个 CI job（lint/unit/test/integration/e2e/docker/build）——[.github/workflows/ci.yml](file:///workspace/bishetong-we4qmwe3/.github/workflows/ci.yml#L11-L163)。

---

## 4. 分阶段优化路线

> 排序原则：先"止住会产出错误数据/无法回滚"的问题，再做结构收敛，最后做体验与性能。每个阶段结束都应保持可发布。
> 说明：不提供工期估算，只描述改动范围与验收条件。

### 4.0 优先级矩阵

| 优先级 | 项目 | 依赖 |
| --- | --- | --- |
| P0（止血） | F1、F3、E1、E2、测试基线（T1 最小集） | E1 需先做数据备份与演练 |
| P1（结构） | F2、F4、F5、D1–D4、C1–C6、S1–S8 | 依赖 T1 |
| P2（体验） | P1–P11、F11、S1–S5、U1–U6 | 可在结构稳定后并行 |

### 4.1 第一阶段：止血项（先保证"数据不会错、升级不会丢"）

#### H1 修复课题归属（F1）

- **改动范围**：`server/src/routes/topic.routes.js` 发布接口；`src/features/topic/TopicListView.vue` 发布弹窗；`docs/api.md` 课题接口段。
- **推荐方案**：仅 `ADVISOR` 可发布（移除 `ADMIN`），教务代发需求另开接口 `POST /api/admin/topics`（带 `advisorId`）。最小改动是前端对教务隐藏"发布课题"按钮 + 后端收窄角色。
- **收益**：导师看板、导师负载、盲审回避、"我的学生项目"全部恢复正确。
- **风险**：若现有演示数据/流程依赖教务发题，会打断演示脚本；需同步改 seed 与 README 演示步骤。
- **回滚**：保留旧处理器分支一个版本，用环境变量开关切换；或直接 `git revert` 单文件提交。
- **验收**：以导师 / 教务两种身份发题，断言 `topics.advisor_id` 只能是导师；立项后 `projects.advisor_id` 同源；为已存在的错误数据写一次性修复脚本（按导师角色反查）。

#### H2 统一归档前置条件（F2）

- **改动范围**：`ArchivePanel.vue` 的 `canArchive` / 清单；服务端错误文案。
- **做法**：抽 `ARCHIVE_REQUIREMENTS = ['STUDENT','ADVISOR','ADMIN']` 常量，前端按角色渲染四项勾选；后端错误信息返回缺失角色列表。
- **收益**：消除"按钮可点但必失败"；错误可解释。
- **风险**：低；仅 UI 条件变化。
- **回滚**：单文件回退。
- **验收**：三角色签名任意组合（共 8 种）逐一验证按钮态与接口返回一致。

#### H3 收敛阶段状态机（F3）

- **改动范围**：`project.routes.js` 的 `PATCH /:id/phase` 与 `POST /:id/archive`。
- **做法**：`PATCH` 拒绝 `phase === 'ARCHIVED'`（提示走归档流程）；`POST /archive` 前置校验 `PHASE_ORDER.indexOf(currentPhase) >= DEFENSE`，并在同一事务内推进阶段 + 写归档。
- **收益**：状态与归档件强一致，报表/看板可信。
- **风险**：中；历史数据可能存在"已 ARCHIVED 无归档件"，需要一次性核对脚本（列出 `phase=ARCHIVED AND archive IS NULL`）。
- **回滚**：保留旧逻辑一版；数据侧不回滚，仅补归档件或改回 DEFENSE。
- **验收**：构造 4 条路径（逐级推进、跳级、直接归档、归档后改阶段）全部符合预期。

#### H4 建立数据库迁移基线（E1）

- **改动范围**：`server/prisma/migrations/` 新增；`docker-compose.yml` 启动命令；`server/package.json` 脚本；README 部署段。
- **做法**：对当前生产/演示库执行 `prisma migrate diff` 生成 baseline，`migrate resolve --applied` 标记；容器启动改 `prisma migrate deploy`。
- **收益**：后续任何加字段/加索引可回滚、可审计。
- **风险**：**高**——baseline 打错会导致重复建表；必须在备份库演练。
- **回滚**：保留 `db push` 作为应急开关（环境变量控制），迁移文件可删除重建。
- **验收**：空库 `migrate deploy` 可全量建表；已有库 `migrate deploy` 幂等无变更。

#### H5 补齐 Docker 运行闭环（E2、E3）

- **改动范围**：`server/Dockerfile`（`COPY scripts ./scripts` 或把自检并入 seed）、`docker-compose.yml`（server healthcheck + web `depends_on: condition`）。
- **收益**：README 的演示路径真实可用；冷启动不再 502。
- **风险**：低。
- **回滚**：单文件回退。
- **验收**：`docker compose up -d --build` 后 `docker compose exec server npm run db:seed` 成功；`curl :3100/api/health` 与 `curl :8080` 均 200。

#### H6 修复通知邮件的"事务外泄"（F5）

- **改动范围**：`notification.service.js`；所有事务内调用点（归档、立项）。
- **做法**：`notify()` 只写库；新增 `dispatchMail(notification)`，在事务 `await` 成功后再调用（或将待发邮件写入 outbox）。
- **收益**：邮件与数据一致，演示时不会出现"失败也发信"。
- **风险**：低中；需检查所有调用点是否在事务内。
- **回滚**：保留旧 `notify` 签名，内部按开关决定是否即时发信。
- **验收**：模拟归档事务失败（临时抛错），断言无邮件发出。

#### H7 盲审编号并发安全（F7）

- **改动范围**：`blindReview.routes.js` 抽样接口。
- **做法**：整批抽取放入单事务；编号改为事务内 `SELECT MAX(...) FOR UPDATE` 或独立 `sequences` 表；对 `P2002` 做有限重试。
- **收益**：两人同时抽检不再产生半成品任务。
- **风险**：低；影响面仅该接口。
- **回滚**：单文件回退。
- **验收**：并发 2 个 `POST /sample`，断言任务数 = 预期且编号连续。

#### H8 建立"写路径"最小测试基线（T1）

- **改动范围**：`server/test/` 新增集成测试；复用 `concurrency-test.mjs` 的建库/清理思路。
- **最小集**（按投入产出排序）：
  1. 申请审核：名额满、重复审核、一人一项目（现有并发脚本已覆盖部分，转为常规用例）。
  2. 成绩：三项齐全才算总评、发布后不可改、学生只能看已发布。
  3. 归档：成绩未发布、缺任一方签名、成功归档、重复归档。
  4. 权限矩阵：对 15 个路由模块抽样，断言"学生/导师/教务"越权返回 403。
  5. 课题发布归属（防 H1 回归）。
- **收益**：后续所有重构有安全网，是本路线中**最高杠杆**的一项。
- **风险**：低；只加测试。
- **回滚**：不需要。
- **验收**：`npm test` 覆盖上述路径；CI 的 `integration` job 执行。

#### H9 配置与文档对齐（E4、E5、F10 说明）

- **改动范围**：`env.js` 默认端口改 3100（或 README 改 3000）；README 用例数；test-report 的 F-05 描述；补充"课题无编辑接口"的已知限制。
- **收益**：降低交接成本。
- **风险**：低。
- **回滚**：文档类直接回退。

### 4.2 第二阶段：结构优化（在不改变外部行为前提下降耦合）

#### S1 拆分 `project.routes.js`

- **改动范围**：拆为 `project.routes.js`（列表/详情/阶段/催办）、`document.routes.js`、`taskbook.routes.js`、`guidance.routes.js`、`grade.routes.js`、`signature.routes.js`、`archive.routes.js`；URL 前缀保持不变（挂载在 `/api/projects` 下）。
- **收益**：单文件降到 200–300 行；评审聚焦；并行开发冲突显著下降。
- **风险**：中——路由顺序（如 `/:id` 与固定路径）与中间件作用域易出错；必须用 H8 的接口测试兜底。
- **回滚**：按子路由独立提交，可逐个 revert。
- **验收**：`docs/api.md` 全量接口回归；`git diff` 仅文件搬移 + import 变化。

#### S2 抽出访问控制与数据范围模块

- **改动范围**：新增 `server/src/services/access.service.js`：`canAccessProject(user, project)`、`projectScope(user)`、`applicationScope(user)`、`assertProjectAccess`。
- **收益**：消除 C4 的 4 份 scope 与分散的权限判断（[project.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/project.routes.js#L43-L47)、[milestone.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/milestone.routes.js#L67-L69)、[ai.routes.js](file:///workspace/bishetong-we4qmwe3/server/src/routes/ai.routes.js#L85-L87) 等），权限变更只改一处。
- **风险**：中——漏改会放宽/收紧权限；用权限矩阵测试覆盖。
- **回滚**：新模块纯增量，旧函数保留一版做双跑比对。
- **验收**：同一用户对同一资源，新旧实现判定一致（脚本随机抽样 100 组）。

#### S3 业务常量单一来源

- **改动范围**：新增 `server/src/domain/constants.js`（阶段、成绩权重、等级、合规权重、评优阈值、查重阈值）；`stats/export/archive` 改为引用；前端通过 `GET /api/meta/dict`（或构建期生成 `dict.js`）获取，消除 D1/D2/D7。
- **收益**：规则改动单点生效；AI 提示词可由常量拼装（同时解决 D6）。
- **风险**：中——需要新增接口或构建步骤；前端字典若改为异步获取，首屏需处理加载态。
- **回滚**：保留静态 `dict.js` 作为兜底，接口失败时回退。
- **验收**：修改权重后，看板文案、成绩预览、落库值、导出 CSV 一致。

#### S4 前端列表页抽象

- **改动范围**：新增 `src/shared/composables/useListQuery.js`（URL 同步、分页、防抖、错误/加载态）与 `src/shared/components/DataTableShell.vue`；替换 6 个视图（C6）。
- **收益**：删除约 350 行重复；统一"重置页码/清空选择/保持 URL"等行为。
- **风险**：中——每个页面的筛选字段不同，需用配置化 props；改坏会影响 6 个主页面。
- **回滚**：逐个页面迁移，保留旧实现直到该页回归通过。
- **验收**：6 个页面的"筛选→刷新→前进/后退→直接访问带参 URL"行为一致。

#### S5 拆分超 600 行组件

- **优先顺序**：`MainLayout`（抽 `navConfig.js`、`NoticePopover.vue`、`UserMenu.vue`）→ `GradePanel`（抽 `GradeFormDialog.vue`、`CompliancePanel.vue`）→ `AiCopilot`（抽 `helpRules.js`、`ChatMessage.vue`）→ `LoginView`（抽 `DemoAccountList.vue`、`RegisterDialog.vue`）→ `DashboardView`（按面板拆 4 个子组件）→ `TopicListView`/`ProjectListView`/`UserListView`。
- **收益**：符合仓库规范；降低回归面。
- **风险**：低中——纯 UI 拆分，但 scoped 样式边界需重新验证（`style.css` 全局 token 已具备，见 [style.css](file:///workspace/bishetong-we4qmwe3/src/style.css#L1-L748)）。
- **回滚**：按组件独立提交。
- **验收**：视觉回归截图一致；`npm run lint`、单测通过。

#### S6 大字段治理（P2、P3、P4、P6）

- **改动范围**：`documents.textContent` 拆到 `document_texts`（1:1）或对象存储；合规/评优查询改 `select` 必要字段；签名列表改为单独接口 `GET /signatures/images`（或返回缩略图）。
- **收益**：列表/看板接口内存与响应量下降一个数量级；DB 行更小、备份更快。
- **风险**：中高——涉及表结构（必须先完成 H4 迁移基线）与历史数据搬迁。
- **回滚**：保留 `textContent` 列一版，双写；确认无读路径后删除。
- **验收**：`/api/excellent/candidates`、`/api/projects/:id/compliance` 响应体积对比下降 ≥80%，功能不变。

#### S7 上传解析异步化（P5）

- **改动范围**：`POST /documents` 只落盘 + 建记录（`parseStatus='PENDING'`）；新增队列（进程内 `setImmediate` + 并发上限即可，先不引入外部中间件）；前端轮询/刷新 `parseStatus`。
- **收益**：上传接口从"秒级 CPU 阻塞"变为毫秒级；10MB PDF 不再拖垮并发。
- **风险**：中——解析失败/重试语义、前端状态展示需补齐。
- **回滚**：环境变量切回同步解析。
- **验收**：并发 5 个 10MB PDF 上传，接口 P95 下降；解析最终成功。

#### S8 部署与配置一致性

- **改动范围**：README、`.env.example`、`docker-compose`、`docs/test-report` 一次性对齐（E4/E5/E6）；`docs/4c-competition-plan.md` 顶部加"历史文档"迁移说明或移入 `docs/archive/`。
- **收益**：交接零歧义。
- **风险**：低。

### 4.3 第三阶段：体验与性能提升

| ID | 内容 | 改动范围 | 收益 | 风险 | 回滚 |
| --- | --- | --- | --- | --- | --- |
| U1 | 看板聚合下推 SQL（`groupBy` + 少量原生聚合），风险分改为按需计算或定时物化 | `stats.routes.js` | 千级项目下看板仍在百毫秒级 | 中（聚合口径需与现实现对齐） | 保留旧实现开关，对比一周 |
| U2 | 通知改 SSE（或把轮询间隔放宽 + 增量接口） | `MainLayout.vue`、`notification.routes.js` | 降低无意义的 60s 全量轮询（[MainLayout.vue](file:///workspace/bishetong-we4qmwe3/src/app/layouts/MainLayout.vue#L114-L119)） | 中（长连接、代理超时） | 保留轮询兜底 |
| U3 | 批量催办改 `createMany`/事务批处理 | `project.routes.js` | 50 项目从 100 次往返降到 2–3 次 | 低 | 单文件回退 |
| U4 | 下载改流式（`createReadStream` / OSS 流） | `storage.service.js` | 大文件下载内存可控 | 低 | 单文件回退 |
| U5 | 归档件本地化与可读性（状态中文、固定时区 `Asia/Shanghai`、打印样式） | `archive.service.js` | 归档件可直接作为答辩材料 | 低 | 单文件回退 |
| U6 | 自定义指针/粒子按设备能力降级（`matchMedia`、低端设备关闭） | `CustomCursor.vue`、`ParticleField.vue`、`MainLayout.vue` | 低端设备流畅度提升 | 低 | 保留开关 |
| U7 | 可访问性与健壮性：字典缺失兜底（C3）、`riskColor` 空值保护、列表请求竞态（只保留最后一次响应） | `dict.js` 使用点、列表页 | 消除白屏/报错类问题 | 低 | 逐文件回退 |
| U8 | 安全加固：CSP、全写接口限流、刷新令牌/短 TTL、注册验证码或邀请制 | `security.js`、`nginx.conf`、`app.js`、`auth.*` | 公网可部署 | 中（CSP 需逐个第三方资源放行） | 头部开关/回退 |

### 4.4 现在不建议做的

- **不要先做"大重构"**：在没有 H8 写路径测试前拆分 `project.routes.js`、迁表，回归风险不可控。
- **不要在 H4 迁移基线完成前改表结构**（S6 必须先等 H4）。
- **不要引入 TypeScript 全量重写**：收益真实但成本高，建议先用 JSDoc 契约 + 生成字典（S3）解决前后端漂移，再评估。
- **不要为"未来可能的多实例"提前上 Redis**：当前是单实例演示定位，先把 E1/H5 做扎实。

---

## 5. 验证方式与复现

本次为只读审查，未安装依赖，因此**未执行**以下命令；建议接手后按顺序自证：

```bash
npm ci
npm --prefix server ci
npm run lint
npm run test:unit
npm --prefix server run db:generate
npm test
npm run build
# 需本地 MySQL + server/.env：
npm --prefix server run db:push && npm --prefix server run db:seed
npm run test:concurrency
npm run test:e2e
```

**关键结论的复核入口**：

| 结论 | 复核命令/位置 |
| --- | --- |
| 接口分布（69 个，project 27 个） | `grep -c "^router\.\(get\|post\|put\|patch\|delete\)(" server/src/routes/*.js` |
| 无 migrations | `ls server/prisma` |
| 600 行超标组件 | `wc -l src/**/*.vue` |
| 测试用例数（后端 40 / 前端 18） | `grep -rn "^test(" server/test`、`grep -rn "^\s*it(" src --include=*.test.js` |
| 列表页重复 | `grep -rn "function syncUrl" src`、`grep -rn "function applyRouteQuery" src` |
| 阶段名重复 | `grep -rn "PHASE_LABELS" server/src` |

---

## 6. 一页行动清单（可直接排期）

1. **今天就能做**：H1 课题归属、H2 归档按钮条件、H9 端口/文档——三个小改动，收益立竿见影且可单文件回滚。
2. **本周必须启动**：H8 写路径测试基线（立项/成绩/归档/权限矩阵），它是后续所有改造的前置条件。
3. **与测试并行**：H4 迁移基线（在备份库演练）+ H5 Docker 闭环 + H6 邮件副作用 + H7 盲审编号。
4. **测试就绪后**：S1 拆 project 路由、S2 权限模块、S3 常量单一来源、S4 列表 composable。
5. **最后**：S6 大字段治理、S7 异步解析、U1/U2 性能与实时通知、U8 安全加固。

---

## 附录 A：证据索引（纯文本定位）

> 行号基于基线 commit `7930e7a`；`文件:起-止` 表示该区间包含判断依据。

**功能性缺陷**

- F1 `server/src/routes/topic.routes.js:81-98`（96 行 `advisorId: req.user.id`）；`server/src/routes/application.routes.js:144-153`；`src/features/topic/TopicListView.vue:238`
- F2 `src/features/project/components/ArchivePanel.vue:62-65`、`258-267`；`server/src/routes/project.routes.js:931-934`
- F3 `server/src/routes/project.routes.js:203-207`、`959-962`
- F4 `server/src/routes/project.routes.js:192-219`、`470-475`
- F5 `server/src/services/notification.service.js:35-40`；`server/src/routes/project.routes.js:944-984`
- F6 `server/src/routes/topic.routes.js:128-135`
- F7 `server/src/routes/blindReview.routes.js:71-89`、`91-114`；`server/prisma/schema.prisma:354`
- F8 `server/prisma/schema.prisma:91`
- F9 `server/src/routes/milestone.routes.js:62-75`
- F10 `server/src/routes/topic.routes.js:15-152`；`server/src/routes/application.routes.js:156-161`
- F11 `src/shared/components/CustomCursor.vue:190-200`、`302`
- F12 `server/src/services/archive.service.js:28-37`

**重复与漂移**

- D1 `server/src/routes/project.routes.js:49-62`、`661-678`；`src/features/project/components/GradePanel.vue:85-101`；`src/features/dashboard/DashboardView.vue:187`
- D2 `server/src/routes/stats.routes.js:13-19`；`server/src/routes/export.routes.js:14-20`；`server/src/services/archive.service.js:15-21`；`src/shared/types/dict.js:35-41`
- D3 `server/src/routes/project.routes.js:104-109`；`server/src/routes/stats.routes.js:31`；`server/src/routes/export.routes.js:41`；`server/src/routes/search.routes.js:26-31`
- D4 `src/features/topic/TopicListView.vue:36-61`；`src/features/project/ProjectListView.vue:33-61`；`src/features/application/ApplicationListView.vue:26-43`；`src/features/admin/UserListView.vue:32-60`；`src/features/admin/AuditLogView.vue:20-40`；`src/features/notification/NotificationListView.vue:28-45`
- D5 `src/shared/api/request.js:148-174`；`src/shared/api/export.js:6-24`
- D6 `server/src/routes/ai.routes.js:23-32`；`src/shared/components/AiCopilot.vue:129-170`
- D7 `src/features/project/components/GradePanel.vue:159-182`；`server/src/services/compliance.service.js:60-67`；`server/src/services/excellent.service.js:2-6`
- D8 `server/prisma/seed.js:1-1463`

**隐式依赖**

- I1 `server/src/routes/project.routes.js:135`；`src/features/project/ProjectListView.vue:165-172`
- I2 `server/src/utils/pagination.js:8-15`
- I3 `src/app/layouts/MainLayout.vue:40-70`；`src/app/router.js:7-98`
- I5 `server/src/routes/application.routes.js:82-137`
- I6 `server/src/config/upload.js:7-9`
- I7 `src/features/auth/LoginView.vue:30-35`、`55-59`

**性能**

- P1 `server/src/routes/stats.routes.js:37-54`
- P2 `server/src/routes/project.routes.js:734-752`
- P3 `server/src/routes/excellent.routes.js:16-39`
- P4 `server/src/routes/project.routes.js:907-924`
- P5 `server/src/routes/project.routes.js:307`；`src/shared/api/project.js:43-49`
- P6 `server/src/routes/project.routes.js:755-778`
- P7 `server/src/services/storage.service.js:123-135`
- P8 `server/src/routes/project.routes.js:239-252`
- P9 `src/shared/components/CustomCursor.vue:190-200`
- P10 `src/shared/components/ParticleField.vue:113-133`
- P11 `server/src/middlewares/auth.js:23-36`

**测试**

- T1 `server/test/http.test.js:10-25`（仅 mock `user.findUnique`）
- T2 `src/**/*.test.js`（18 个 `it`；无页面级用例）
- T3 `e2e/app.spec.js:30-79`
- T4 `server/scripts/concurrency-test.mjs:175-253`
- T5 `eslint.config.js:8`；`README.md:149`

**工程与部署**

- E1 `server/prisma/`（仅 `schema.prisma`、`seed.js`）；`docker-compose.yml:42`
- E2 `server/Dockerfile:9-17`；`server/package.json:11`；`README.md:176`
- E3 `docker-compose.yml:44-51`
- E4 `server/src/config/env.js:12`；`README.md:60`；`vite.config.js:47`
- E5 `README.md:142`；`docs/test-report.md:35`
- E6 `docs/4c-competition-plan.md:5-7`

**安全**

- S1 `server/src/app.js:33-56`
- S2 `server/src/middlewares/rateLimit.js:11-48`
- S3 `server/src/middlewares/security.js:2-8`；`nginx.conf:8-12`
- S4 `src/shared/api/request.js:17-27`
- S5 `server/src/routes/auth.routes.js:14-44`
