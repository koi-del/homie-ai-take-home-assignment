<p align="right">
  中文 | <a href="./README.en.md">English</a>
</p>

# 新加坡租房智能助手

这是 Homie AI 工程实习测试项目，目标是构建一个可解释的、多轮对话式新加坡租房助手。

用户可以通过自然语言描述租房需求，智能助手将逐步澄清预算、地点、房型、通勤、租期和生活偏好，并基于指定的虚构房源数据进行检索和推荐。

## 产品设计思路

我把这个项目设计成一个“租房决策工作台”，而不是一个只会聊天的问答机器人。目标用户是正在新加坡找房、但还没有完全明确需求的人，例如学生、刚到新加坡工作的租客、家庭搬家用户，或者对预算、地点、租期和生活条件存在取舍的人。

真实找房的难点不是单次搜索，而是连续决策：

- 用户一开始往往只说出部分条件，例如“离 NUS 近”“预算 1000 左右”；
- 条件会在对话中改变，例如从 condo 改成 HDB、从严格地点改成可接受周边；
- 房源数据并不干净，租金、房型、面积、宠物、租期和中介费可能缺失或互相矛盾；
- 有些问题无法从数据中精确回答，例如完整通勤时间、租金能否谈判、当前是否仍可租；
- 有些用户请求涉及国籍、族裔或其他敏感偏好，产品需要既保持帮助意图，也避免歧视性筛选。

因此我将界面拆成两个互补部分：

- 左侧/中间的对话区负责自然语言澄清、追问、解释和修改需求；
- 右侧证据工作台负责展示结构化条件、候选房源、匹配原因、数据缺口、待核实事项和房源对比。

这样的设计让用户可以用自然语言表达模糊需求，同时始终看到系统到底依据哪些数据做推荐。对评估者而言，也能清楚判断推荐是否 grounded，而不是只看到一段听起来合理但不可验证的回答。

## 产品与取舍思考

本项目的核心取舍是：模型负责理解和表达，确定性代码负责事实、检索和排序。

我没有让 LLM 直接从原始房源列表中自由挑选，因为这样很容易出现幻觉、忽略脏数据或把缺失字段说成确定事实。相反，LLM 只输出受 Schema 约束的意图和状态补丁，后续筛选、排序、caveats、可信度和对比都由 TypeScript 代码执行。最后生成回复时，模型只能看到经过清洗和脱敏的证据包。

几个难 case 的处理策略：

- 需求不完整：如果预算、地点或房型等关键条件不足，Agent 会先问一个最有价值的问题，而不是一次性问很多表单字段。
- 需求冲突：当严格条件没有完全匹配时，系统会展示 trade-off 方案，例如放宽预算、地点、租期、宠物或房型，并计算每种调整会增加多少房源。
- 用户授权“你来决定”：当预算和地点已经足够明确时，Agent 会直接给出 best-effort 推荐，不会继续卡在房间或整租这种可开放条件上。
- 敏感请求：系统不会使用 tenantPreferences 中的国籍、族裔等敏感字段进行筛选或排序，而是温和解释边界，并引导用户改用预算、地点、生活习惯、语言沟通等中性条件。
- 通勤问题：数据只包含最近 MRT 和步行时间，所以系统不会虚构完整路线或总通勤时间；若涉及 NUS、CBD、Jurong East 等目的地，只能做区域启发式排序，并提示用户用 TransitLink 或地图核验完整路线。
- 租金谈判：如果数据没有明确 negotiable 字段，系统不会断言“可以谈”，只会根据 direct owner、agent fee、市场语境和房源字段给出可询问方向。
- 脏数据：重复 ID、异常租金、缺失 MRT、房型矛盾、面积缺失等不会直接丢弃，而是进入数据质量标记和可信度评分，帮助用户知道哪些点需要看房前确认。

## 当前开发阶段

Agent 核心层、聊天 API、多轮对话、证据工作台和房源对比流程已经连通。

当前界面采用“对话轨道 + 证据工作台”的双栏结构：对话负责澄清和修改需求，结构化工作台负责展示当前条件、短名单、匹配依据、待核实事项与逐项对比。这样既保留自然语言交互，也让确定性检索和数据证据成为产品主体。

