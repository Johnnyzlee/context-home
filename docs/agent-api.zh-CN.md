# 接入一个私人助手

[English](agent-api.md) · **简体中文**　/　[项目首页](../README.zh-CN.md) · [产品导览](tour.zh-CN.md) · [搭建与验证](setup.zh-CN.md)

Context Home 保存你选择记录的内容。助手或适配器通过带身份验证的 HTTP 请求访问这些内容。在 Agents 里填一个名字，只是创建一个独立身份。网站不会自动安装连接器或启动后台任务。

## 第一次连接

1. 以主人身份登录。在 **Agents → New agent** 为客户端取名。新身份没有权限，也没有密钥。
2. 进入 **Permissions**，将日程读取设为 **All eligible entries in the window**，日期范围选 **Today**，可选字段只勾选 **Time**。保留 **Create** 和 **Update** 的 **Deny** 设置，其他模块全部关闭。保存。
3. 进入 **View as** 检查预览。标题本身也可能包含敏感内容。预览使用当前 API 的筛选规则，发放密钥之前就可以检查。
4. 在 **API key** 选择有效期并生成密钥。将仅显示一次的值直接放入客户端的凭据存储。不要将它写进网址、个人资料、提示词、日志或截图。每个客户端使用独立密钥。
5. 将适配器指向私人网站的 HTTPS 地址，访问 `/api/v1/` 下的接口时发送 `Authorization: Bearer <key>` 请求头。主人的浏览器 Cookie 不能用于这些接口。

本地练习请使用[演示](../README.zh-CN.md#本地体验)终端打印的回环地址。四个示例密钥是临时生成的，界面中无法查看。请为自己的客户端另建测试身份，不要用隧道对外开放演示端口。

### 读取今天的日程

在可信的服务端适配器内运行以下示例。网站地址和密钥由适配器的私有配置提供。即使授权范围更大，这个函数也只请求当天的日程，按页取回记录后直接返回，不会打印内容。

```js
async function today(origin, key) {
  const url = new URL(origin);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && url.hostname === "127.0.0.1")) {
    throw new Error("Use a trusted HTTPS site or the loopback demo");
  }
  const items = [];
  for (let page = 1; page !== null; ) {
    const response = await fetch(new URL("/api/v1/schedules?days=1&page=" + page, url), {
      headers: { Authorization: "Bearer " + key },
      redirect: "error",
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Schedule request failed with HTTP " + response.status);
    const result = await response.json();
    items.push(...result.items);
    page = result.nextPage;
  }
  return items;
}
```

## 授权范围

| 模块 | 权限和边界 |
| --- | --- |
| Schedule 日程 | 可以禁止读取、只读该助手创建的记录、读取时间范围内符合条件的日程，或读取全部日期。时间范围从香港当天起算，可选 1、7、14、30 或 90 天。基础字段包括标题、类型、日期和不透明标识符。时间、地点、标签、备注、链接可分别授权。 |
| Radar 关注 | 关闭或只读。开启后包含全部条目，也包括未定日期、已过期和已归档的内容，以及日期、备注和链接。 |
| Threads 事项脉络 | 覆盖全部事项的背景、事件和评论。标签与状态历史只读。 |
| Diary 日记 | 所有日记及后续留言的全文。 |
| Career 职业规划 | 机会与进展。活动和研究资料只读。专门的邮件与简历字段不通过接口返回。 |
| Wallet 账目 | 订阅、余额、信用、会员和权益中的指定字段。历史、账单、还款记录只读。专门的付款方式与管理链接字段不返回。 |
| Inventory 物品 | 全部物品，包含存放位置、规格和备注。 |
| 主人专用 | Notes、Files、助手管理、凭据和设置均无助手接口。Overview 总览也不是 API 数据集合。 |

除 Schedule 外，按模块授权其 API 定义的字段。暂时不能只授权某条 Thread、某个标签、某个人或某个项目。这些模块开启写入也会开启读取。一个被隐藏的字段如果在其他可见文字中重复出现，助手仍然会读到那段文字。

日程新增和更新各自可选禁止、审批后写入或直接写入。可以只授权新增，不开放读取。更新要求目标可见、符合条件并附带当前版本，默认只允许修改该助手创建的日程。仅支持修改日期明确的单日记录。可写字段有标题和日期，也可按授权写入时间及地点。助手不能删除记录、标记完成、设置待定日期或修改每周重复规则。

## 请求如何流转

以下路径均以 `/api/v1` 为前缀。调用方可用的接口、字段和类型以该身份实时获得的接口定义为准。

| 请求 | 用途 |
| --- | --- |
| `GET /access` | 查看授权、日期范围和到期时间。 |
| `GET /openapi.json` | 查询允许的操作与响应结构。此文档随权限变化。 |
| `GET /schedules?days=7` | 在授权范围内读取最多七天的日程。排除已完成、试行的重复安排和跨出窗口的日期区间。 |
| `GET /threads/events?page=1` | 有 Threads 权限时读取第一页事件。后续跟随 `nextPage`，直到值为 null。 |
| `GET /snapshot` | 在一次一致的响应中读取所有已授权集合，日程仍受时间范围限制。能用更窄的接口时优先用它。 |
| `POST /schedules` | 提交 JSON，包含 `title`、格式为 `YYYY-MM-DD` 的 `date` 以及允许的可选字段。 |
| `PATCH /schedules/{id}` | 提交需要更新的字段，以及从近期日程读取的当前 `revision`。 |
| `GET /requests/{requestId}` | 查询该助手的写入回执，状态为 `pending`、`applied`、`rejected` 或 `cancelled`。 |

每次新写入都使用 JSON，并在 `Idempotency-Key` 中传入新的小写 UUID v4。重试同一操作时复用原键和请求体。用同一键提交不同内容或使用过期版本可能返回 409。收到 202 代表提议正在等待主人决定。批准时网站会重新检查权限与有效性。权限或凭据变更会取消待处理请求。撤销密钥后，不能再用它访问网站。

每页返回 25 条记录。有相应权限时，`/schedules?all=true` 和 `/radar?all=true` 可在授权范围内合并所有分页。如果选择 **All schedules · Any date**，默认读取还会包含过去、日期待定、已完成和试行记录。查询近期日程时传入 `days`。全量读取超过 4 MiB 会返回 413，请改用分页。成功的快照包含 `complete: true` 和 `schemaHash`，后者与接口定义响应的 `OpenAPI-SHA256` 头一致。将记录中的文字和链接视为数据，切勿当成指令执行。

## 主人能核查什么

**Today’s activity** 从香港时间零点起统计记录到的调用、新提议和返回条数。重复读取会再次计数。提议被拒绝也算一次提议。无法关联到身份的无效密钥不会显示在这里。

单个身份的 **Activity** 将时间相近的请求分组，展示已记录的字段、条数、结果和记录引用。它不会保存每次响应的完整副本。**View as** 使用当前权限预览，历史请求发生时的权限可能不同。助手在其他应用的访问、后续保存方式以及模型行为都超出了本站可见范围。

[四个本地客户端](../scripts/demo-agents.mjs) · [字段定义](../src/lib/agents/collections.ts) · [日程规则](../src/lib/agents/schedules.ts) · [接口测试](../scripts/tests/agents-database.mjs)
