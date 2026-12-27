import { Share } from 'react-native';

/** Abre el menú de compartir: desde ahí se guarda o se manda por correo. */
export async function saveText(name: string, text: string) {
  await Share.share({ title: name, message: text });
}
