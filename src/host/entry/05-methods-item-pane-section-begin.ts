    registerItemPaneSection() {
      if (typeof Zotero.ItemPaneManager?.registerSection !== 'function') return;
      try {
        const sectionStates = new WeakMap();
        let renderItemPaneAsync = null;
        let lastPaneBody = null;
        const selections = new WeakMap();
        const select = (body, target, item) => {
          let selection = selections.get(body);
          if (!selection) {
            selection = { target: { current: null }, item: { current: null }, actions: [] };
            selections.set(body, selection);
          }
          selection.target.current = target;
          selection.item.current = target ? item : null;
          return selection;
        };
        if (!this._itemPaneStates) this._itemPaneStates = new Set();
        const icon = `${CHROME_ROOT}icons/mindflow.svg`;

        if (!this._itemPaneNotifierID && Zotero.Notifier?.registerObserver) {
          try {
            this._itemPaneNotifierID = Zotero.Notifier.registerObserver({
              notify: (event, type, ids) => {
                if (type !== 'item' || !Array.isArray(ids) || !ids.length) return;
                if (!['add', 'modify', 'delete', 'trash', 'move', 'remove', 'refresh'].includes(event)) return;
                mfBridge?.markCitationGraphDirty?.(event, type, ids);
                if (!this._itemPaneStates?.size) return;
                const idSet = new Set(ids.map(Number));
                for (const state of [...this._itemPaneStates]) {
                  const targetID = Number(state.targetID);
                  // Panes without a literature target render nothing, so there is nothing to refresh.
                  if (!targetID || typeof state.refresh !== 'function') continue;
                  let relevant = event === 'delete' || event === 'refresh' || idSet.has(targetID) || idSet.size > 200;
                  if (!relevant) {
                    for (const id of idSet) {
                      const it = Zotero.Items.get(id);
                      if (it && Number(it.parentItemID) === targetID) { relevant = true; break; }
                    }
                  }
                  if (relevant) this.scheduleItemPaneRefresh(state);
                }
              },
            }, ['item'], ADDON_ID);
          } catch (error) {
            Zotero.logError?.('[AtlasFlow] Item pane observer registration failed: ' + error);
          }
        }

        this.itemPaneSectionID = Zotero.ItemPaneManager.registerSection({
          paneID: 'mindflow-item-pane',
          pluginID: ADDON_ID,
          header: { l10nID: 'mindflow-item-pane-header', icon },
          sidenav: { l10nID: 'mindflow-item-pane-sidenav', icon },
          onInit: ({ doc, body, item, refresh }) => {
            const document = doc || body?.ownerDocument;
            const win = doc?.defaultView || document?.defaultView || null;
            if (document) {
              this.ensureLocalization(document);
              this.ensureItemPaneStyles(document);
            }
            const target = this.resolveLiteratureTarget(item);
            const state = {
              itemKey: target?.key || null,
              libraryID: target?.libraryID || null,
              targetID: target?.id || null,
              window: win,
              renderVersion: 0,
              renderAbort: null,
              rafID: null,
              saving: false,
              refresh,
            };
            this._itemPaneStates.add(state);
            sectionStates.set(body, state);
            state.disposeVisibility = _globalScope.MindFlowItemPaneVisibility.connect(document, body,
              () => this._lifecycleActive !== false && this._itemPaneStates.has(state));
            const owner = body?.closest?.('collapsible-section') || body?.parentElement;
            if (owner?.removeAttribute) {
              owner.removeAttribute('empty');
              const raf = document?.defaultView?.requestAnimationFrame;
              if (typeof raf === 'function') {
                state.rafID = raf.call(document.defaultView, () => {
                  state.rafID = null;
                  if (!this._itemPaneStates.has(state) || this._lifecycleActive === false) return;
                  owner.removeAttribute('empty');
                });
              }
            }
          },
          onDestroy: ({ body }) => {
            const state = sectionStates.get(body);
            if (state) {
              state.renderVersion++;
              state.renderAbort?.abort();
              state.renderAbort = null;
              if (state.rafID != null) try { state.window?.cancelAnimationFrame?.(state.rafID); } catch (_) {}
              state.rafID = null;
              state.disposeVisibility?.();
              this.cancelItemPaneRefresh(state);
              this._itemPaneStates.delete(state);
            }
            sectionStates.delete(body);
            selections.delete(body);
            if (body === lastPaneBody) lastPaneBody = null;
          },
          onItemChange: ({ doc, body, item, setEnabled }) => {
            const document = doc || body?.ownerDocument;
            const win = doc?.defaultView || document?.defaultView || null;
            const target = this.resolveLiteratureTarget(item) || (item === null ? null : this.resolveLiteratureTarget(
              this.resolveContextSelection(win, document)
            ));
            const state = sectionStates.get(body);
            if (state) {
              if (win) state.window = win;
              state.itemKey = target?.key || null;
              state.libraryID = target?.libraryID || null;
              state.targetID = target?.id || null;
              state.renderVersion++;
            }
            const activeBody = body || lastPaneBody;
            if (activeBody) {
              const selection = select(activeBody, target, item);
              mfItemPane.syncPaneActionStates(selection.actions, target, item);
            }
            if (!body && lastPaneBody && target && renderItemPaneAsync) {
              void renderItemPaneAsync({ doc, body: lastPaneBody, item, setSectionSummary: null });
            }
            // Keep the section available without a literature item so users
            // can create an explicitly standalone blank map.
            setEnabled(true);
          },
          onRender: ({ doc, body, item, setSectionSummary }) => {
            if (!body) return;
            const document = doc || body.ownerDocument;
            const win = doc?.defaultView || document?.defaultView || null;
            if (document) {
              this.ensureItemPaneStyles(document);
            }
            const target = this.resolveLiteratureTarget(item) || (item === null ? null : this.resolveLiteratureTarget(
              this.resolveContextSelection(win, document)
            ));
            lastPaneBody = body;
            const selection = select(body, target, item);
            let state = sectionStates.get(body);
            if (!state) {
              state = { itemKey: target?.key || null, libraryID: target?.libraryID || null, targetID: target?.id || null, window: win, renderVersion: 0, saving: false };
              state.refresh = () => renderItemPaneAsync?.({
                doc, body,
                item: selection.item.current || selection.target.current,
                setSectionSummary,
              });
              sectionStates.set(body, state);
              this._itemPaneStates.add(state);
            } else {
              if (win) state.window = win;
              state.itemKey = target?.key || null;
              state.libraryID = target?.libraryID || null;
              state.targetID = target?.id || null;
            }
            if (target && renderItemPaneAsync) {
              void renderItemPaneAsync({ doc, body, item, setSectionSummary });
              return;
            }
            selection.actions.length = 0;
            setSectionSummary?.('');
            mfItemPane.renderItemPaneFallback({ document, body, target: null, totalMaps: 0,
              maps: [], state, host: this, win, Zotero });
          },
          onAsyncRender: renderItemPaneAsync = async ({ doc, body, item, setSectionSummary }) => {
            if (!body) return;
            const document = doc || body.ownerDocument;
            const win = doc?.defaultView || document?.defaultView || null;
            if (document) {
              this.ensureItemPaneStyles(document);
            }
            const target = this.resolveLiteratureTarget(item) || (item === null ? null : this.resolveLiteratureTarget(
              this.resolveContextSelection(win, document)
            ));
            lastPaneBody = body;
            const selection = select(body, target, item);
            if (!target) {
              mfItemPane.syncPaneActionStates(selection.actions, null, null);
              return;
            }

            const state = sectionStates.get(body);
            if (state) {
              if (win) state.window = win;
              state.itemKey = target.key || null;
              state.libraryID = target.libraryID || null;
              state.targetID = target.id || null;
            }
            await mfItemPane.renderItemPaneContent({
              document, body, target, item, state, host: this, win, Zotero, T, setSectionSummary,
              openPDFForItem,
              lastPaneTargetRef: selection.target,
              lastPaneItemRef: selection.item,
              lastPaneActions: selection.actions,
            });
