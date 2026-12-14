# 质量检查报告：AI 流式对话与个人中心

> 检查日期：2026-12-09  
> 范围：本次 AI 助教流式改造、个人中心新增功能及相关鉴权/输入边界；并对项目配置、依赖、安全与明显全量查询风险做扩展排查。  
> 结论：**本次发现的确定性问题已修复，lint / 单元测试 / 后端测试 / 构建 / E2E 均通过；仍有架构级与生产加固项，见第四节，不能等同于“全站零缺陷”。**

## 一、验证结果

| 检查项 | 命令/方式 | 结果 |
| --- | --- | --- |
| 语法与代码规范 | `npm run lint`（`--max-warnings 0`） | 通过，0 error / 0 warning |
| 前端单元测试 | `npm run test:unit` | **24 / 24 通过**，8 个测试文件 |
| 后端测试 | `npm --prefix server test` | **61 / 61 通过** |
| 生产构建 | `npm run build` | 通过，Profile 与各页面 chunk 正常生成 |
| E2E | `npm run test:e2e`（Chromium / Firefox / WebKit） | **12 / 12 通过**（4 个场景 × 3 浏览器，含新增个人中心/SSE 用例） |
| 真实模型链路 | 本地千问 `qwen-plus` + `/api/ai/chat/stream` | 实际收到多段 `delta`，最终 `done`；页面来源 `QWEN` |
| Edge 页面实测 | Playwright `channel: msedge` | 资料保存并恢复成功；流式文本长度 **11 → 25** 增长；停止后请求真实中止、发送恢复；控制台 0 错误 |
| 移动端 | Edge 内核，390 × 844 | `scrollWidth = 390`，无横向溢出；截图已生成 |
| 演示数据 | `npm run db:check` | 15 张表均有记录，8 条文档文件齐全 |
| 前端生产依赖审计 | `npm audit --omit=dev --registry=https://registry.npmjs.org` | 0 漏洞（96 个生产依赖） |
| 后端依赖审计 | 同上，`server/` | 4 条 high，均为 Prisma CLI 构建期依赖，见第四节 |

> 测试过程中曾出现 `CI=true` 导致 Playwright 不复用已有后端，以及 5181/3100 开发服务被外部停止；均属运行条件问题，已通过清空当前会话 `CI`、重启服务解决，不是功能缺陷。

## 二、已发现并修复的问题

### P0/P1：功能与数据正确性

| 编号 | 位置 | 类型 | 问题与触发条件 | 修复 |
| --- | --- | --- | --- | --- |
| F-01 | `src/shared/components/AiCopilot.vue` 原 `push()`；现 `src/shared/composables/useAiCopilot.js` | Vue 响应式缺陷 | `push()` 返回原始对象，流式修改 `content` 不触发视图更新，只有结束时状态变化才一次性显示。Edge 实测复现 | 返回 `messages` 数组中的响应式代理；Edge 验证文本持续增长 |
| F-02 | 同上，历史消息构造 | 逻辑遗漏 | 先过滤空占位再 `slice(0, -1)`，会把本轮用户问题误删，模型看不到当前提问 | 改为按占位 ID 排除，并抽至 `src/shared/utils/chatHistory.js`；新增回归测试 |
| F-03 | `src/shared/api/request.js` `requestStream()` | 资源清理 | 响应头返回后过早移除外部 AbortSignal 监听，流式读取期间“停止”无法中断 fetch | 监听保留到流读取结束，由 `cleanup()` 统一移除；Edge 验证 `aborted=true` |
| F-04 | `src/shared/components/AiCopilot.vue` / `useAiCopilot.js` | 并发竞态 | 停止后立即重发，旧请求收尾可能误改新会话；清空确认框也可能误停止新请求 | 每次发送使用独立 session；仅当前 session 更新 `typing`；确认清空后再停止 |
| F-05 | `useAiCopilot.js` `restore()` | 边界场景 | 刷新时未完成的空占位会被恢复为永久空白/加载气泡 | 恢复时重置流式状态，丢弃无正文占位；损坏缓存仍可回退欢迎语 |
| F-06 | `src/features/profile/ProfileView.vue` | 错误分支 | 已有用户缓存时，`/auth/me` 刷新失败没有任何提示 | 增加可见错误条与“重新加载”，保留上次资料并可重试 |
| F-07 | `server/src/routes/ai.routes.js`、`server/src/services/ai.service.js` | 流式可靠性 | 上游分片、中文跨字节、代理空闲、客户端断开、首字前模型故障均需要处理 | SSE 行缓冲、`TextDecoder` 流式解码、60 秒上游空闲超时、15 秒心跳、断开 Abort、首字前备用模型；新增 HTTP/解析器测试 |

