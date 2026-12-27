/**
 * Zotero AtlasFlow - Storage Module
 * Manages workspace persistence, atomic I/O, revisions, snapshots and backups.
 */

import type { createLocalBackups } from './backup/service.js';

export function createStorageModule(deps: any = {}) {
  const getZotero = () => deps.Zotero || (globalThis as any).Zotero;
  const getPathUtils = () => deps.PathUtils || (globalThis as any).PathUtils;
  const getIOUtils = () => deps.IOUtils || (globalThis as any).IOUtils;
  const getConstants = () => deps.constants || (globalThis as any).MindFlowConstants || {};

  let _workspaceWriteQueue: Promise<any> | null = null;
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = (_workspaceWriteQueue || Promise.resolve()).then(work);
    _workspaceWriteQueue = result.catch(() => {});
    return result;
  }
  let _workspaceRecoveredKeys: Set<string> | null = null;
  const _indexState = { indexLoaded: false };
  const _docBaseline = new Map<string, { revision: number; updatedAt: number }>();
  const _docSummaryCache = new Map<string, { stamp: string; summary: any }>();

  const checkedKey = (key: string): string => {
    if (typeof key !== 'string' || !/^mindflow_[a-zA-Z0-9_-]{1,160}$/.test(key)) {
      throw new Error('无效的 AtlasFlow 存储键');
    }
    return key;
  };

  const getWorkspaceDir = (): string => {
    const root = getZotero()?.DataDirectory?.dir;
    if (!root) throw new Error('无法确定 Zotero 数据目录；拒绝仅在内存中保存导图');
    return getPathUtils().join(root, 'mindflow', 'workspace');
  };

  const fileFor = (key: string): string => getPathUtils().join(getWorkspaceDir(), `${checkedKey(key)}.json`);

  const readFile = async (key: string): Promise<string | null> => {
    const Zotero = getZotero();
    const IOUtils = getIOUtils();
    const constants = getConstants();
    const validateHostDoc = constants.validateHostDocument;

    if (key.startsWith('mindflow_doc_')) {
      const markerKey = `mindflow_deleted_doc_${key.slice('mindflow_doc_'.length)}`;
      if (await IOUtils.exists(fileFor(markerKey)) || Zotero?.Prefs?.get?.(`mindflow.${markerKey}`, true)) return null;
    }
    const path = fileFor(key);
    const primaryExists = await IOUtils.exists(path);
    // Interrupted recovery can leave only the last verified backup on disk.
    if (primaryExists || (key.startsWith('mindflow_doc_') && await IOUtils.exists(path + '.bak'))) {
      try {
        if (!primaryExists) throw new Error('找不到主文件');
        const content = await IOUtils.readUTF8(path);
        if (key.startsWith('mindflow_doc_')) {
          const parsed = JSON.parse(content);
          if (key !== `mindflow_doc_${parsed?.id}` || !parsed?.root?.id) throw new Error('导图文件名与内容身份不一致');
          validateHostDoc(parsed);
        }
        _workspaceRecoveredKeys?.delete(key);
        return content;
      } catch (error: any) {
        const backup = `${path}.bak`;
        if (await IOUtils.exists(backup)) {
          const backupContent = await IOUtils.readUTF8(backup);
          if (key.startsWith('mindflow_doc_')) {
            const parsed = JSON.parse(backupContent);
            if (key !== `mindflow_doc_${parsed?.id}` || !parsed?.root?.id) throw new Error(`导图主文件和备份身份不一致：${key}`);
            validateHostDoc(parsed);
          }
          if (!_workspaceRecoveredKeys) _workspaceRecoveredKeys = new Set();
          _workspaceRecoveredKeys.add(key);
          return backupContent;
        }
        throw new Error(`导图本地文件不可读取：${key}；${error?.message || error}`);
      }
    }
    try {
      const legacy = Zotero?.Prefs?.get?.(`mindflow.${key}`, true);
      if (typeof legacy === 'string' && key.startsWith('mindflow_doc_') &&
          key !== `mindflow_doc_${JSON.parse(legacy)?.id}`) throw new Error('旧版导图存储键与内容 ID 不一致');
      return typeof legacy === 'string' ? legacy : null;
    } catch (error) {
      throw new Error(`旧版导图读取失败：${key}；${error}`);
    }
  };

  const atomicWrite = async (key: string, value: string, label: string) => {
    const Zotero = getZotero(), IOUtils = getIOUtils();
    const path = fileFor(key);
    const recovering = _workspaceRecoveredKeys?.has(key);
    if (recovering && await IOUtils.exists(path)) await IOUtils.move(path, `${path}.corrupt-${Date.now()}`);
    await IOUtils.makeDirectory(getWorkspaceDir(), { createAncestors: true, ignoreExisting: true });
    await IOUtils.writeUTF8(path, value, recovering
      ? { tmpPath: `${path}.tmp`, flush: true }
      : { tmpPath: `${path}.tmp`, backupFile: `${path}.bak`, flush: true });
    if (await IOUtils.readUTF8(path) !== value) throw new Error(`${label}写入后校验失败`);
    _workspaceRecoveredKeys?.delete(key);
    try { Zotero?.Prefs?.clear?.(`mindflow.${key}`, true); } catch (_) {}
    return path;
  };

  async function workspaceStorage(action: string, payload: any = {}): Promise<any> {
    payload = JSON.parse(JSON.stringify(payload));
    const Zotero = getZotero();
    const PathUtils = getPathUtils();
    const IOUtils = getIOUtils();
    const constants = getConstants();
    const validateHostDoc = constants.validateHostDocument;
    const directory = getWorkspaceDir();

    if (action === 'localCopyInfo') return constants.localCopyInfo?.(Zotero, directory, payload.id);
    if (action === 'get') return readFile(checkedKey(payload.key));

    if (action === 'mutateInbox') {
      const key = 'mindflow_inbox_items';
      const patch = JSON.parse(JSON.stringify(payload));
      const validate = (items: any[]): any[] => (constants.validateHostInbox || (globalThis as any).MindFlowConstants?.validateHostInbox)(items);
      validate(patch.additions || []);
      return enqueue(async () => {
        const raw = await readFile(key);
        let items = validate(raw ? JSON.parse(raw) : []);
        items = items.filter(item => item.id !== patch.removeId && !(patch.clearProcessed && item.isProcessed));
        if (patch.processedId) items = items.map(item => item.id === patch.processedId ? { ...item, isProcessed: patch.isProcessed === true } : item);
        const ids = new Set(items.map(item => item.id));
        for (const item of patch.additions || []) {
          if (!ids.has(item.id)) { items.unshift(item); ids.add(item.id); }
        }
        await atomicWrite(key, JSON.stringify(items), '收集箱');
        return items;
      });
    }

    if (action === 'mutateSnapshots') {
      const key = checkedKey(`mindflow_snapshots_${payload.docId}`);
      const additions = JSON.parse(JSON.stringify(payload.snapshots || []));
      const validateSnapshots = (snapshots: any[]): any[] =>
        (constants.validateHostSnapshots || (globalThis as any).MindFlowConstants?.validateHostSnapshots)(snapshots, payload.docId);
      validateSnapshots(additions);
      return enqueue(async () => {
        const raw = await readFile(key);
        let snapshots = validateSnapshots(raw ? JSON.parse(raw) : []);
        snapshots = snapshots.filter(s => s.id !== payload.removeSnapshotId);
        for (const snapshot of additions) {
          if (!snapshots.some(s => s.id === snapshot.id)) snapshots.push(snapshot);
        }
        snapshots.sort((a, b) => b.timestamp - a.timestamp);
        if (Number.isInteger(payload.limit)) snapshots = snapshots.slice(0, Math.max(10, Math.min(50, payload.limit)));
        await atomicWrite(key, JSON.stringify(snapshots), '快照');
        return snapshots;
      });
    }

    if (action === 'deleteDocument') {
      const key = checkedKey(`mindflow_doc_${payload.id}`);
      return enqueue(async () => {
        const raw = await readFile(key);
        const current = raw ? JSON.parse(raw) : null;
        if (!current || current.id !== payload.id || (current.revision ?? 0) !== payload.expectedRevision ||
            (payload.expectedUpdatedAt !== undefined && (current.updatedAt ?? 0) !== payload.expectedUpdatedAt)) {
          throw new Error('MINDFLOW_REVISION_CONFLICT: 导图已被其他窗口修改或删除');
        }
        const markerPath = fileFor(`mindflow_deleted_doc_${payload.id}`);
        await IOUtils.makeDirectory(directory, { createAncestors: true, ignoreExisting: true });
        await IOUtils.writeUTF8(markerPath, JSON.stringify({ deletedAt: Date.now(), revision: payload.expectedRevision }),
          { tmpPath: `${markerPath}.tmp`, flush: true });
        _docBaseline.delete(payload.id);
        _docSummaryCache.delete(payload.id);
        try {
          if (await IOUtils.exists(fileFor(key))) await IOUtils.remove(fileFor(key));
          Zotero?.Prefs?.clear?.(`mindflow.${key}`, true);
        } catch (error) {
          Zotero?.logError?.('[AtlasFlow] Deleted document cleanup deferred: ' + error);
        }
        return true;
      });
    }

    if (action === 'setMany' || action === 'commitDocument') {
      const committing = action === 'commitDocument';
      const commitSnapshot = committing ? JSON.parse(JSON.stringify(payload.doc)) : null;
      let entries: [string, string][] = committing ? [] : Object.entries(payload.items || {});
      if (!committing && !entries.length) return true;
      for (const [key, value] of entries) {
        checkedKey(key);
        if (key.startsWith('mindflow_deleted_doc_')) throw new Error('删除标记只能通过带版本校验的操作写入');
        if (typeof value !== 'string') throw new Error('AtlasFlow 本地保存内容必须是文本');
      }
      return enqueue(async () => {
        await IOUtils.makeDirectory(directory, { createAncestors: true, ignoreExisting: true });
        let savedDocument: any = null;
        let baseText: string | null = null;
        let preserve = false;
        let priorUpdatedAt = Number(commitSnapshot?.updatedAt) || 0;
        if (committing) {
          validateHostDoc(commitSnapshot);
          const key = checkedKey(`mindflow_doc_${commitSnapshot?.id}`);
          const currentRaw = await readFile(key);
          baseText = currentRaw || null;
          const prev = currentRaw ? JSON.parse(currentRaw) : null;
          const currentRevision = prev ? Number(prev.revision) || 0 : 0;
          if (prev && Number.isFinite(prev.updatedAt)) priorUpdatedAt = prev.updatedAt;
          if (payload.force !== true && currentRevision !== payload.expectedRevision) {
            throw new Error('MINDFLOW_REVISION_CONFLICT: 导图已被其他窗口修改');
          }
          preserve = payload.preserveUpdatedAt === true && Number.isFinite(commitSnapshot?.updatedAt);
          savedDocument = { ...commitSnapshot, revision: currentRevision + 1, updatedAt: preserve ? commitSnapshot.updatedAt : Date.now() };
          entries = [[key, JSON.stringify(savedDocument)]];
          if (payload.queueProject === true && Zotero.Prefs?.get?.("extensions.mindflow.projectAutoArchive", true) === true && /^(topic|research)_[a-z0-9-]{1,100}$/i.test(savedDocument.id) &&
              savedDocument.metadata?.projectArchive === true && savedDocument.metadata.autoSyncToZotero !== false && !savedDocument.metadata.aiDraft &&
              (!savedDocument.metadata.zoteroItemKey || savedDocument.metadata.mindflowUnlinkedContainer === true)) {
            entries.unshift(['mindflow_pending_' + savedDocument.id, savedDocument.revision + '@' + savedDocument.updatedAt]);
          }
        }
        const recreatedIds: string[] = [];
        for (const [key, value] of entries) {
          if (!key.startsWith('mindflow_doc_')) continue;
          let incoming: any;
          try { incoming = JSON.parse(value); }
          catch (_) { throw new Error('导图 JSON 无法解析；拒绝保存'); }
          if (key !== `mindflow_doc_${incoming?.id}` || !incoming?.root?.id) {
            throw new Error('导图文件名与文档身份不一致；拒绝覆盖');
          }
          validateHostDoc(incoming);
          const currentRaw = await readFile(key);
          const deletionMarker = await readFile(`mindflow_deleted_doc_${key.slice('mindflow_doc_'.length)}`);
          if (deletionMarker && !(committing && (payload.force === true || payload.restoreDeleted === true))) {
            throw new Error('MINDFLOW_REVISION_CONFLICT: 此导图已删除；请保留为新导图或明确从备份恢复');
          }
          let currentRevision = 0;
          if (currentRaw) {
            try { currentRevision = Number(JSON.parse(currentRaw)?.revision) || 0; }
            catch (_) { throw new Error(`原导图数据损坏：${key}；拒绝覆盖`); }
          }
          if (!Number.isSafeInteger(incoming?.revision) || incoming.revision !== currentRevision + 1) {
            throw new Error(`MINDFLOW_REVISION_CONFLICT: 其他窗口已修改导图（磁盘版本 ${currentRevision}，待写版本 ${incoming?.revision}）`);
          }
          if (!currentRaw && deletionMarker) recreatedIds.push(key.slice('mindflow_doc_'.length));
        }
        const c = constants.listWorkspaceDocs ? constants : (globalThis as any).MindFlowConstants || {};
        for (const [key, value] of entries) {
          const path = await atomicWrite(key, value, 'Zotero 数据目录');
          if (key.startsWith('mindflow_doc_')) {
            const id = key.slice('mindflow_doc_'.length);
            const stamp = await c.fileStamp?.(IOUtils, path);
            if (stamp && c.toDocSummary) _docSummaryCache.set(id, { stamp, summary: c.toDocSummary(JSON.parse(value)) });
            else _docSummaryCache.delete(id);
          }
        }
        if (committing && savedDocument?.id) {
          const prevBase = _docBaseline.get(savedDocument.id);
          const baselineAt = (preserve || payload.force === true || !prevBase)
            ? (preserve ? savedDocument.updatedAt : priorUpdatedAt)
            : prevBase.updatedAt;
          _docBaseline.set(savedDocument.id, { revision: savedDocument.revision, updatedAt: baselineAt });
        }
        for (const id of recreatedIds) {
          const markerKey = `mindflow_deleted_doc_${id}`;
          const markerPath = fileFor(markerKey);
          if (await IOUtils.exists(markerPath)) await IOUtils.remove(markerPath);
          try { Zotero?.Prefs?.clear?.(`mindflow.${markerKey}`, true); } catch (_) {}
        }
        if (savedDocument && !payload.force && !preserve) await constants.saveLocalCopy?.(Zotero, PathUtils, IOUtils, savedDocument, baseText);
        return savedDocument || true;
      });
    }

    if (action === 'remove') {
      const key = checkedKey(payload.key);
      if (/^mindflow_(?:deleted_)?doc_/.test(key)) throw new Error('请通过带版本校验的导图删除或恢复操作管理文件');
      return enqueue(async () => {
        const path = fileFor(key);
        if (await IOUtils.exists(path)) await IOUtils.remove(path);
        try { Zotero?.Prefs?.clear?.(`mindflow.${key}`, true); }
        catch (error) { Zotero?.log?.('[AtlasFlow] Legacy preference cleanup note: ' + error); }
        return true;
      });
    }

    if (action === 'getAll' || action === 'keys' || action === 'listDocs') {
      const keys = new Set<string>();
      if (await IOUtils.exists(directory)) {
        for (const path of await IOUtils.getChildren(directory)) {
          const name = PathUtils.filename(path);
          if (/^mindflow_[a-zA-Z0-9_-]{1,160}\.json$/.test(name)) keys.add(name.slice(0, -5));
          else if (/^mindflow_doc_[a-zA-Z0-9_-]{1,148}\.json\.bak$/.test(name)) keys.add(name.slice(0, -9));
        }
      }
      let legacyIndex: unknown = null;
      try { legacyIndex = Zotero?.Prefs?.get?.('mindflow.mindflow_docs_index', true); } catch (_) {}
      if (typeof legacyIndex === 'string') {
        try {
          for (const entry of JSON.parse(legacyIndex)) {
            if (entry?.id) keys.add(checkedKey(`mindflow_doc_${entry.id}`));
          }
        } catch (_) {}
      }
      if (action === 'keys') return [...keys];
      if (action === 'listDocs') {
        const listFn = constants.listWorkspaceDocs || (globalThis as any).MindFlowConstants?.listWorkspaceDocs;
        return listFn({ keys, directory, Zotero, PathUtils, IOUtils, fileFor, readFile, cache: _docSummaryCache, state: _indexState });
      }
      const result: Record<string, string> = {};
      for (const key of keys) {
        try {
          const value = await readFile(key);
          if (value !== null) result[key] = value;
        } catch (error) {
          Zotero?.logError?.('[AtlasFlow] Unreadable workspace record: ' + key + '; ' + error);
        }
      }
      return result;
    }

    throw new Error('不支持的 AtlasFlow 存储操作');
  }

  return {
    workspaceStorage,
    backups: (deps.createLocalBackups as typeof createLocalBackups)(getZotero(), getPathUtils(), deps.version, {
      getWorkspaceDir, fileFor, readFile, keys: () => workspaceStorage('keys'),
      validators: getConstants(), io: getIOUtils(),
    }, enqueue, deps.createBackup),
    get pendingWrites() { return _workspaceWriteQueue; },
    getBaselineUpdatedAt(docId: string, revision?: number) {
      const entry = docId ? _docBaseline.get(docId) : undefined;
      if (!entry) return undefined;
      if (Number.isSafeInteger(revision) && entry.revision !== revision) return undefined;
      return entry.updatedAt;
    },
    markAttachmentSynced(docId: string, syncedUpdatedAt: number) {
      if (!docId || !Number.isFinite(syncedUpdatedAt)) return;
      const cur = _docBaseline.get(docId);
      _docBaseline.set(docId, { revision: cur?.revision ?? 0, updatedAt: syncedUpdatedAt });
    },
    checkedKey,
    fileFor,
    readFile,
    getWorkspaceDir,
  };
}

export const MindFlowStorage = {
  createStorageModule,
};

(function (global: any) {
  global.MindFlowStorage = MindFlowStorage;
})(typeof globalThis !== 'undefined' ? globalThis : this);
