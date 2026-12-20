# 01-Anatomy：静态结构总览

## 先抓一个反直觉的边界

很多人打开 pi-mono 会先找「built-in agent 角色」「内置扩展系统」和「UI 消息类型」。但在 `packages/agent` 里你什么都找不到——**内核只有 6 个源文件**，所有产品能力（自定义消息、三层工具包装、jiti 扩展、默认装配）全都在 `packages/coding-agent` 宿主外壳里从外向内注入。

![01-Anatomy：6 文件纯内核与 coding-agent 宿主外壳](figures/anatomy-overview.svg)

## 三句话带走骨架

- **零内置角色**：`Agent` 只是带钩子出口的裸循环，`systemPrompt` / `model` / `tools` 全部由 `AgentOptions` 注入。
- **状态随流走**：`systemPrompt` 是 readonly，变更以 `SystemMessage` 追加进 transcript，保护前缀缓存与分支重放。
- **外壳包内核**：`CustomAgentMessages`（声明合并）、`ToolDefinition`（Layer 3）与 `ExtensionRunner`（41 个事件重载）都在 `coding-agent` 层完成装配。

---

## 深水区：目录范围与阅读导航

### 目录范围

聚焦 pi-mono Agent 系统的静态结构：Agent 身份与配置、消息类型体系、工具注册链、扩展系统。

### 章节索引

- [1.1_Agent_Info.md](./1.1_Agent_Info.md): Agent 身份、AgentLoopConfig 钩子体系、Agent 类的公开 API
- [1.2_Message_Graph.md](./1.2_Message_Graph.md): AgentMessage 联合类型、声明合并扩展、convertToLlm 转换桥
- [1.3_Tool_Registry.md](./1.3_Tool_Registry.md): Tool / AgentTool / ToolDefinition 三层类型、工具允许列表、执行模式
- [1.4_Extension_System.md](./1.4_Extension_System.md): jiti 加载、ExtensionRunner 事件扇出、运行时 provider 注册

### 按问题读

- 想看"Agent 是什么、怎么配置"：[1.1_Agent_Info.md](./1.1_Agent_Info.md)
- 想看"消息怎么流经系统"：[1.2_Message_Graph.md](./1.2_Message_Graph.md)
- 想看"工具为什么有三层包装、allowlisting 怎么工作"：[1.3_Tool_Registry.md](./1.3_Tool_Registry.md)
- 想看"扩展怎么注入能力、事件怎么扇出"：[1.4_Extension_System.md](./1.4_Extension_System.md)

### 建议顺序

`1.1 -> 1.2 -> 1.3 -> 1.4`

---

## 版本史

<!-- archive -->
- **v0.75.3 → v0.86.1**：正文初版基于 v0.75.3 编写，历经 `SystemMessage` 进入 `Message` 联合、`state.systemPrompt` 只读化与 `AgentLoopConfig` 扩展。
- **v1.0.0 → v1.10.0**：`packages/agent` 收缩为 6 文件纯内核；工具层新增 `ToolExposure` 五档、`pi-schema` 校验底座、`reachesTools`、`outputSchema` 与 `pi.registerPendingNamespace()`/`getPendingNamespaces()`；扩展层升级至 41 个 `ExtensionAPI.on()` 重载与 22 项 `VIRTUAL_MODULES`。
<!-- /archive -->