### P1/P2：输入校验与接口边界

| 编号 | 位置 | 类型 | 问题 | 修复 |
| --- | --- | --- | --- | --- |
| B-01 | `server/src/routes/auth.routes.js` 登录/改密；`user.routes.js` | 异常输入 | 密码传对象/数组会进入 bcrypt 并抛原生异常，可能返回 500 | 统一 `validatePassword()`；非字符串返回 400（登录返回明确格式错误），底层工具也增加防御 |
| B-02 | `server/src/routes/auth.routes.js` 注册 | 异常输入 | `name`、`department`、`studentNo` 为对象/数组时可能被 Prisma 拒绝并变成 500 | 抽出 `server/src/utils/validation.js`，注册、个人资料、教务建用户共用白名单与类型/长度/控制字符校验 |
| B-03 | 密码长度规则 | 安全/一致性 | 原按字符数限制，未覆盖 bcrypt 72 字节截断；中文长密码可能在不知情下被截断 | 改为 UTF-8 字节数 ≤72，并增加 24 个汉字通过、25 个汉字拒绝的测试 |
| B-04 | `server/src/utils/pagination.js` | 边界/数据库异常 | `page=1.5` 会产生非整数 `skip`；超大页码可能超过 Prisma Int 范围 | 统一向下取整、最小值/最大值限制；覆盖小数、负数、NaN、Infinity、数组与超大整数 |
| B-05 | `server/src/routes/auth.routes.js` `PATCH /profile` | 越权/批量赋值 | 需要防止通过请求体修改邮箱、角色、启用状态、Token 版本，以及导师/教务修改学号 | 仅处理 `name/department/studentNo`；学号仅 `STUDENT`；额外字段忽略并测试未落库 |

### 规范、文档与测试

- `AiCopilot.vue` 从 867 行降至 **574 行**，会话逻辑迁移到 `src/shared/composables/useAiCopilot.js`，符合主组件 ≤600 行约束。
- 新增：
  - `server/test/sse.test.js`
  - `server/test/ai-stream-http.test.js`
  - `server/test/auth-profile.test.js`
  - `server/test/pagination.test.js`
  - `server/test/validation.test.js`
  - `src/shared/utils/eventStream.test.js`
  - `src/shared/utils/chatHistory.test.js`
- 更新 `docs/api.md`、`docs/integration-guide.md`、`docs/components.md`，登记流式事件、资料接口与组件职责。
- 真实模型仍保持“文本插值”渲染，没有使用 `v-html`，因此模型输出中的 HTML 不会作为页面脚本执行。

## 三、个人中心验收点

- 入口：左侧 `个人中心`、左下角用户信息按钮、直接访问 `/profile`。
- 学生可改：姓名、院系、学号；导师/教务不显示学号编辑项，接口也拒绝其修改。
- 只读：邮箱、角色；账号状态、Token 版本不在可写字段中。
- 保存后调用 `auth.setUser()`，侧边栏姓名同步；还原按钮恢复最近保存值。
- 修改密码成功后沿用原逻辑：提升 Token 版本、退出登录并跳回登录页。
- 桌面双栏、≤900px 单栏、≤640px 表单单列；390px 实测无横向滚动。

## 四、仍存在的问题与建议（未在本次擅自重构）

### 中优先级

