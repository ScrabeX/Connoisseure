import { ChoiceRow, List } from '@/components/list';
import { showToast } from '@/components/overlay';
import { Screen, useBack } from '@/components/screen';

export default function LanguageScreen() {
  const back = useBack();
  return (
    <Screen title="Sprache">
      <List inset={16} note="Gilt für die ganze App und für E-Mails. Bewertungen und Plädoyers bleiben, wie sie geschrieben wurden.">
        <ChoiceRow title="Deutsch" selected onPress={back} />
        <ChoiceRow title="English" selected={false} onPress={() => showToast('Den Prototyp gibt es nur auf Deutsch.', { icon: 'info', bottom: 16 })} />
      </List>
    </Screen>
  );
}
