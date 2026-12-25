# Third-party rights and provenance

Zotero AtlasFlow is maintained by groele under the [MIT license](LICENSE). It continues the research workspace developed in [Zotero MindFlow](https://github.com/groele/Zotero-MindFlow) from the local development tree based on commit `1c01bd8ca79652203ae68c4a9926fa3d8b91c278`. It preserves the predecessor's copyright notice, add-on ID and storage contracts. Integration with an externally installed `llm-for-zotero` runtime is optional.

The book-and-branch SVG is maintained in this repository. The build uses `@resvg/resvg-js` to rasterize icons. The rasterizer and its native modules are excluded from the XPI.

## Verification required
- [ ] Confirm from source/package history whether any external Zotero plugin code, UI component, icon, font, diagram engine or template was copied/adapted.
- [ ] Record full source URL, exact revision, copyright, license, distribution path and required attribution for any reused material.
- [ ] Examine the final XPI and embedded/offline HTML exports for vendored scripts, styles, graphics and licenses; include notices in output where applicable.
- [ ] Review AI runtime/API integrations separately: dependencies, service terms, prompt/user content handling and the status of generated assets.
- [ ] Verify build-time dependency licenses and whether build tools or runtime components are actually bundled.
- [ ] Preserve upstream copyright notices when third-party material exists.

README statements that the project is not based on a single external map plugin do not demonstrate that every asset is independently authored. Avoid applying the MIT label to third-party materials without verification.

Last documentation review: 2026-11-14. This is not a complete rights certification.
