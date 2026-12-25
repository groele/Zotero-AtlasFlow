import mark from '../../../../chrome/content/icons/icon.svg?inline';

export function MindFlowMark({ className = '' }: { className?: string }) {
  return <img alt="" aria-hidden="true" src={mark} className={className} width={32} height={32} />;
}
