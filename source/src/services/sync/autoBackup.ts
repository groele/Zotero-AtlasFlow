import type { WebDAVConfig } from '../../core/model/settingsTypes';
import { BackupService } from '../storage/backupService';
import { WebDAVService, type WebDAVSyncResult } from './webdavService';

/** An automatic upload belongs to the save and settings that scheduled it. */
export async function runAutoBackup(
  config: WebDAVConfig,
  signal: AbortSignal,
  isCurrent: () => boolean,
): Promise<WebDAVSyncResult | undefined> {
  const active = () => !signal.aborted && isCurrent();
  if (!config.enabled || !config.autoSyncOnSave || !active()) return;
  const permitted = await WebDAVService.hasServerPermission(config.serverUrl);
  if (!active()) return;
  if (!permitted) throw new Error('请在设置中授权当前 WebDAV 服务器');
  const data = await BackupService.getFullWorkspaceData();
  if (!active()) return;
  const result = await WebDAVService.uploadBackup(config, data, signal);
  return active() ? result : undefined;
}
