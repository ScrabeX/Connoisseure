import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Button } from '@/components/button';
import { FormRow } from '@/components/form-list';
import { List } from '@/components/list';
import { StreetMap } from '@/components/map';
import { Screen } from '@/components/screen';
import { Text } from '@/components/text';
import { addRestaurant } from '@/demo/store';

/** Restaurant, das die Suche nicht kennt. Wird von „Vorschlagen“ und „Merken“ benutzt. */
export default function CreateRestaurantScreen() {
  const router = useRouter();
  const { name: typed = '', save, replace } = useLocalSearchParams<{ name?: string; save?: string; replace?: string }>();
  const [name, setName] = useState(typed);
  const [street, setStreet] = useState('');
  const [city, setCity] = useState('Hannover');

  const next = () => {
    const restaurant = addRestaurant({ name: name.trim(), street: street.trim(), city: city.trim() });
    if (save) router.dismissTo({ pathname: '/save-restaurant', params: { added: restaurant } });
    else router.push({ pathname: '/propose/plea', params: { restaurant, ...(replace && { replace }) } });
  };

  return (
    <Screen gap={20} top={16} footer={<Button label={save ? 'Merken' : 'Weiter'} disabled={!name.trim()} onPress={next} />}>
      <Text v="titleL" accessibilityRole="header">Restaurant anlegen</Text>
      <StreetMap turn={14} pin={40} style={{ height: 168, borderRadius: 20 }} />
      <List inset={16}>
        <FormRow label="Name" autoFocus={!typed} value={name} onChangeText={setName} placeholder="Wie heißt es?" />
        <FormRow label="Adresse" value={street} onChangeText={setStreet} placeholder="Straße und Nummer" />
        <FormRow label="Stadt" value={city} onChangeText={setCity} />
      </List>
      <List title="Freiwillig" inset={16}>
        <FormRow label="Telefon" placeholder="0511 …" keyboardType="phone-pad" />
        <FormRow label="Website" placeholder="www…" keyboardType="url" autoCapitalize="none" />
      </List>
    </Screen>
  );
}
