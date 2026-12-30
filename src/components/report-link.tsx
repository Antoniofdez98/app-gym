import { Link, type Href } from 'expo-router';
import { Pressable } from 'react-native';

import { Txt } from './ui';

/** Lleva a denunciar lo que hay en esta pantalla. Va al final, donde no estorba. */
export function ReportLink({ params, label }: {
  /** De dónde se viene: una clase, un entrenamiento o un aviso. */ params: { session: string } | { wod: string } | { announcement: string };
  label?: string;
}) {
  return (
    <Link href={{ pathname: '/report', params } as Href} asChild>
      <Pressable accessibilityLabel={label} style={{ minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' }}>
        <Txt variant="small" tone="muted" style={{ textDecorationLine: 'underline' }}>Denunciar</Txt>
      </Pressable>
    </Link>
  );
}
