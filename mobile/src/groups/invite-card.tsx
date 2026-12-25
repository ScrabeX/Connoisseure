import { GroupBadge } from '@/components/avatar';
import { CodeCard } from '@/components/code-card';
import { useGroup, type Invite } from '@/demo/store';

/** Einladung in die aktuelle Gruppe, zum Scannen und Abtippen. */
export function InviteCard({ invite: { code, until, used, limit }, qrSize }: { invite: Invite; qrSize?: number }) {
  const group = useGroup();
  return (
    <CodeCard
      picture={<GroupBadge group={group} size={56} />}
      title={group.name}
      subtitle="Einladung in die Gruppe"
      code={code}
      qrSize={qrSize}
      note={`Gilt bis ${until} · ${limit === 0 ? 'beliebig oft' : used === 0 ? `${limit}-mal` : `noch ${limit - used} von ${limit} Mal`}`}
    />
  );
}
