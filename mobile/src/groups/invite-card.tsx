import type { ReactNode } from 'react';

import { GroupBadge } from '@/components/avatar';
import { Button, type ButtonProps } from '@/components/button';
import { CodeCard } from '@/components/code-card';
import { openOverlay } from '@/components/overlay';
import { useGroup, type Invite } from '@/demo/store';
import { ShareSheet } from '@/sheets/share';

/** Teilt die Einladung in die aktuelle Gruppe. */
export function ShareInvite({ size }: Pick<ButtonProps, 'size'>) {
  const { name } = useGroup();
  return <Button size={size} icon="share" label="Teilen" onPress={() => openOverlay(<ShareSheet title={`Einladung zu „${name}“`} />)} />;
}

/** Einladung in die aktuelle Gruppe, zum Scannen und Abtippen. */
export function InviteCard({ invite: { code, until, used, limit }, qrSize, children }: { invite: Invite; qrSize?: number; children?: ReactNode }) {
  const group = useGroup();
  return (
    <CodeCard
      picture={<GroupBadge group={group} size={56} />}
      title={group.name}
      subtitle="Einladung in die Gruppe"
      code={code}
      qrSize={qrSize}
      note={`Gilt bis ${until} · ${limit === 0 ? 'beliebig oft' : used === 0 ? `${limit}-mal` : `noch ${limit - used} von ${limit} Mal`}`}
    >
      {children}
    </CodeCard>
  );
}