- app/：页面、布局和服务端路由。
- components/：客户端 UI 组件和交互逻辑。
- app/api/：服务端 HTTP 接口边界。
- data/：作业提供的房源数据和测试会话，保持原始数据不被替换。
- next.config.ts：Next.js 工程配置。
- package.json：项目依赖和运行脚本。
- lib/listings/：房源类型、标准化和确定性搜索逻辑。
- lib/agent/：Agent 数据契约、Zod Schema 和会话状态合并逻辑。
- server/agent/provider/：模型服务适配、Function Calling、超时重试和错误分类。
- server/agent/orchestrator.ts：意图分流、状态合并、检索、证据封装和降级回复。
- server/agent/retrieval.ts：会话条件到确定性检索条件的映射。
- server/agent/prompts/：意图分析和 grounded 回复的系统规则。
- server/config/：服务端环境变量校验。
- server/listings/：服务端房源目录加载。

当前页面已经包含：

- 多轮对话轨道；
- 会随对话更新且可移除条件的 Living Brief；
- 示例提问入口；
- 服务端健康检查接口；
- 房源标准化、去重和质量标记；
- 基于预算、地区、房型、租期、日期和生活条件的筛选；
- 房源匹配度、推荐理由和 caveats；
- 房源逐条件判别：已满足、未满足、数据未知和区域推断；
- 独立的数据可信度评分，避免缺失字段被误认为已验证事实；
- 居住区域硬筛选与工作/学校目的地软排序同时生效；
- 通勤结果明确区分可验证事实、区域启发式判断和需要用户自行确认的内容；
- 区分严格预算上限与可调整目标预算，并限制灵活预算的自动扩展范围；
- 区分最长可接受租期与明确的精确租期要求；
- 支持 Condominium/condo 等房型别名，以及家具配置和空调要求的结构化筛选；
- 房源搜索 API；
- 多轮会话状态模型；
- set、clear、replace、append、remove 状态更新语义；
- 房型冲突自动修正和过期推荐清理；
- 敏感或模型虚构字段拦截；
- 强制 Function Calling 和返回参数二次校验；
- Provider 会按模型家族自动选择 thinking mode、Function Calling 方式和结构化输出兼容策略；同一 Qwen 3.7 Max 家族切换日期版本只需修改 `.env.local` 的 `LLM_MODEL`；
- 429、5xx、网络失败和超时的有限重试；
- 认证、限流、模型不存在等稳定错误代码；
- 不调用真实模型的 Fake Provider 和测试；
- 澄清、搜索、房源追问、概念解释、条件取舍、敏感请求和重置分支；
- 会话状态到房源检索条件的确定性转换；
- 只向回复模型提供经过校验的房源字段，不提供敏感租客偏好；
- 无完全匹配时逐项放宽约束并计算可新增的房源数量；
- 无完全匹配时展示调整成本、变化说明和新增选择数量；
- 推荐短名单在保持排序的同时进行确定性的区域多样性控制；
- 提供可重复的离线排序评估，覆盖预算、房型别名、生活条件、通勤可信度、脏数据和推荐多样性；
- 回复模型超时或失败时保留状态和推荐结果，并返回确定性降级回复；
- 用户明确授权“你来决定”时，若预算和地点已经足够，Agent 会保持房型开放并直接给出 best-effort 推荐，不会重复追问房间或整租；
- 面向前端的 POST /api/chat 聊天接口；
- `/api/chat` 支持 SSE 流式回复，按“分析需求 → 检查房源 → 生成回答”推送阶段状态和增量文本；
- 前端支持逐步渲染、响应中止、错误重试和无横向抖动的自动滚动；
- 真实模型端到端 Agent 冒烟测试；
- 真实 `/api/chat` 多轮对话与最近 12 条消息上下文；
- 当前需求摘要和可见的状态变化反馈；
- 垂直房源短名单和选中房源的三段式证据详情；
- 事实、匹配理由和待核实 caveats 的明确分区；
- 用户主动选择 2–3 个房源的逐字段对比；
- 左侧动态历史搜索与“已选择房源”列表，支持点击恢复历史询问、选中房源和对比视图；
- 桌面对话区与证据区之间支持拖动、键盘调整和比例记忆，并通过动态边界保持两侧可读；
- 指定房源追问、无结果条件调整和一键重置；
- 与实际内容结构一致的加载骨架、接口错误重试和降级提示；
- 桌面证据工作台，以及移动端 Chat、Results、Brief 三视图；
- 键盘操作、可见焦点、减少动画偏好和无页面横向溢出；
- 网站专用 Open Graph 和 X 分享预览图；
- 基于 Node.js SQLite 的用户工作区持久化：匿名用户 Cookie、历史搜索、完整对话、结构化需求、推荐结果、当前房源和对比选择均可恢复；
- 本地开发和生产构建配置。

