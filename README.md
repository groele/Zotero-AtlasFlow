<img src="chrome/content/icons/icon.svg" alt="" width="80" height="80" />

# Zotero AtlasFlow · 知图

**v0.0.3** · [下载 XPI](https://github.com/groele/Zotero-AtlasFlow/releases/download/v0.0.3/zotero-atlasflow-0.0.3.xpi) · [English](README.en.md) · [项目仓库](https://github.com/groele/Zotero-AtlasFlow)

以研究专题为入口，整理文献、PDF 批注和自己的判断。每条证据保留出处和独立摘录，便于回到原文核对。

![研究专题画布与文献导图库](docs/images/canvas.png)

## 论文研读

1. 选中一篇文献或关联 PDF，打开论文研读。先选择摘要、关键章节、全文、引言或结论。没有摘要时可以从 PDF 中选取段落或临时粘贴，Zotero 条目保持原样。
2. 选择分析重点、导图模板和深度。需要全文的目标会提示补齐资料。提示词、配色和布局可以另存为预设。
3. 核对接收模型、资料种类、字符数和预计调用次数。笔记、高亮和评论需要主动勾选。点击开始后，选中的内容和文献信息将连同分析指令交给 llm-for-zotero。服务可能计费，长文可能采样。
4. 在本地草稿中点击 **下一条待核对** 查看原文和证据。匹配引文只代表找到了相应文字。请核查论点后再点 **归档到文献**。写入草稿失败时请保持窗口打开，重试保存无需再次请求模型。

![论文研读中的分析目标和深度](docs/images/analysis-plan.png)

## 保存和归档

| 创建入口 | 默认归属 | 下一步 |
|---|---|---|
| 一篇文献或它的 PDF | 本地工作区和原文献下的导图附件 | 左栏选“文献”，用定位按钮返回原条目 |
| 多篇文献 | 本地研究专题，保留每篇来源 | 在右上角的保存位置菜单或专题总览点“归档专题” |
| 未选择文献 | 本地独立导图 | 可关联到专题，也可以保留独立状态 |

在 **设置 → Zotero AtlasFlow → 归档备份 → 额外保存目录** 指定文件夹。下次保存独立导图或专题时，会在其中的 `AtlasFlow` 子目录写入按 ID 命名的副本。本地工作区保存可编辑原稿，历史快照用于恢复。请把副本放在长期保留的目录。专题自动归档默认关闭，保留已明确设置的偏好。

## 从文献到专题

1. 在 Zotero 工具栏点击展开的书页图标，创建研究专题。把已有导图关联到专题，原导图仍可单独打开。
2. 从文献库选取论文或 PDF，导入批注。在证据面板核对原文变化，分别保留摘录与自己的解释。
3. 通过画布、大纲和关联视图整理思路。用专题归档将研究内容保存到 Zotero，按需导出导图或大纲。
4. 在 **设置 → Zotero AtlasFlow** 管理阅读位置、导入选项、专题自动归档、快照和备份。默认先在本地保存，归档失败时可以重试。

## 安装与迁移

[下载安装包](https://github.com/groele/Zotero-AtlasFlow/releases/download/v0.0.3/zotero-atlasflow-0.0.3.xpi)。请先保存并备份当前工作，然后进入 **工具 → 插件 → 齿轮菜单 → 从文件安装插件**，选中 XPI。重启后核对专题、导图、偏好和批注链接。

AtlasFlow 继承 [Zotero MindFlow](https://github.com/groele/Zotero-MindFlow) 的插件 ID。旧版用户需要手动覆盖安装一次，无需卸载。两代插件共用数据和设置，不能并装。历史附件仍使用 `.mindflow` 格式。已有的独立导图文集和归档条目保留原名。

安装后，Zotero 按用户设置从 [新版更新清单](zotero/update.json) 检查后续版本。旧仓库的更新地址和历史标签保持原状。

## 验证与开发

清单声明 Zotero 10.0 至 12.*，原生验证使用隔离配置。详细迁移说明、验证方法及范围见 [v0.0.3 说明](docs/releases/v0.0.3.md)。

```powershell
npm ci
npm --prefix source ci
npm test
python scripts/package-xpi.py --output tests/zotero-atlasflow-0.0.3.xpi --report tests/package.json
python scripts/package-xpi.py --verify-only --output tests/zotero-atlasflow-0.0.3.xpi
```

本项目独立维护。详见 [维护规范](AGENTS.md)、[版本策略](docs/release-tag-policy.md)、[MIT 许可证](LICENSE) 和 [第三方说明](THIRD_PARTY.md)。
