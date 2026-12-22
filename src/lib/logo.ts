import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

// El doble de lo más grande que se enseña. El servidor admite 512 píxeles y 300.000 caracteres.
const SIZES = [{ maxWidth: 480, maxHeight: 240 }, { maxWidth: 300, maxHeight: 150 }];
const LIMIT = 300_000;

/** Deja elegir una imagen y la devuelve como un PNG pequeño en `data:`. Null si se cancela. */
export async function pickLogo(): Promise<string | null> {
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'] });
  if (picked.canceled) return null;
  for (const size of SIZES) {
    let base64: string | undefined;
    try {
      const image = await ImageManipulator.manipulate(picked.assets[0].uri, size).renderAsync();
      base64 = (await image.saveAsync({ format: SaveFormat.PNG, base64: true })).base64;
    } catch {
      throw { message: 'invalid_logo' };
    }
    if (!base64) throw { message: 'invalid_logo' };
    const uri = `data:image/png;base64,${base64.replace(/\s/g, '')}`;
    if (uri.length <= LIMIT) return uri;
  }
  throw { message: 'logo_too_big' };
}
