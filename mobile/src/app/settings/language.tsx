import { haptic } from '@/components/button';
import { ChoiceRow, List } from '@/components/list';
import { Screen } from '@/components/screen';
import { t, type Language } from '@/lib/i18n';
import { chooseLanguage, languages, useLanguage } from '@/settings/language';

export default function LanguageScreen() {
  const choice = useLanguage((state) => state.choice);
  return (
    <Screen title={t('Sprache')}>
      <List inset={16} note={t('Gilt für die ganze App und für E-Mails. Bewertungen und Plädoyers bleiben, wie sie geschrieben wurden.')}>
        {(Object.keys(languages) as Language[]).map((option) => (
          <ChoiceRow
            key={option}
            title={languages[option]}
            selected={option === choice}
            onPress={() => {
              haptic('select');
              chooseLanguage(option);
            }}
          />
        ))}
      </List>
    </Screen>
  );
}