当前页面已经可以完成从自然语言需求、条件提取、房源检索、证据审阅、候选房源对比到指定房源追问的完整用户流程。

## Agent 系统设计

核心原则是让模型负责语言理解和表达，让 TypeScript 代码负责业务事实和执行。

    用户消息
       ↓
    LLM Function Calling：识别意图并输出受 Zod 约束的状态补丁
       ↓
    会话状态机：执行 set / clear / replace / append / remove 和冲突修正
       ↓
    确定性检索：过滤硬条件、计算匹配度、生成理由和 caveats
       ↓
    房源评价：逐条件输出状态、匹配层级和数据可信度
       ↓
    证据封装：移除敏感 tenantPreferences，只保留可验证房源字段
       ↓
    LLM grounded 回复：只能基于应用提供的状态、房源证据和政策说明作答
       ↓
    若回复生成失败：返回确定性降级文案，已更新的状态和推荐不会丢失

对通勤条件，数据只提供最近 MRT 和步行时间，因此系统只能将已知目的地附近区域作为软排序信号，不会虚构端到端通勤时间。对国籍、种族或族裔要求，系统不会读取相关字段进行筛选或排序，而是引导用户使用预算、地点、房型和生活习惯等中性条件。

房源推荐将“匹配度”和“数据可信度”分开计算。匹配度用于表示房源对当前条件的适合程度，数据可信度用于反映缺失字段、异常租金、重复编号和房型矛盾等数据风险。即使匹配度较高，数据可信度较低的房源仍会被标记为需要验证。通勤限制不会被伪装成精确路线结论：如果只有目的地与区域映射，证据状态会标记为启发式判断，并提示用户自行核验完整路线。

### 需求抽取与状态管理

每一轮用户消息都会先进入意图分析阶段。模型不会直接修改业务数据，而是通过 Function Calling 返回一个结构化补丁：

- `intent`：区分搜索、澄清、房源追问、概念解释、取舍建议、敏感请求和重置；
- `patch.set`：设置预算、地点、房型、租期、入住日期、生活偏好等标量字段；
- `patch.clear`：清除用户明确放弃的旧条件；
- `patch.collections`：对地区、房源类型、必需条件和偏好条件执行 replace、append 或 remove；
- `referencedListingId`：记录用户正在追问的具体房源；
- `needsClarification` 和 `missingCriticalFields`：判断是否需要继续追问。

这些输出会经过 Zod 二次校验，再交给会话状态机合并。状态机负责处理冲突和一致性，例如用户从 common room 改成 whole unit 时会清理不再适用的 room type；用户切换地区或预算后，会清理过期的推荐 ID，避免右侧证据工作台继续展示旧结果。

### 检索与推荐

推荐不是由模型直接生成，而是由确定性检索模块完成。系统会把对话状态转换成检索条件：

- 预算、listing type、room type、卧室数、租期、入住日期、宠物、做饭和水电等作为硬条件或强约束；
- 地点和目的地会分开处理：用户明确指定居住区域时作为更强筛选；学校或工作地点作为软排序和解释信号；
- amenities、direct owner、中介费、家具、空调等进入加分和说明；
- 数据缺失或矛盾不会被模型补全，而是进入 caveats。

每个候选房源会得到匹配分数、fit tier、match reasons、criteria evidence 和 data confidence。前端右侧展示的是同一份推荐对象，因此聊天回复、短名单、证据详情和对比表不会各讲各的。

### 使用的 AI 能力

我主要使用了三类 AI 能力：

- Function Calling：把自然语言需求转换成受控的结构化状态补丁；
- Grounded response generation：在已有状态和房源证据基础上生成自然语言解释；
- Streaming：把“理解需求、检查房源、生成回答”的过程分阶段返回给前端，减少等待感。

没有使用 LLM 做自由检索或自由排序，是因为这个任务的评估重点包含 grounded、不幻觉和脏数据处理。让业务代码掌握检索和证据封装，比让模型直接从 JSON 中挑房源更稳定。

## 工程实现

### 技术栈

