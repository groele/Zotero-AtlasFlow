    ensureItemPaneStyles(doc) { mfItemPane.ensureItemPaneStyles(doc); },

    init() {
      this._lifecycleActive = true;
      this._quitObserver = { observe: () => this.captureAllWorkspaces() };
      Services.obs.addObserver(this._quitObserver, 'quit-application-granted');
      this._shutdownSave = async () => {
        if (!this._lifecycleActive) return;
        this.captureAllWorkspaces();
        await mfStorage.backups?.stop();
        await this.drainPendingWrites();
      };
      Zotero.addShutdownListener?.(this._shutdownSave);
      try {
        const { AsyncShutdown } = ChromeUtils.importESModule('resource://gre/modules/AsyncShutdown.sys.mjs');
        this._shutdownBarrier = AsyncShutdown.profileBeforeChange;
        this._shutdownBarrier.addBlocker('AtlasFlow: saving workspace documents', this._shutdownSave);
      } catch (error) { Zotero.logError?.('[AtlasFlow] Shutdown barrier registration failed: ' + error); }
      if (typeof Cc !== 'undefined' && Cc['@mozilla.org/timer;1']) {
        mfStorage.backups?.start((callback, delay) => {
          const timer = Cc['@mozilla.org/timer;1'].createInstance(Ci.nsITimer);
          timer.initWithCallback(callback, delay, Ci.nsITimer.TYPE_ONE_SHOT);
          return timer;
        });
      }
      this.initWindowListener();
      // Inject into any existing windows
      const windows = Services.wm.getEnumerator('navigator:browser');
      while (windows.hasMoreElements()) {
        const win = windows.getNext();
        this.addToWindow(win);
      }

      // Register Zotero 10 Preference Pane
      if (Zotero.PreferencePanes && typeof Zotero.PreferencePanes.register === 'function') {
        try {
          const prefSrc = this.rootURI
            ? `${this.rootURI}chrome/content/preferences.xhtml`
            : `${CHROME_ROOT}preferences.xhtml`;
          const prefScript = this.rootURI
            ? `${this.rootURI}chrome/content/scripts/preferences.js`
            : `${CHROME_ROOT}scripts/preferences.js`;
          const prefCss = this.rootURI
            ? `${this.rootURI}chrome/content/assets/preferences.css`
            : `${CHROME_ROOT}assets/preferences.css`;
          const prefIcon = this.rootURI
            ? `${this.rootURI}chrome/content/icons/mindflow.svg`
            : `${CHROME_ROOT}icons/mindflow.svg`;

          const registration = Zotero.PreferencePanes.register({
            pluginID: ADDON_ID,
            src: prefSrc,
            label: 'Zotero AtlasFlow',
            image: prefIcon,
            scripts: [prefScript],
            stylesheets: [prefCss],
          });
          this._preferenceRegistration = Promise.resolve(registration).then(id => {
            this._preferencePaneID = id;
            if (this._lifecycleActive === false && id) this.unregisterPreferencePane();
          }).catch(error => Zotero.logError?.('[AtlasFlow] Preference registration failed: ' + error));
        } catch (prefErr) {
          Zotero.log?.('[AtlasFlow] PreferencePanes registration note: ' + prefErr);
        }
      }

      // Use Zotero's item-pane extension API so the maps belonging to the
      // selected paper are visible alongside its native notes and attachments.
      this.registerItemPaneSection();

      Zotero.log('[AtlasFlow] Initialized successfully in Zotero');
    },

    resolveLiteratureTarget(item) {
      if (!item) return null;
      if (typeof item.isRegularItem === 'function' && item.isRegularItem() && !item.deleted) return item;
      if (item.parentItemID) {
        const parent = Zotero.Items.get(item.parentItemID);
        if (parent && typeof parent.isRegularItem === 'function' && parent.isRegularItem() && !parent.deleted) {
          return parent;
        }
      }
      return null;
    },

    paneText(zh, en) {
      return T(zh, en);
    },

    scheduleItemPaneRefresh(state, delay = 120) {
      if (!state || typeof state.refresh !== 'function' || state.refreshTimer) return;
      const win = state.window || (typeof window !== 'undefined' ? window : null) || Zotero.getActiveZoteroPane?.()?.window || Zotero.getMainWindow?.();
      const setTimer = typeof win?.setTimeout === 'function' ? win.setTimeout.bind(win) : setTimeout;
      state.refreshTimer = setTimer(() => {
        state.refreshTimer = null;
        if (!this._itemPaneStates?.has(state)) return;
        try { state.refresh(); } catch (_) {}
      }, delay);
    },

    cancelItemPaneRefresh(state) {
      if (!state?.refreshTimer) return;
      const win = state.window || (typeof window !== 'undefined' ? window : null) || Zotero.getActiveZoteroPane?.()?.window || Zotero.getMainWindow?.();
      try { (typeof win?.clearTimeout === 'function' ? win.clearTimeout.bind(win) : clearTimeout)(state.refreshTimer); } catch (_) {}
      state.refreshTimer = null;
    },

    resolveContextSelection(win, doc) {
      const currentWin = win || doc?.defaultView;
      if (currentWin?.ZoteroPane?.getSelectedItems) {
        const sel = currentWin.ZoteroPane.getSelectedItems();
        if (sel?.[0]) return sel[0];
      }
      if (currentWin?.ZoteroReader?.itemID) {
        const item = Zotero.Items?.get?.(currentWin.ZoteroReader.itemID);
        if (item) return item;
      }
      const activePane = Zotero.getActiveZoteroPane?.();
      if (activePane?.getSelectedItems) {
        const sel = activePane.getSelectedItems();
        if (sel?.[0]) return sel[0];
      }
      return null;
    },

    isPaneTargetEditable(target) {
      return Boolean(target && !target.deleted && (typeof target.isEditable !== 'function' || target.isEditable()));
    },

    isPanePdfAttachment(att) {
      return Boolean(att && !att.deleted && (att.isPDFAttachment?.() || att.attachmentContentType === 'application/pdf' || /\.pdf$/i.test(att.attachmentFilename || '')));
    },

    hasPaneTargetPDF(target, selectedItem) {
      if (!target) return false;
      if (selectedItem && Number(selectedItem.parentItemID) === Number(target.id) && this.isPanePdfAttachment(selectedItem)) return true;
      return Boolean(target?.getAttachments?.().some((id) => this.isPanePdfAttachment(Zotero.Items.get(id))));
    },
