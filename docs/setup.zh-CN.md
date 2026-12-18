# 搭建自己的 Context Home

[English](setup.md) · **简体中文**　 / 　[首页](../README.zh-CN.md) · [Vercel](#vercel) · [Cloudflare](#cloudflare) · [复制部署提示词](#交给编程助手)

只想逛逛？用[本地演示](../README.zh-CN.md#本地体验)就够了。要长期保存记录，让手机、电脑和云端助手都能访问，先准备一个独立数据库，再选一个平台部署。

## 交给编程助手

在 Codex 桌面端或 Claude Code 打开一个新文件夹。把下面这段话复制进去，保留你选的平台。

> 请帮我把 https://github.com/Johnnyzlee/context-home 部署到 Vercel 或 Cloudflare Containers。先确认我选的平台、账号、项目名和费用。克隆到新目录，阅读 AGENTS.md 和 docs/setup.zh-CN.md，检查依赖，运行本地验证。使用新的空 Neon 数据库，分开设置迁移角色和网站运行角色。在创建付费资源、执行迁移或首次对外发布前，把目标和预计费用告诉我，等我确认。需要登录或填写密钥时，让我在官方页面或本机安全输入，不要在对话、命令历史、文件输出或日志里显示密钥。不要把个人资料、环境文件或密钥提交到 Git。不要开启演示登录。按选定平台的指南部署，验证登录保护、未授权 API、切换语言和重启后数据是否保留。最后给我访问地址、验证结果和停止服务的步骤。遇到无法完成的操作，请说明原因。

助手能做多少取决于你的本机权限、账号和可用工具。请自己核对新数据库的名字和部署目标。只需要提供平台选择、项目名和可选的域名，不需要把密码或数据库连接串贴进对话。

## 本地演示

安装 Git 和 Node.js 24 后，在这个项目的根目录运行。

~~~sh
npm ci
npm run demo:zh
~~~

打开终端中 **Open Context Home** 的链接。英文样例使用 `npm run demo`。右上角和设置页都能切换语言。浏览器会记住你的选择，已经写入的内容保持原文。

每次启动都使用随机本机端口、临时登录信息和内存数据库。四个[示例脚本](../scripts/demo-agents.mjs)调用本地 API。Hermes 直接新增三条日程，另外三个助手各提交一条建议。演示不运行模型。按 `Ctrl+C` 停止，临时数据和上传的文件随进程一起清除。

演示入口可以直接登录，有效期最长 12 小时。请只使用虚构数据，不要转发端口、公开演示地址，或在含有私人资料的目录里启动演示。部署时不要设置任何演示变量。

## 先准备数据库

两种部署都需要 Git、Node.js 24、npm、PostgreSQL 命令行工具 [psql](https://www.postgresql.org/docs/current/app-psql.html) 和一个 [Neon](https://neon.com/docs/get-started/signing-up) 账号。下面的命令在项目根目录执行。建议使用新的私有副本。安装依赖后，先按[本地检查](#本地检查)验证项目。

1. **新建空数据库。** 在 Neon 项目中选择数据库和分支。打开 **Connect**，关闭连接池，使用直连地址。记下数据库名和主机名第一段。例如，`ep-example.region.aws.neon.tech` 的第一段是 `ep-example`。[Neon 连接说明](https://neon.com/docs/connect/connect-from-any-app)
2. **创建网站运行角色。** 用数据库所有者登录 SQL 编辑器，创建普通登录角色 `context_home_runtime`。在本机用 `psql` 以数据库所有者身份连接刚创建的数据库，用 `\password context_home_runtime` 交互设置随机密码。不要把管理员凭据交给网站。[Neon 角色说明](https://neon.com/docs/manage/roles)

~~~sql
CREATE ROLE context_home_runtime LOGIN;
~~~

3. **初始化表。** 只在迁移进程中通过密钥管理工具提供 `MIGRATION_DATABASE_URL`、`HOME_DB_ENDPOINT` 和 `HOME_DB_NAME`。第一个变量是数据库所有者的直连地址，不含显式端口，查询参数只保留 `sslmode=require` 或 `sslmode=verify-full`。后两个变量分别是主机名第一段和数据库名。核对目标后执行以下命令。它只读进程环境，不会加载 `.env` 文件。

~~~sh
npm run db:migrate
~~~

4. **授予网站读写权限。** 在同一个新数据库里，用数据库所有者运行下列 SQL。例子使用默认的 `public` 架构。以后的迁移也要先备份，新增表后重新检查授权。

~~~sql
GRANT USAGE ON SCHEMA public TO context_home_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO context_home_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO context_home_runtime;
REVOKE ALL ON TABLE context_home_migrations FROM context_home_runtime;
REVOKE INSERT, UPDATE, DELETE ON TABLE schedule_import FROM context_home_runtime;
~~~

## 网站配置

| 变量 | 填写内容 |
| --- | --- |
| `OWNER_PASSWORD` | 网站登录密码。建议独立生成一个 24 到 64 位的随机密码。 |
| `SESSION_SECRET` | 另行生成的随机签名密钥，至少 32 个字符。 |
| `DATABASE_URL` | 使用运行角色和密码的 Neon 直连地址，包含数据库名并启用 TLS。 |
| `HOME_DB_ENDPOINT` | 与迁移时相同的主机名第一段。 |
| `HOME_DB_NAME` | 数据库名。 |
| `HOME_DB_ROLE` | 运行角色名，示例中为 `context_home_runtime`。 |
| `SITE_ENVIRONMENT` | 生产环境填写 `production`。 |
| `HOME_DB_ENV` | 与 `SITE_ENVIRONMENT` 一致。 |

[网站会检查连接目标](../src/lib/database-config.ts)。测试、预览、生产请分别使用独立数据库和密钥。若只在本机运行网站，数据仍保存在 Neon。将上述八项填入私有的 `.env.local`，把最后两项设成 `development`，运行 `npm run dev`，仅在本机访问。

## Vercel

准备 Vercel 账号。无需 Docker 或自有域名。以下命令会通过 `npx` 启动 Vercel CLI。

~~~sh
npx vercel@latest login
npx vercel@latest link
~~~

1. [关联项目](https://vercel.com/docs/cli/link)时选择自己的团队和新项目，根目录为当前目录，框架选 Next.js，Node.js 选 24.x。确认目标没有关联其他站点。
2. 在项目的 **Settings → Environment Variables** 里为 **Production** 填写上表八项。启用[系统环境变量](https://vercel.com/docs/environment-variables/system-environment-variables)，让平台提供 `VERCEL_ENV=production`。不要把生产密钥开放给预览部署。
3. 确认访问保护和登录限流后，执行[生产部署](https://vercel.com/docs/cli/deploy)。第一次部署就可能对外开放。

~~~sh
npx vercel@latest deploy --prod
~~~

打开 CLI 返回的 HTTPS 地址，按下方清单检查。更改环境变量后需要重新部署。停止使用时，先撤销助手密钥，再从 Vercel 控制台停用或移除对应项目。数据库由 Neon 单独管理。

## Cloudflare

准备 Cloudflare 账号、已启用的 [Workers 付费计划](https://developers.cloudflare.com/containers/platform/pricing/) 和运行中的 Docker。使用 [Cloudflare Containers](https://developers.cloudflare.com/containers/get-started/) 运行完整的 Node.js 网站。项目已提供 [Dockerfile](../Dockerfile)、[Worker](../deploy/cloudflare/worker.mjs) 和 [Wrangler 配置](../deploy/cloudflare/wrangler.json)。

1. 安装项目自带的 Wrangler 版本，登录 Cloudflare。核对账号以及配置中的 `name`，改成一个未被占用的 Worker 名称。在控制台启用账号的 `workers.dev` 子域名。

~~~sh
npm ci --prefix deploy/cloudflare
npm --prefix deploy/cloudflare run cf -- login
npm --prefix deploy/cloudflare run cf -- whoami
npm --prefix deploy/cloudflare run cf -- deploy --dry-run
~~~

2. 用密码管理器在项目目录外创建一个仅自己可读的临时 JSON 文件。填写上表**前六项**，变量名是 JSON 键，值都是字符串。Worker 自动设置最后两项，并且仅向容器传入网站配置。切勿放入迁移凭据。
3. 确认费用、访问保护及登录限流。将下面的绝对路径替换成临时文件的路径，运行[部署命令](https://developers.cloudflare.com/workers/wrangler/commands/workers/)，完成后删除该临时文件。

~~~sh
npm --prefix deploy/cloudflare run cf -- deploy --secrets-file /absolute/private/path/runtime.json
~~~

打开 Wrangler 返回的 HTTPS 地址。容器空闲约十分钟后停止，下次访问可能需要等待启动。记录和文件都保存在 Neon。停用时撤销助手密钥，在 Cloudflare 控制台停用 Worker 并检查关联容器的计费状态。

## 上线后检查

- 用无痕窗口打开首页，应当跳到登录页。`/api/dev-login` 应返回 404。未携带密钥访问 `/api/v1/access` 应返回 401。前置访问控制也可能先拦截请求。
- 登录后切换界面语言，新增一条虚构日程。刷新页面，重新登录，在重启或重新部署后确认它仍在，再删除测试记录。
- 创建一个仅能读取今天日程的测试助手。预览权限、查看实际请求并撤销密钥。确认撤销后访问失败。云端助手还需要能通过你设置的前置访问控制。
- 使用 HTTPS，限制登录尝试，避免缓存私人响应。现有登录失败延迟不能替代平台限流。此项目未经独立安全审计。
- 网站登录有效期为 400 天，符合条件的访问每天最多续期一次。退出只清除当前浏览器的登录信息。更换 `SESSION_SECRET` 可让现有浏览器会话失效。助手密钥要单独撤销。
- [文件](../src/lib/private-files.ts)支持 PDF、JPG、PNG 和 TXT，单份上限 3 MiB。内容保存在数据库中，未做端到端加密。请先评估数据库、备份和接收方的安全性。不要把证件或私人资料提交到仓库。[笔记](../src/content/notes.ts)和部分[求职活动](../src/content/career.ts)在源码中维护，仓库访问者可以看到。
- 日程按香港时间显示。网站不会自动同步外部账户、发送提醒或执行付款。[查看助手权限](agent-api.zh-CN.md)。

## 本地检查

~~~sh
npm run check
npm run test:core
npm run test:routes
~~~

依次检查代码和构建、内存数据库和权限、生产服务器路由。不需要真实密钥或云数据库。仓库的本地检查不包含向云平台发布。