- Next.js App Router：同时承载前端页面和服务端 API；
- React：构建对话区、证据工作台、短名单、对比表和移动端视图；
- TypeScript：定义房源、对话状态、推荐结果和工作区数据契约；
- Zod：校验模型输出、API 请求和工作区持久化输入；
- Tailwind CSS：实现响应式布局、拖动分栏、状态标签和中英文界面；
- Vitest：覆盖数据标准化、搜索、状态机、Provider、回放和前端关键逻辑；
- Node.js 22 SQLite：保存匿名用户工作区、历史搜索、完整对话和已选房源；
- Railway + Dockerfile：部署线上可访问版本，并通过 Volume 持久化 SQLite 数据。

### 数据流

整体数据流如下：

    data/listings.json
       ↓
    标准化与质量标记
       ↓
    服务端房源目录
       ↓
    用户消息 + 当前 conversation state
       ↓
    LLM 结构化意图分析
       ↓
    状态机合并和冲突修正
       ↓
    确定性检索、排序、证据生成
       ↓
    Grounded 回复生成
       ↓
    前端对话区 + 证据工作台 + SQLite 工作区持久化

前端不会直接读取原始房源敏感字段。`tenantPreferences` 只在服务端数据层存在，不进入推荐证据包，也不会用于敏感条件筛选。

### 脏数据处理

作业数据中包含缺失字段、重复行、异常值和格式不一致的问题。我的处理策略是“标准化后保留，但显式标记风险”：

- 租金、面积、日期、房型、租期和布尔字段会先归一化；
- duplicate id、invalid rent、missing MRT、missing size、suspicious rent、room-bedroom contradiction 等会进入 `qualityFlags`；
- 推荐时把“能确定满足的条件”和“数据未知的条件”分开展示；
- 数据可信度独立于匹配度计算，避免高匹配房源看起来像所有事实都已验证；
- 对缺失的谈价、完整通勤、实时可租状态等字段不做推断，只提示用户联系发布方确认。

### 部署

项目已部署到 Railway：

    https://homie-ai-production.up.railway.app

选择 Railway 的原因是它能比较直接地支持 Node.js 服务和持久化 Volume。生产环境使用 Dockerfile 构建 Node.js 22，Railway 注入运行端口，SQLite 数据库存放在 `/app/.data/homie.sqlite`，对应 Volume 挂载路径为 `/app/.data`。

环境变量通过 Railway Variables 配置，包括 `LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`、`LLM_TIMEOUT_MS`、`LLM_MAX_RETRIES` 和 `HOMIE_DB_PATH`。本地 `.env.local` 不进入 GitHub，只保留 `.env.example` 说明所需字段。

## 开发过程与问题复盘

开发时我按“先让系统可信，再让体验顺滑”的顺序推进。

第一步先搭建 Next.js + TypeScript 工程骨架，并读取作业数据和 10 组样例会话。这个阶段的重点不是界面，而是确认数据字段、脏数据类型、参考日期 `2026-07-28` 和敏感字段边界。

第二步实现确定性房源标准化和检索。这里遇到的主要问题是字段并不总是干净：有重复编号、缺失面积、异常租金、房型和卧室数量矛盾、MRT 信息缺失等。因此我没有简单过滤掉这些数据，而是建立质量标记和数据可信度，让推荐结果既能使用数据，也能暴露风险。

第三步接入 LLM。最初如果直接让模型自由回答，结果会出现推荐列表和右侧证据不一致的问题。后来我把模型输出限制为 Function Calling + Zod Schema，模型只负责识别用户意图和生成状态补丁，真正的检索和推荐都回到应用代码中执行。这样可以保证 UI、推荐排序和回复依据来自同一份结构化结果。

第四步针对 10 组样例会话做回放测试。手动测试中发现了几类问题：用户说“随便推荐你觉得最好的”时系统过度追问；用户精确追问某个房源后右侧推荐没有同步更新；涉及种族/国籍偏好的回复不够有温度；无匹配时只讲 trade-off 没给房源预览。后来分别补了 best-effort 推荐分支、selected listing 同步、敏感请求政策回复、trade-off 房源预览和语义断言。

第五步重构前端体验。最初的界面更像传统后台，信息密度和可读性不稳定。后续改成对话区 + 证据工作台，增加可拖动比例、历史搜索、已选房源、对比视图、中英文切换和流式输出，让它更像一个真实可用的租房 agent 产品。

