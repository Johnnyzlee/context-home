# <img src="docs/images/home.svg" width="30" alt=""> Context Home

**[▶ 在线体验](https://johnnyzlee.github.io/context-home/?lang=zh-CN)**　无需安装或登录。操作仅在当前标签页生效，刷新即可重置。

[English](README.md) · **简体中文**　 / 　[图文导览](docs/tour.zh-CN.md) · [本地体验](#本地体验) · [部署](#部署到云端) · [接入助手](#接入自己的助手) · [功能一览](#功能一览)

Context Home 是一个可自行部署的私人网站，用于管理日程、项目进展和常用资料。你可以为每个 AI 助手单独设置读写权限，更换助手时无需迁移记录。

在演示中，Muse 建议在信用卡还款日前一天核对账单。你确认后，Hermes 在规划行程时便能看到这项安排。Muse 无需读取日历，Hermes 也看不到账单明细。

![总览显示未来两周的日程、社区活动改换集合地点的原因，以及 Muse 提交的日程建议。](docs/images/overview.zh-CN.png)

## 助手分工

多个助手可以共用一份日历。以下示例中，Hermes 可以直接添加日程，其余三个助手的建议需经你确认。

**[安排出行](docs/tour.zh-CN.md#赶火车)**<br>
Hermes 能查阅未来 14 天的日程，包括时间和地点。火车 09:10 发车，它将集合时间定在 08:40，地点是中央车站北口。

**[准备会议](docs/tour.zh-CN.md#明天的设计评审)**<br>
小豆可以查看未来 7 天的日程标题、日期和时间，看不到地点和备注。设计评审定在 15:00，它建议 14:40 开始准备两个问题。

**[核对账单](docs/tour.zh-CN.md#看不到日历也能建议添加日程)**<br>
信用卡还款日与照片存储续费日相隔一天。Muse 建议在还款日前一天的 19:00 一并核对。网站不提供付款功能。

**[准备面试](docs/tour.zh-CN.md#看不到日历也能建议添加日程)**<br>
只有 Grok Bot 能查阅求职记录。根据海湾电台的面谈要求，它建议提前一晚选好两段可以对外分享的户外录音。

![Hermes 可以直接新增日程。小豆、Muse 和 Grok Bot 的建议需要本人确认。](docs/images/agents.zh-CN.png)

## 在线体验

打开[在线演示](https://johnnyzlee.github.io/context-home/?lang=zh-CN)，依次选择 **查看建议 → 确认添加 → 预览 · Hermes**。新增日程会高亮显示。切换到 Muse，即可对比两位助手能读取的内容。

在线版使用虚构数据，在浏览器中模拟助手操作。点击 **重置** 即可恢复初始状态。请勿录入真实个人信息。

## 本地体验

如需测试完整应用和本地 API，可安装 Git 和 Node.js 24 后运行以下命令。演示使用内存数据库，无需注册账号、配置外部数据库或申请模型密钥。

~~~sh
git clone https://github.com/Johnnyzlee/context-home.git
cd context-home
npm ci
npm run demo:zh
~~~

打开终端中 **Open Context Home** 后的链接，确认 Muse 的建议，再查看 Hermes 能读到哪些内容。

1. 在 **总览** 的 Muse 卡片中，依次点击 **查看建议** 和 **确认添加**。日程中会新增“核对续费和即将到期的账单”。
2. 在 Muse 的 **预览权限** 中选择 **钱包 · 账单**，点击 **查看记录**。这里能查到账单金额和还款日，没有日程选项。
3. 返回 **全部助手**，打开 **Hermes → 预览权限**。日程中显示刚才确认的安排，账单明细则不可见。

[四个示例脚本](scripts/demo-agents.mjs)分别使用临时密钥调用本地 API，不连接同名产品或模型。界面支持中英文切换，已有记录保留原文。运行 `npm run demo` 可载入英文示例。

演示仅限本机使用。按 `Ctrl+C` 退出，重启后恢复初始数据。[更多示例与操作截图](docs/tour.zh-CN.md)

## 个人上下文

活动日期在飞书日历中，设备订单在京东，临时改道的原因却只在群聊中提过。不同助手能接入的应用各有局限。单独记下关键决定和理由，新助手获得授权后就能了解来由，无需查阅整段对话。

在[社区散步](docs/tour.zh-CN.md#从感兴趣到真的出门)的例子中，天桥电梯停运，参加者需要一条全程无台阶的路线。**日程** 记录新的集合地点，**事项进展** 保留改道原因。Hermes 获准读取这两处记录后，在活动前三天安排了侧门检查。

网站部署后，桌面和云端助手都能通过网址接入，无需访问家庭网络。你可以随时打开网页，核对安排、补充遗漏，清理不再需要的记录。

## 部署到云端

两种方案均需 Git、Node.js 24（含 npm）、PostgreSQL 命令行工具 `psql`、Neon 账号和[独立的 Postgres 数据库](docs/setup.zh-CN.md#先准备数据库)。

| 平台 | 所需账号与工具 |
| --- | --- |
| [Vercel](docs/setup.zh-CN.md#vercel) | Vercel 账号。使用 Vercel CLI 发布 Next.js 项目。 |
| [Cloudflare](docs/setup.zh-CN.md#cloudflare) | 已启用 Workers 付费计划的 Cloudflare 账号，以及运行中的 Docker。使用 Cloudflare Containers 运行网站。 |

[部署指南](docs/setup.zh-CN.md)涵盖数据库初始化、网站配置和上线检查，也提供了[可交给 Codex 或 Claude Code 的部署说明](docs/setup.zh-CN.md#交给编程助手)。请在本机或平台控制台输入密码和密钥，避免在对话中发送凭据。

## 接入自己的助手

接入的助手需要支持 HTTP 请求，或配合适配器使用。以每天早上生成一份会议简报为例，助手只需读取当天的日程。

1. 打开 **助手 → 新建助手**。在 **权限** 中，将 **读取范围** 设为 **范围内所有符合条件的日程**，**日期范围** 选 **今天**，可选字段只勾选 **时间**。将 **新增** 和 **修改** 保持为 **禁止**，点击 **保存权限**。
2. 通过 **预览权限** 核对可见内容，再生成独立密钥，存入助手的凭据管理工具。
3. 让助手在生成简报时[读取当天的日程](docs/agent-api.zh-CN.md#读取今天的日程)。更换助手时，可撤销旧密钥，单独为新助手授权。

### 权限预览

![本人保存的会议详情与小豆能读取的内容。小豆提交的会前准备建议需要确认。](docs/images/context-flow.zh-CN.svg)

日程权限按日期范围和字段设置。演示中，小豆既能读到设计评审，也能读到这 7 天内的“取生日蛋糕”。若标题也需保密，可关闭日程读取，仅允许提交新增建议。[对照查看两种视图](docs/tour.zh-CN.md#明天的设计评审)

文件可逐份分享。钱包、求职、日记等按整个模块授权。例如，Muse 获得钱包读取权限后，除账单外，也能查阅余额和会员信息。[各模块的授权范围](docs/agent-api.zh-CN.md#授权范围)

### 访问记录

**助手 → 今日访问** 按助手和模块统计当天返回的记录条数。同一条记录读取两次，计为两条。**访问记录** 中可查看每次请求的结果。

![今日访问按助手和模块列出返回的记录数量。](docs/images/today.zh-CN.png)

统计仅覆盖本站的 API 请求。撤销授权可以阻止后续访问，无法收回已经下载的副本。

## 功能一览

**总览** 显示未来 14 天的日程、最近更新的事项和一条待确认的建议。下列截图可点击放大。

| 关注 | 日程 |
| --- | --- |
| [![周末陶艺课的报名日期和社区电台的征集活动。](docs/images/radar.zh-CN.png)](docs/images/radar.zh-CN.png) | [![团队例会和领取录音设备的时间、地点与备注。](docs/images/schedule.zh-CN.png)](docs/images/schedule.zh-CN.png) |
| 先保存陶艺课的报名日期，确认能否借用工具后再决定是否参加。 | 安排已确定的活动、设备领取和归还时间。每周例会可设为重复日程。 |

| 事项进展 | 日记 |
| --- | --- |
| [![天桥电梯停运后，集合地点改到温室庭院。](docs/images/threads.zh-CN.png)](docs/images/threads.zh-CN.png) | [![一篇日记和次日补充的留言。](docs/images/diary.zh-CN.png)](docs/images/diary.zh-CN.png) |
| 按时间记录每次决定及其原因。再次规划路线时，可查阅上次的实地勘察记录。 | 按日期记录个人观察，日后可在原文下补充留言。演示中的四个助手均无权读取日记。 |

| 求职 | 钱包 |
| --- | --- |
| [![海湾电台声音编辑岗位的申请进度和作品面谈。](docs/images/career.zh-CN.png)](docs/images/career.zh-CN.png) | [![语言课试用期限和照片存储服务的续费日期。](docs/images/wallet.zh-CN.png)](docs/images/wallet.zh-CN.png) |
| 按职位整理招聘要求、沟通记录和下一步安排。面谈前可查阅作品要求，确认哪些录音可以对外分享。 | 集中查看订阅费用、试用期限和信用卡账单，便于在续费前评估是否调整套餐。 |

| 物品清单 | 文件 |
| --- | --- |
| [![家庭影院设备清单中记录了投影仪、笔记本电脑和音箱的型号与接口。](docs/images/inventory.zh-CN.png)](docs/images/inventory.zh-CN.png) | [![行程单、接线清单和证件副本占位文件。](docs/images/files.zh-CN.png)](docs/images/files.zh-CN.png) |
| 记录型号、接口和存放位置。筹备[家庭影院](docs/tour.zh-CN.md#周末在家看场电影)时，助手可以根据现有设备建议用 HDMI 连接电脑和投影仪，再把闲置音箱接入投影仪的 3.5 毫米音频输出口。 | 入住酒店时，可直接下载行程单，也可授权指定助手下载。权限仅适用于所选文件，最长一小时，可提前撤销。 |

文件保存在工作区数据库中，未采用端到端加密。演示中的证件副本仅为文字占位文件。请勿向演示环境上传真实证件。

| 笔记 | 设置 |
| --- | --- |
| [![社区活动的实地录音指南。](docs/images/notes.zh-CN.png)](docs/images/notes.zh-CN.png) | [![语言、外观和登录有效期。](docs/images/settings.zh-CN.png)](docs/images/settings.zh-CN.png) |
| 保存外出录音前的设备检查清单和现场录音指南。笔记以 MDX 文件保存在源码中。 | 切换语言和外观，查看登录有效期，进入助手管理页调整权限。笔记和设置均不向助手开放。 |

## 项目动态与反馈

[查看近期更新](https://github.com/Johnnyzlee/context-home/commits/main/) · [提交问题或使用建议](https://github.com/Johnnyzlee/context-home/issues)

报告问题时请使用虚构数据，并移除截图和日志中的个人资料、密钥及数据库连接信息。

[图文导览](docs/tour.zh-CN.md) · [部署指南](docs/setup.zh-CN.md) · [助手 API](docs/agent-api.zh-CN.md) · [English](README.md)
