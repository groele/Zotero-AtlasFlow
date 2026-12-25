# Zotero AtlasFlow 仓库规范

先读工作区根目录的 AGENTS.md。本仓库从 Zotero MindFlow 的科研工作台分出，独立维护。旧版本、标签和历史证据保留在原仓库。

## 身份与兼容

- 显示名为 Zotero AtlasFlow，中文简称知图。仓库为 groele/Zotero-AtlasFlow。版本从 0.0.1 起，稳定标签使用小写 v 和三段版本号，创建 annotated tag 并保留其指向。
- 为支持用户覆盖安装，保留 mindflow@groele.org、extensions.mindflow、chrome://mindflow、历史数据键、附件标识、存储路径与宿主运行时接口。禁止批量改写这些标识。两代插件共用 ID，不能并装。
- Zotero 10.0 至 12.* 是清单范围。只报告实际验证过的版本。使用隔离配置运行原生测试，不在用户主库写入测试数据。

## 维护与验证

- src 下的 TypeScript 是宿主权威源码。source/src 是 React 工作台。src/host/entry 下的有序入口片段按 scripts/host-build-targets.mjs 拼接。不要手工修改 chrome/content/scripts 或前端打包产物。
- chrome/content/icons/icon.svg 是品牌图标母版。scripts/brand-assets.mjs 生成历史别名、单色图标与 PNG。设置页使用双语 Fluent，新增选项需更新两端语言和设置依赖。
- 根目录执行 npm ci 和 npm --prefix source ci。npm run build:bundle 执行双端类型检查、构建和 16 项守卫。npm test 另含宿主模拟、打包、标签及前端测试。先跑 npm run test:architecture 可检查已提交文件是否漂移。
- python scripts/package-xpi.py --candidate --output tests/zotero-atlasflow-0.0.1.xpi --report tests/package.json 可生成本地候选包。将文件名中的版本与当前版本对齐。使用 --verify-only 复核。使用 scripts/test-workbench-migration.py 及 --baseline 选项验证历史 XPI 迁移。
- 未发布期间 docs/brand/product.json 中的 releaseStatus 保持 unreleased。首次发布前 update.json 与 zotero/update.json 的 updates 为空。发布须单独获得授权。发布时使用 --update-feeds 写入正式资产的 SHA-512，两个文件必须一致，严禁修改原 MindFlow 仓库的更新源或移动标签。
- 具体流程见 docs/release-tag-policy.md。临时日志、用户库、历史 XPI 与测试配置禁止提交。
