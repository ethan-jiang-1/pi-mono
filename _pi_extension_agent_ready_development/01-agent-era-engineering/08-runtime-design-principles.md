# 技术判断：Pi 的 runtime 为什么成立

## 问题

前几页讨论规则、投资、重写与决策权，回答的是「团队怎样用 agent 开发」。这一页回答另一半：Pi 本体在真实模型、真实终端、真实会话里为什么能工作。它不是 API 教程；机制细节在卷二、卷三与卷四，这里只抽象可迁移的技术判断。

![runtime 的六个设计判断：run、上下文、界面、工具、provider 与安全边界](./figures/runtime-design-principles.svg)

## 判断一：一次 run 是可检查的状态机

一次 run 不是「调用一次模型」。用户消息进入 active branch；Pi 用 system prompt、active branch、可用工具与模型设置组装请求；模型流式返回文本和工具调用；Pi 记录回复、执行每个工具、记录结果，再决定是否进入下一 turn。steering 消息插在当前 assistant turn 之后，follow-up 消息等 agent 完成已排队工作之后才进入（[E141](../_evidence/render.md#e141)）。

关键在边界：`agent_end` 结束的是一次 run，但自动重试、恢复、压缩或排队工作可以在其后继续；`agent_before_settle` 是最后一个可行动边界，`agent_settled` 是最终且仅通知（[E117](../_evidence/render.md#e117)）。因此「模型回复完了」不等于「工作做完了」。宿主要知道不会自动继续，应等 `agent_settled` 或 `waitForIdle()`。

对扩展的含义：不要用 `agent_end` 判断完成；清理放进幂等的 `session_shutdown`，因为取消、reload、会话替换与进程退出会汇聚到同一路径。状态机可检查，扩展才能被确定性测试，而不是靠「跑一次看起来正常」。

## 判断二：上下文是稀缺资源，必须工程化

Pi 把上下文当作有限资源管理。压缩在上下文超过阈值或用户执行 `/compact` 时触发；它从当前投影往回走，按 `keepRecentTokens` 找切点，摘要旧消息，追加带 `firstKeptEntryId` 的 `CompactionEntry`，下一次请求从保留区间重建上下文；原始条目仍留在会话树里（[E142](../_evidence/render.md#e142)）。

会话树还提供另外两种管理方式：切换分支时生成 `branch_summary`，保留被弃路径的教训；`context_edit` 以 append-only 方式改写早先上下文，原始历史不变（[E088](../_evidence/render.md#e088)）。扩展也可以参与压缩：`session_before_compact` 允许提供自定义摘要，并把摘要调用的 `usage` 计入会话统计（[E118](../_evidence/render.md#e118)）。

对扩展的含义：不要假设原始历史会一直原样进入下一次请求；需要跨压缩保留的状态应写进会话条目或扩展自己的存储，而不是只放在消息文本里。为长会话、压缩与分支写测试，否则「短会话能跑」会掩盖真实失败。

## 判断三：一个 agent core，多界面

interactive、print、JSON、RPC 与 SDK 不是五套 agent 实现，而是同一套 agent 与会话机制的不同外壳；`how-pi-works.md` 的原话是「All interfaces use the same agent and session mechanisms.」（[E146](../_evidence/render.md#e146)）。会话拥有对话、模型与工具、排队消息、压缩状态与扩展运行时；`dispose()` 中止工作并使扩展上下文失效（[E115](../_evidence/render.md#e115)）。

对扩展的含义：UI 是可选层，不是默认层。JSON 与 print 模式没有 UI；RPC 模式能转发对话框与通知，但不能转发自定义终端组件；用 `ctx.mode === "tui"` 与 `ctx.hasUI` 守卫，并让工具与事件行为独立于渲染（[E121](../_evidence/render.md#e121)）。只在 TUI 测过的扩展，在无头模式里会失败。

自定义终端组件则遵循 `tui.md` 的 component 模型：按可用宽度渲染行数组，行是只读的，状态变化时 invalidate 并请求重绘；可见宽度要按终端列测量，而不是字符串长度（[E145](../_evidence/render.md#e145)）。这把「界面」还原成渲染问题，而不是业务逻辑的一部分。

## 判断四：工具是合同，不是函数

工具定义 name、model-facing description、参数 schema 与 `execute()`；结果同时服务两个读者：模型看 `content`，宿主机与脚本看 `details`/`structuredContent`。这不是装饰，而是合同：嵌套模型调用的 `usage` 要并入工具结果；带数据的失败应返回 `isError: true` 而不是抛出；同一 assistant 消息里的工具默认并行，共享可变状态的工具要声明 `sequential`；改文件的工具要用 `withFileMutationQueue()` 包住完整的读-改-写（[E143](../_evidence/render.md#e143)）。

工具还有收回与暴露语义：工具不能注销，只能以 `exposure: "hidden"` 重注册收回；`terminate: true` 需要同批每个已完成工具都同意才跳过自动后续（[E143](../_evidence/render.md#e143)）。

对扩展的含义：先想清楚「模型看到什么、宿主看到什么、失败时两者各看到什么」，再写 `execute()`。不要用抛异常代替带数据的失败；不要让两个工具在没有队列的情况下改同一个文件；不要假设工具能动态消失。

## 判断五：provider/model 是可替换层

`pi-ai` 把多 provider 压成一个统一 API：provider collections、automatic auth resolution、token 与成本追踪，以及会话内 hand-off 到其它模型（[E144](../_evidence/render.md#e144)）。跨 provider 移交会保留文本、工具调用与工具结果；来自不同模型的 thinking 块会被丢弃，因为签名与加密推理只对产出它的模型有效（[E144](../_evidence/render.md#e144)）。

对扩展的含义：不要把某一个 provider 的怪癖写进扩展的公共语义；不要假设模型永远有同样的上下文窗口、工具调用格式或 thinking 能力。provider 特定的认证、模型发现与请求处理应留在 provider 扩展或 `models.json`，而不是散落在工具代码里。

## 判断六：安全边界在 OS，不在 transcript

Pi 不含内建权限系统，默认以启动它的用户与进程权限运行；project trust 控制项目资源是否加载，但不使内容或其后果变安全；文件、评论、指令、命令输出与模型回复都可能通过 prompt injection 影响模型（[E087](../_evidence/render.md#e087)）。安全来自限制 Pi 能访问的文件、凭据、进程与网络服务，而不是来自盯着 transcript。

对扩展的含义：第三方 package 可以执行扩展代码，其 skills 可以指示模型运行程序，所以安装前要审阅源码；不要把「用户批准了 project trust」当成 sandbox；需要更强边界时，用容器、虚拟机或受限 OS 用户。扩展可以实现权限确认，但那是扩展行为，不是核心承诺。

## 对扩展仓作者

把这六条当设计检查表：

1. run 的完成边界是什么？测试等的是 `agent_end` 还是 `agent_settled`？
2. 上下文被压缩或分支后，哪些状态必须还在？它们存在哪里？
3. 哪些行为依赖 UI？在 JSON、print、RPC 模式里怎么退化？
4. 每个工具的模型面、宿主面、失败面是什么？并发与文件变更安全吗？
5. 换一个 provider 或 model，哪些假设会破？
6. 这段代码在什么 OS/凭据/网络边界里运行？谁审阅过它依赖的第三方代码？

每条都可以用 Pi 的公开机制验证：faux provider 断言事件与状态合同，真实会话验证可见行为，干净 agent dir 验证安装形态，session JSONL 检查实际发生了什么。

## 相关入口

- [术语与心智模型](../02-extension-development/02-terms-and-mental-models.md)：run、会话、工具、模式与验证词汇。
- [扩展点地图](../02-extension-development/03-extension-points-map.md)：`ExtensionAPI`、MCP、Codemode 与虚拟模型。
- [会话可检视性](../03-repo-harness/04-session-inspectability.md)：JSONL 合同、会话树与 `/ir`。
- [测试分层](../04-sdlc-reference/05-testing-layers.md)：faux provider、交互 smoke 与 evals。
- [外部对照](./09-community-and-industry-perspective.md)：看「安全边界在 OS」在真实世界（Lethal Trifecta 与 OpenClaw/ClawHub 事故）的反证，以及极简内核为何顺应 Bitter Lesson。

## 限度

- 本页是对 Pi 文档与源码的归纳，不是 Pi 官方宣布的设计方法论，也不是「这些选择必然带来更好结果」的因果证明。
- 机制会演进；核对时以本语料钉定的基线 tag 为准，不把工作树现状当成基线事实。
- 本页不覆盖 provider 实现细节、TUI 组件目录与全部扩展事件；需要 API 签名时读 `extensions.md`、`sdk.md`、`compaction.md` 与 `tui.md`。
