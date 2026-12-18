# 运行 Context Home

[English](setup.md) · **简体中文**　/　[项目首页](../README.zh-CN.md) · [产品导览](tour.zh-CN.md) · [接入助手](agent-api.zh-CN.md)

第一次体验，建议直接用[本地演示](../README.zh-CN.md#本地体验)。Context Home 面向单一主人。公开仓库里只有虚构样例，实际使用时请把代码、内容和数据库都放在私有环境里。

## 本地演示

在全新下载的项目目录里，使用 Node.js 24 依次运行 `npm ci` 和 `npm run demo`。等终端打印 **Open Context Home**，再打开后面的地址。演示只监听本机回环地址上的随机端口。快捷入口会创建一个带签名的主人会话，有效期最长 12 小时。

每次启动都会生成临时凭据，清空运行时的数据库连接地址，在内存中的 PGlite 上执行迁移。[四个示例客户端](../scripts/demo-agents.mjs)通过 Agent API 读取各自获准的记录，其中三个提交了待审批提议。演示不运行模型。重启会重置演示数据、助手密钥和审批结果，浏览器偏好与开发缓存可能保留。

任何能访问演示端口的人都能进入工作区。请勿填写个人资料、向外暴露端口，或在已有私人笔记、文件目录和职业记录的项目中启动演示。不要将演示标志写入环境文件或部署配置。常规开发和生产环境均不提供此快捷入口。

## 搭建持久化的私人工作区

持久化版本使用 Neon Postgres。本地测试在内存里验证数据库结构和访问规则，不会创建或验证任何托管实例。

1. 准备私有的代码副本，运行 `npm ci` 安装完整依赖。创建专用的空 Neon 数据库，分开设置迁移角色和运行角色。
2. **仅对迁移进程**通过密钥管理工具注入 `MIGRATION_DATABASE_URL`、`HOME_DB_ENDPOINT` 和 `HOME_DB_NAME`。第一个变量使用数据库结构所有者的 Neon Postgres 直连地址，不显式指定端口，查询参数只包含 `sslmode=require` 或 `sslmode=verify-full`。端点名取直连主机名的第一段。执行前核对目标数据库。
3. 运行 `npm run db:migrate`。命令不加载环境文件。它会在事务中按顺序执行迁移、记录校验值，并初始化空日程。如果已有数据表却缺少预期的迁移记录，脚本会拒绝继续。不要把迁移角色交给网站进程。后续迁移前请做好备份。
4. 授权运行角色访问应用所需的数据库结构、表和序列。下例适用于使用默认 schema 的空白专用数据库。请替换示例角色名，以 schema 所有者身份执行。以后增加表时要重新核对权限。

   ```sql
   GRANT USAGE ON SCHEMA public TO context_home_runtime;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO context_home_runtime;
   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO context_home_runtime;
   REVOKE ALL ON TABLE context_home_migrations FROM context_home_runtime;
   REVOKE INSERT, UPDATE, DELETE ON TABLE schedule_import FROM context_home_runtime;
   ```

5. 在本地开发用的私有 `.env.local` 或服务器的密钥配置中设置下列变量。开发时运行 `npm run dev`，打开终端给出的本机地址，用主人密码登录。

| 运行时变量 | 填写内容 |
| --- | --- |
| `OWNER_PASSWORD` | 独立生成的随机密码，长度为 16 到 256 个字符。 |
| `SESSION_SECRET` | 独立生成的随机签名密钥，长度至少为 32 个字符。 |
| `SITE_ENVIRONMENT` | 本地使用 `development`。托管模式有 `preview` 和 `production`，生产模式要求对应的 Vercel 生产环境。 |
| `DATABASE_URL` | 运行角色的 Neon Postgres 连接地址，包含密码和数据库名。 |
| `HOME_DB_ENV` | 与 `SITE_ENVIRONMENT` 一致。 |
| `HOME_DB_ENDPOINT` | 直连主机名的第一段，去掉连接池后缀。 |
| `HOME_DB_NAME` | 完整数据库名。 |
| `HOME_DB_ROLE` | 运行角色的准确用户名。 |

[连接检查](../src/lib/database-config.ts)会拒绝配置不匹配的连接。每个环境都应使用独立的数据库、凭据和签名密钥。不要把开发服务器暴露到公网。生产构建为浏览器会话设置安全 Cookie，需要 HTTPS。对外开放前请另行配置边界访问控制和登录限流。内置的失败延迟只能提供有限保护。

## 内容与会话边界

- 主人通过浏览器登录。密码会话有效期为 400 天，满 24 小时后再次访问符合条件的页面会续期。退出只清除当前浏览器的 Cookie。轮换签名密钥可以让现存的浏览器会话失效。助手密钥需要单独撤销。
- [Notes](../src/content/notes.ts) 使用可信的 MDX 内容。[Files](../src/content/files.ts) 只列出文件元数据。[Career](../src/content/career.ts) 的部分内容也可以在源码中维护。能够读取仓库的人可以直接查看这些文件。切勿向公开仓库提交私人内容，或把私人文件放进公开静态目录。
- 本地演示记录来自 [demo.ts](../src/lib/demo.ts) 以及仅在演示环境生效的职业活动和文件目录样例。常规数据库不含这些记录。Notes 中的示例指南随源码提供。
- 日程和访问报告按香港日期统计。Radar 还保留每个时间节点自己的时区。日程、账目和提醒不会主动联系外部服务或发送通知。
- 分享数据前请阅读[助手权限与限制](agent-api.zh-CN.md)。这是一个尚未接受独立安全审计的个人项目。

## 验证

在全新安装依赖的项目目录中依次运行以下命令。无需托管数据库或线上凭据。

```sh
npm run check
npm run test:core
npm run test:routes
```

第一步检查代码规范、生成类型、运行 TypeScript 检查并构建生产版本。第二步验证应用行为，包括迁移、模拟助手请求、重复审批和会话边界。最后一步在回环地址启动已构建的服务器，用临时凭据检查路由，不连接数据库。
