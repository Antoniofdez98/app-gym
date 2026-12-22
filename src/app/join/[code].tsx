import { useLocalSearchParams } from 'expo-router';

import Join from './index';

/** Destino del enlace que comparte cada gimnasio. */
export default function JoinWithCode() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return <Join code={code} />;
}
