import { GroupBadge } from '@/components/avatar';
import { CodeCard } from '@/components/code-card';
import { sampleText } from '@/demo/sample-text';
import { useGroup, type Invite } from '@/demo/store';
import { t } from '@/lib/i18n';

/** Einladung in die aktuelle Gruppe, zum Scannen und Abtippen. */
export function InviteCard({ invite: { code, until, used, limit }, qrSize }: { invite: Invite; qrSize?: number }) {
  const group = useGroup();
  return (
    <CodeCard
      picture={<GroupBadge group={group} size={56} />}
      title={group.name}
      subtitle={t('Einladung in die Gruppe')}
      code={code}
      qrSize={qrSize}
      note={t('Gilt bis {until} · {x}', { until: sampleText(until), x: limit === 0 ? t('beliebig oft') : used === 0 ? t('{limit}-mal', { limit }) : t('noch {n} von {limit} Mal', { n: limit - used, limit }) })}
    />
  );
}
