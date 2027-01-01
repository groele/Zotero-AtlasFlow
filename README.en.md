<img src="chrome/content/icons/icon.svg" alt="" width="80" height="80" />

# Zotero AtlasFlow

Candidate version **v0.0.21** · [Release notes](docs/releases/v0.0.21.md) · [Download XPI](https://github.com/groele/Zotero-AtlasFlow/releases/download/v0.0.20/zotero-atlasflow-0.0.20.xpi) · [简体中文](README.md) · [Repository](https://github.com/groele/Zotero-AtlasFlow)

Installer `zotero-atlasflow-0.0.20.xpi` · 716,738 bytes · SHA-256 `fc7eec51009b2ee1f03da89a2ffab8291f064d694251034b49dbf9890b747030`

Organize papers, PDF annotations and ideas by research topic. Each excerpt retains its source link and an independent copy for later comparison.

![Research canvas and map library](docs/images/canvas.png)

## Find and replace in a map

Search node text, notes and tags. Press Enter or Shift+Enter to move between matches. Expanding a collapsed branch keeps the active result selected. Ctrl+H opens replacement for node text and notes only. Tags and original evidence stay intact. Duplicating nodes and undoing edits keep independent copies of excerpts, page numbers and annotation links.

## Reading a paper

1. Select a paper or its PDF. Choose an abstract, key sections, full text, introduction or conclusion. If the abstract is missing, select a passage or paste one for this analysis. The Zotero item remains unchanged.
2. Choose a template, focus and depth. Instructions, themes and layouts can be saved as presets.
3. Check the model, sources, character counts and estimated calls. Notes, highlights and comments are opt-in. Starting the analysis passes selected material, bibliographic details and instructions to llm-for-zotero. Provider fees may apply and long texts may be sampled.
4. Check the flagged claims in the local draft against the paper before archiving. A matching excerpt only confirms a text match. If saving fails, retry in the same window without calling the model again.

![Analysis goals and depth](docs/images/analysis-plan.png)

## Saving maps

Maps created from one paper use a local working copy and a child attachment on that paper. Multiple papers create a local topic with references to each source. Archive the topic explicitly from the save menu or the overview. New installations leave automatic topic archiving off. Existing preferences are retained.

Without a selected paper, maps stay local. To keep an additional copy, select a directory under **Settings → Zotero AtlasFlow**. On the next save, local maps and topics write to its `AtlasFlow` subfolder using stable IDs. A conflicting file is preserved and reported.

## Working with research topics

1. Select the open-book icon in the Zotero toolbar. Create a topic and link existing maps without moving the originals.
2. Add papers and import PDF annotations. Compare changes to the source in the evidence panel and keep your interpretation alongside the excerpt.
3. Organize ideas on the canvas and in the outline. Save locally and archive managed projects in Zotero. Retry failed archives as needed.
4. Open **Settings → Zotero AtlasFlow** to configure reading position, imports, automatic archiving, snapshots and backups.

## Installation and migration

Save your work and back up your maps. Choose **Tools → Plugins → gear menu → Install Plugin From File** and select `zotero-atlasflow-0.0.9.xpi`. Restart Zotero and check your maps, preferences and annotation links.

AtlasFlow shares its add-on ID with [Zotero MindFlow](https://github.com/groele/Zotero-MindFlow). Install it over MindFlow once. Both versions use the same local data, preferences and `.mindflow` attachments, so only one can be installed at a time. Existing collections and archive items retain their names.

Zotero uses the [AtlasFlow update feed](zotero/update.json) for subsequent releases according to your update settings. The MindFlow repository retains its own update feed and historical tags.

## Development

The manifest declares Zotero 10.0 through 12.*. See the [migration notes](docs/releases/v0.0.9.md) for validation scope and [release policy](docs/release-tag-policy.md) for packaging.

```powershell
npm ci
npm --prefix source ci
npm test
python scripts/package-xpi.py --output tests/zotero-atlasflow-0.0.9.xpi --report tests/package.json
python scripts/package-xpi.py --verify-only --output tests/zotero-atlasflow-0.0.9.xpi
```

AtlasFlow is independently maintained. See [LICENSE](LICENSE) and [THIRD_PARTY.md](THIRD_PARTY.md).

## Local workspace backups

In **Settings → Zotero AtlasFlow → Local backup and recovery**, select a root folder or keep the Windows default `D:\Zotero Flow\AtlasFlow\backups\<profile>\snapshots`. If drive D is absent, the initial default is near the local profile. Changing the root leaves existing files in place.

- By default, AtlasFlow checks saved maps, topics, history and inbox entries every 24 hours. It keeps 11 automatic snapshots and retains manual and pre-restore copies separately.
- Verify a snapshot before restoring missing files. Existing maps and deletion markers take precedence. To recover an older map, create an independent copy without its archive binding, metadata or history. Reopen the workspace to see restored files.
- Snapshots contain `manifest.json` and `data/workspace.json` and use SHA-256 integrity checks. Restore requires the original profile and data directory. Maximum payload size is 128 MiB. Files are unencrypted, so keep the folder private.
- Working files, extra map copies and WebDAV settings stay in place. Account configuration, sync queues, PDFs and Zotero attachments are excluded. Keep a separate Zotero library backup.
