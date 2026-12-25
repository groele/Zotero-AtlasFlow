<img src="chrome/content/icons/icon.svg" alt="" width="80" height="80" />

# Zotero AtlasFlow · 知图

**v0.0.1** · 本地构建 · [English](README.en.md) · [项目仓库](https://github.com/groele/Zotero-AtlasFlow)

以研究专题为入口，整理文献、PDF 批注和自己的判断。每条证据保留出处和独立摘录，便于回到原文核对。

## 从文献到专题

1. 在 Zotero 工具栏点击展开的书页图标，创建研究专题。把已有导图关联到专题，原导图仍可单独打开。
2. 从文献库选取论文或 PDF，导入批注。在证据面板核对原文变化，分别保留摘录与自己的解释。
3. 通过画布、大纲和关联视图整理思路。用专题归档将研究内容保存到 Zotero，按需导出导图或大纲。
4. 在 **设置 → Zotero AtlasFlow** 管理阅读位置、导入选项、专题自动归档、快照和备份。默认先在本地保存，归档失败时可以重试。

## 安装与迁移

本地安装包为 `zotero-atlasflow-0.0.1.xpi`。请先保存并备份当前工作，然后进入 **工具 → 插件 → 齿轮菜单 → 从文件安装插件**，选中 XPI。重启后核对专题、导图、偏好和批注链接。

AtlasFlow 继承 [Zotero MindFlow](https://github.com/groele/Zotero-MindFlow) 的插件 ID。旧版用户需要手动覆盖安装一次，无需卸载。两代插件共用数据和设置，不能并装。历史附件仍使用 `.mindflow` 格式。已有的独立导图文集和归档条目保留原名。

本地版本尚未发布。[新版更新清单](zotero/update.json) 上线并提供后续版本后，由 Zotero 按用户设置检查更新。旧仓库的更新地址和历史标签保持原状。

## 验证与开发

清单声明 Zotero 10.0 至 12.*，原生验证使用隔离配置。详细迁移说明、验证方法及范围见 [v0.0.1 说明](docs/releases/v0.0.1.md)。

```powershell
npm ci
npm --prefix source ci
npm test
python scripts/package-xpi.py --candidate --output tests/zotero-atlasflow-0.0.1.xpi --report tests/package.json
python scripts/package-xpi.py --candidate --verify-only --output tests/zotero-atlasflow-0.0.1.xpi
```

本项目独立维护。详见 [维护规范](AGENTS.md)、[版本策略](docs/release-tag-policy.md)、[MIT 许可证](LICENSE) 和 [第三方说明](THIRD_PARTY.md)。
