import { uiText } from '../zotero/zoteroEnvironment';
declare const __MIND_DESK__: Record<string, Record<string,string>>;
export function msg(key:string) {
  const locale = uiText('zh-CN','en-US');
  return typeof __MIND_DESK__ === 'undefined' ? key : __MIND_DESK__[locale][key] || key;
}
