# StudyOS Campus · DSH

在本机 DSH 里使用自己 Campus 账号授权的学习工具。安装后不会自动登录或发送学习资料。插件不含模型、账号、服务端密钥、采集器或安装脚本。HTTP 目的地固定为 https://campus.840037.xyz ，不连接私人站。

## 安装到使用中的配置

- **桌面应用**：打开「插件 → 实验性插件 → 自定义插件索引」，打开开关。在「发现 → 添加索引源」粘贴 `https://campus.840037.xyz/assets/dsh/index.json`，选择 StudyOS Campus。核对下载源为 `campus.840037.xyz` 后安装并重启应用。Web 配置也可用同一索引。这里是独立的公开索引，不是 DSH 官方背书。
- **从发行页安装**：若 DSH Market 有「从链接安装」或「从压缩包安装」，只使用 [本插件的发行页](https://github.com/Lingfengalg/studyos-campus-dsh/releases) 里版本匹配的 `.tgz`，不要选 GitHub 自动生成的源码压缩包。也可从 [Campus 接入页](https://campus.840037.xyz/#dsh) 下载同版包。
- 或命令行：`dsh plugin --profile web add studyos-campus-dsh@1.0.0 --registry=https://campus.840037.xyz/assets/dsh/npm/ --ignore-scripts`。按需将 web 换成 tui 或 headless。只为这一条命令选择源，不要修改全局 npm 配置。web、tui、headless 与桌面应用 desktop 是四个不同配置；系统里另装的命令行版不会替你修改桌面配置。实测环境为 Windows 桌面运行时 0.4.0-rc.2 和独立 CLI 0.2.1-rc.1，均带有 MCP Client，需要支持 node:sqlite 的 Node.js ≥22.14。
- 不需要云端账号也可以先在本地导入资料。要启用学习进度、闪卡、计划、社区等功能，在同一台有浏览器的设备上说：「连接我的 Campus。请调用 mcp__studyos__connect_campus，confirm 为 true。我会自己在浏览器授权。」只在亲自发起时确认。检查域名、当前账号、客户端 DSH 和权限，建议先只读。不要粘贴密码、授权码、验证码或回调地址。
- 连接后问：「用 studyos_status 核对权限，再读今天的计划。不要写入。」只注册当前账号实际允许的工具；有些客户端需要刷新工具或重新打开会话。Windows 上勾选续期后使用当前用户的 DPAPI 保护授权，按配置隔离。未勾选或其他系统只保留在当前进程。需有同机浏览器和可用的 IPv4 回环临时端口。

## 不用登录，先建本地学习资料库

首次启动时自动建立本机 SQLite / FTS5 索引，按系统用户与 DSH 配置分开，不以 Campus 账号区分。配置不同，资料库也不同。请勿在多人共用的系统账号下存放私人资料。

对 DSH 说：「请先用 get_local_library 查看本地资料。先问我学哪门课，再调用 open_local_library，我亲自选择文件。引导我加入教材、课件、往年试卷和答案，最后只汇报年份、页码和缺少什么，不要读原文或提交云端。」

- 在同机浏览器选择资料。建议每门课先导入教材或考纲，再导入按年份整理的试卷，答案和课件单独放。可批量选取、校正自动猜测的类别和年份。同名不代表重复；同一科目的相同文件会跳过。识别有误，可以点「查看 → 编辑资料」更改标题、科目、类别和年份，无需重新导入。
- 支持 PDF 文字层、PPTX、DOCX、MD、TXT、TSV、CSV。每批最多 20 份，每份 ≤100 MB、3,000 页或段、400 万字符。只存文字与索引，不移动原件。DOCX 和文本按段定位，PPTX 按幻灯片编号，PDF 按文件页码。遇到无文字层的图版可粘贴自己识别并核对过的文字，未实现自动 OCR。请对照原件检查公式和题图。
- 「查我的薄弱题型，拿真实编号和简短关键词用 find_local_papers 定位原题。若无匹配，改用 search_local_materials 查教材和课件。先给出处，不编题、不猜考频。」需要授权才能查询云端薄弱点。本机检索不依赖向量模型。
- Agent 默认可拿到本机资料标题、科目、年份和匹配位置。只有本人在本机资料窗口为指定资料开启临时摘录后，与该插件进程共用的 DSH 会话才能通过 read_local_passage 将正文交给所选模型。15 分钟内可分段阅读整份资料，每次最多 1,200 字。不要分享机密、受限原文或患者信息。可点「立即关闭摘录」或「结束本次使用」，关闭网页标签本身不等于收回摘录。已交给模型的文字不能通过撤销收回。
- 数据保留在本机用户目录下的 `.studyos-campus/<配置指纹>/library.sqlite3`，普通 SQLite 文件未加密，卸载插件不会删除它。可在本机资料页移除指定索引。不支持 Agent 指定任意文件路径、远程上传、直接查询数据库或执行命令。
- 资料解析内置 PDF.js 6.5.438（Apache-2.0）、Adobe CMap 与 fflate 0.8.4（MIT），许可见 vendor 目录。无需第三方 CDN。

## 如何使用

「先查我的薄弱考点，帮我找到是哪几张试卷里的哪类题。最后要写入学习进度时，我自己确认。」在 DSH 中可直接说人话，不必手填这张表。未登录仍可使用前五项。

| 本机工具（统一前缀 `mcp__studyos__`） | 用途 |
|---|---|
| `get_local_library` | 按科目检查现有资料、欠缺类型、试卷年份和无文本页面 |
| `open_local_library` | 经本人同意后，在运行 DSH 的电脑打开本机导入与管理窗口 |
| `search_local_materials` | 按短关键词、科目、类型和年份定位资料页 |
| `find_local_papers` | 用真实题型编号和考点词查试卷。每次最多 8 个考点，找不到时可给 1–3 个备用短词（keywords） |
| `read_local_passage` | 临时获得单份授权后，按来源和页码读取；可传 query 定位长文本或用 offset 接续 |
| `connect_campus` | 按需连接本人账号。成功后改为发现实际授权的云端学习工具 |

未找到匹配项时请先尝试更短的关键词，再检查文字层和年份。PDF 使用文件页序（未必等于印刷页码），题号从附近的行首推断，不能作为唯一证据。结果列表按关键词命中排序，不代表考频。没有启用授权时，只在本机面板查看原题。

### 云端学习例子

- 「按薄弱题型给我 3 道题，一次一题。结束时预览小结，得到我同意再存，保留原操作号。」
- 「先取到期卡，只显示正面。我回答后给答案，由我选忘记、困难、记得或轻松。」需要学习辅导；高级管理还要闪卡权限。
- 「把我指定的课程目录整理成社区方案。先完整预览，明确确认后再送审并检查状态。」需社区投稿权限；无后台、审核和直接公开权限。不要提交患者信息或私人学习内容。

## 安全与停用

工具结果会交给当前 DSH 会话及其选用的模型；只在信任的本机和模型上使用。插件使用系统浏览器、授权码加 S256 和单次回环回调。它不询问密码；Windows 可能会短暂调用系统 PowerShell 的 DPAPI。工具名以 `mcp__studyos__` 开头。授权窗口超时或权限不足时，回 Campus → MCP 服务 → 已连接应用核对。写入遇到断线，先查状态，不要换操作号重发。

换账号、收回授权或卸载前，在 Campus 的 MCP 服务页单独撤销对应的 DSH 连接，再退出此配置。在桌面端从插件页移除，按应用提示重启；使用 Web 配置的命令行卸载：`dsh plugin --profile web remove studyos-campus-dsh --config.registry=https://campus.840037.xyz/assets/dsh/npm/`。卸载插件不等于撤销服务端授权。

## 发布与许可

- [源代码与问题反馈](https://github.com/Lingfengalg/studyos-campus-dsh) · [Campus 安装说明](https://campus.840037.xyz/#dsh) · [DSH 自定义插件索引文档](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.zh.md)。
- 插件源文件使用 MIT 许可。附带的 PDF.js、Adobe CMaps、fflate 适用各自许可，均在 vendor/ 中。插件不分发课程、教材或试卷。
- 在没有任何私人资料的干净目录里，可以用 `npm pack --ignore-scripts` 从仓库打包；这里不需要 npm install，不包含安装脚本。下载发布版可核对 Release 中的 SHA-256 校验值。报告问题时请隐去私密标题、回调地址、身份凭据和学习原文。