1. **Prisma CLI 依赖告警（需要大版本迁移评估）**  
   证据：2026-12-09 官方 npm audit 报告 `prisma`、`@prisma/config`、`deepmerge-ts`、`effect` 共 4 条 high；公告为 GHSA-ggr8-5vv4-36mx、GHSA-7589-6fvf-x4pw。`fixAvailable` 指向 Prisma **7.10.1**，属于跨大版本升级。当前业务运行时使用 `@prisma/client 6.19.3`，告警链来自 CLI 配置/构建依赖。  
   建议：另开升级任务，阅读 Prisma 7 的 generator、配置文件与 Node 版本迁移说明，在独立分支执行 `db push/migrate`、HTTP 与并发测试后再升级；不要为消除告警直接改版本号。

2. **部分管理看板/候选接口仍全量聚合**  
   位置示例：`server/src/routes/stats.routes.js:40-49`、`excellent.routes.js:32-39`（可选分页）、`blindReview.routes.js:35-43`。  
   现状：代码注释已明确按千级学院体量设计，当前 6 个项目演示数据无性能问题；项目增长后，里程碑、指导记录、文档全量 include 会增加内存与响应时间。  
   建议：优先给盲审候选加强制分页；看板改 `groupBy` 聚合，风险评分定时计算/缓存；优秀论文候选只 select 合规所需字段并在 SQL 层先按成绩/状态过滤。

3. **`MainLayout.vue` 体量超过项目规范**  
   本次修改前已约 1198 行，当前约 1238 行，超过 600 行。本次只做个人中心入口与账号按钮，未大范围拆布局。  
   建议：后续将通知弹层、用户菜单、移动端抽屉拆为独立组件，布局只保留路由与外壳。

4. **登录页与若干表单的可访问性可再加强**  
   证据：E2E 中邮箱/密码输入框没有原生 `type=email`，主要依赖 Element Plus 的 form label 关联；本次个人中心输入有可访问名称，AI 日志在流式期间关闭 `aria-live` 以避免逐字朗读。  
   建议：登录邮箱补 `type="email"`、密码框保持可访问名称；用 axe 做一次全站扫描并补键盘焦点测试。

### 低优先级 / 生产加固

5. **安全响应头不完整**  
   `server/src/middlewares/security.js` 当前有 `nosniff`、`DENY`、`Referrer-Policy`、Permissions-Policy，但没有 CSP 与 HSTS。Nginx 同样未配置 CSP/HSTS。  
   建议：生产 HTTPS 下增加 HSTS；CSP 需先梳理 Element Plus 内联样式、Canvas 与开发模式 WebSocket，再以 Report-Only 灰度，避免直接阻断现有样式。

6. **限流为单实例内存计数**  
   `server/src/middlewares/rateLimit.js` 在多实例/重启后不共享、会清零。  
   建议：单实例比赛演示可保留；多实例部署改用 Redis 等共享存储，并在可信代理场景正确配置 `trust proxy`。

7. **审计日志与业务写入并非全部同事务**  
   例如资料修改未写审计日志（非强制要求）；部分通知/审计在主事务之外。  
   建议：若用于正式教学管理，明确审计一致性等级，将关键状态变更与日志放入同一事务。

8. **上传与导出的资源消耗需按真实规模复核**  
   上传限制单文件 10MB、扩展名+魔数校验，路径不公开，这些已有防护；但 PDF/DOCX 解析在请求进程内执行，大文件或高并发可能阻塞事件循环。  
   建议：正式部署将文档解析移入队列/工作进程，并限制解析超时与并发。

## 五、明确未覆盖的范围

- 未对真实 OSS、SMTP、付费短信、学校统一身份认证、真实查重接口做联调，因为本次没有可用凭据/外部系统。
- 未做完整的多角色浏览器全页面逐一点检与 axe 全量扫描；E2E 覆盖了学生项目详情、403、个人中心/AI、教务核心列表。
- 未做高并发压测；现有 `test:concurrency` 需独立数据库场景，本次未重跑，避免修改演示数据。
- 未验证 Docker 镜像重新构建；本次验证以本地 Node + Vite + MySQL 为主。
- 未执行真实服务器部署、TLS、域名与备份恢复演练。

## 六、复跑命令

```powershell
npm run lint
npm run test:unit
npm --prefix server test
npm run build
$env:CI=''   # 仅本地已有 3100 服务时需要
npm run test:e2e
npm run db:check
```

环境安装与启动见 [environment-setup.md](./environment-setup.md)。