最后部署到 Railway。由于项目使用 Node.js 22 内置 SQLite 保存用户历史，部署时需要持久化 Volume。上线过程中还处理了 Railway 服务端口和容器端口不一致的问题，最终将数据库放在 `/app/.data/homie.sqlite`，并用 `/api/health`、`/api/chat`、`/api/workspace` 验证线上服务。

界面设计规范记录在 `DESIGN.md`，产品约束和长期事实记录在 `PRODUCT.md`。

## 本地运行

首先安装依赖：

    npm install

启动开发服务器：

    npm run dev

然后访问：

http://localhost:3000

## 常用命令

类型检查：

    npm run typecheck

生产构建：

    npm run build

启动生产版本：

    npm run start

执行一次真实模型 Function Calling 冒烟测试：

    npm run smoke:llm

执行完整 Agent 链路的真实模型冒烟测试：

    npm run smoke:agent

执行 10 组样例会话的真实模型自动回放和语义断言：

    npm run replay:llm

`smoke:agent` 会验证自然语言分析、状态合并、房源检索和 grounded 回复。两个冒烟命令都会读取 `.env.local` 并产生真实模型请求；普通测试和生产构建不会调用真实模型。

`npm test` 默认会使用脚本化 Provider 回放全部 10 组样例，共 43 个轮次，验证状态机、确定性检索和房源证据契约，不产生网络请求。`replay:llm` 才会调用真实模型，检查敏感请求、冷启动澄清、房源追问、条件变更和推荐证据等语义行为，并在失败时返回非零退出码。需要单独回放某组时可使用 `REPLAY_SESSION_ID=session-05-contradictory-central npm run replay:llm`。

当前 Agent v2 回归结果：71 个本地测试通过；使用当前 `.env.local` 模型完成真实模型自动回放 10 组会话、43 个轮次，语义问题数为 0；模型或网络异常时保留确定性房源结果并进入保护性降级回复。无完全匹配时，取舍方案会同时返回对应的真实房源预览，并与当前精确匹配结果分开，避免把放宽条件的房源误标为精确匹配。比较整套房与主人房时，右侧会同时展示两种户型路径，并明确标出入住人数不匹配的对比参考房源。

### 用户工作区持久化

工作区接口为 `GET/POST /api/workspace`。服务端使用 Node.js 22 内置的 SQLite 能力，默认将数据库写入 `.data/homie.sqlite`，该目录已加入 Git 忽略。浏览器首次访问时获得一个 HttpOnly 的 `homie-user-id` Cookie，作为当前演示用户的工作区标识；不同浏览器用户拥有相互隔离的搜索历史。

每次完成对话或改变房源选择后，系统会保存：

- 用户的基本工作区资料和语言偏好；
- 搜索标题、完整对话和最近状态；
- 结构化租房条件、推荐结果和当前选中房源；
- 2–3 个房源的对比选择。

左侧“最近搜索”会读取数据库中的会话列表，点击后恢复对应的历史询问，而不是重新发起一次模型请求。

排序与推荐策略离线评估：

    npm run evaluate:ranking

该命令当前包含 5 组确定性检查，结果必须全部通过后才会返回成功状态。

## 服务端健康检查

项目提供基础健康检查接口：

http://localhost:3000/api/health

正常响应示例：

    {
      "ok": true,
      "service": "singapore-rental-agent",
      "phase": "agent-orchestrator",
      "llm": {
        "configured": true,
        "model": "configured-model-name"
      }
    }

## 房源搜索接口

当前阶段提供一个确定性房源搜索接口，供后续 Agent 调用：

http://localhost:3000/api/listings?maxRent=1000&area=east&listingType=room

支持的查询参数包括：

- maxRent：最高月租；
- area：地区或地区组，例如 east、west、central、cbd；
- propertyType：房源类型；
- listingType：room 或 whole_unit；
- roomType：master_room 或 common_room；
- bedrooms：卧室数量；
- minBedrooms：最少卧室数量；
- minSizeSqft：最小面积；
- minOccupants：最少可入住人数；
- maxLeaseMonths：可接受的最长租期要求；
- availableBefore：最晚入住日期；
- cookingRequired：是否要求允许做饭；
- petFriendlyRequired：是否要求允许宠物；
- utilitiesRequired：是否要求包含水电；
- requiredAmenities：必须提供的设施，使用英文逗号分隔；
- preferredAmenities：偏好的设施，使用英文逗号分隔。

接口会返回标准化后的房源、匹配度、匹配理由、数据质量提示和参考日期。

敏感的 tenantPreferences 字段不会直接返回给前端。

## 聊天接口

Agent 的统一入口是：

    POST /api/chat

最小请求：

    {
      "message": "I need a common room in Tampines under S$1,200.",
      "history": []
    }

后续轮次由前端把上一次返回的 `state` 原样传回，并在 `history` 中附带最近最多 12 条已完成消息。当前轮的用户消息只放在 `message` 中。

    {
      "message": "Does the top pick include utilities?",
      "history": [
        {
          "id": "user-1",
          "role": "user",
          "content": "I need a common room in Tampines under S$1,200."
        },
        {
          "id": "assistant-1",
          "role": "assistant",
          "content": "..."
        }
      ],
      "state": {
        "revision": 2,
        "maxRent": 1200,
        "areas": ["Tampines"],
        "listingType": "room",
        "roomType": "common_room",
        "propertyTypes": [],
        "mustHave": [],
        "niceToHave": [],
        "lastRecommendedListingIds": ["SG0328"]
      }
    }

成功响应包含：

- `mode`：前端应展示的交互模式；
- `assistantMessage`：基于证据生成的自然语言回复；
- `state` 和 `stateChanges`：完整会话条件与本轮变化；
- `recommendations`：安全房源证据、匹配理由和 caveats；
- `relaxationOptions`：无完全匹配时可调整的条件及新增数量；
- `analysis`：意图和置信度；
- `degraded`：是否使用了确定性降级回复。

前端请求会通过 `Accept: text/event-stream` 使用流式模式。流中包含四类事件：

- `status`：当前阶段和用户可见提示；
- `delta`：模型回复的增量文本；
- `complete`：完整 Agent 结果，前端据此一次性提交状态、推荐和证据工作台；
- `error`：可重试的模型或网络错误。

未声明 `text/event-stream` 时，接口仍保留原有 JSON 响应，方便脚本和服务端测试调用。

## 线上部署验证

当前生产版本部署在 Railway：

    https://homie-ai-production.up.railway.app

部署配置：

- 使用 Dockerfile 构建 Node.js 22 运行环境，确保服务端 SQLite 能在生产环境运行；
- Railway 服务端口由平台注入，当前容器监听 `PORT=8080`；
- `HOMIE_DB_PATH=/app/.data/homie.sqlite`；
- Railway Volume 挂载在 `/app/.data`，用于持久化用户、历史会话、已选房源和对比记录；
- LLM 配置通过 Railway Variables 注入：`LLM_BASE_URL`、`LLM_API_KEY`、`LLM_MODEL`、`LLM_TIMEOUT_MS`、`LLM_MAX_RETRIES`。

后续切换同类 Qwen 模型时，只需要同步更新本地 `.env.local` 和 Railway Variables 中的 `LLM_MODEL`。模型能力适配逻辑会自动识别 Qwen Max 系列，不需要改代码。

线上验证结果：

- `/api/health` 返回 `ok: true`，模型为 `qwen3.7-max`；
- `/api/listings` 可读取 500 条作业房源，并固定参考日期为 `2026-07-28`；
- `/api/chat` 可返回推荐模式和 5 条房源推荐；
- `/api/workspace` 已验证用户会话历史可写入并从 SQLite 读取；
- SSE 流式响应可返回 `status` 阶段事件。

## 改进方向

如果继续推进，我会优先做以下改进：

1. 增加 Playwright 浏览器端回归，覆盖新建搜索、历史恢复、房源对比、语言切换、流式输出和移动端视图；
2. 引入更细的通勤数据或地图 API，把当前的 MRT 步行时间扩展为真实端到端路线，但仍保留“可验证来源”和“估算结果”的区分；
3. 增强推荐排序解释，例如展示每个条件对分数的贡献，让用户知道为什么某个房源排在前面；
4. 增加用户偏好学习，在不使用敏感字段的前提下记录用户常见选择，例如更偏好 direct owner、低押金、短租或含水电；
5. 加入更完整的租房前 checklist，例如看房提问清单、合同注意事项、押金和中介费核验；
6. 将匿名工作区升级为可登录账号，支持跨设备恢复历史搜索和收藏房源；
7. 为长期演示绑定自定义域名，并增加基础监控、请求日志脱敏和错误告警。

## 数据说明

项目使用提供的 data/ 数据目录。

房源数据全部为提供的合成数据，不代表真实房源。
