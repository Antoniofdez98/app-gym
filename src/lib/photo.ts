import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';

const SIDE = 192;
// El servidor admite 40.000 caracteres. Una foto normal ocupa la mitad.
const LIMIT = 40_000;

/** Deja elegir una foto y la devuelve cuadrada y pequeña, como un JPEG en `data:`. Null si se cancela. */
export async function pickPhoto(): Promise<string | null> {
  // En el móvil se encuadra al elegirla. En la web no se puede: se recorta sola.
  const picked = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], shape: 'oval' });
  if (picked.canceled) return null;
  try {
    const image = await ImageManipulator.manipulate(picked.assets[0].uri).renderAsync();
    const side = Math.min(image.width, image.height);
    const small = await ImageManipulator.manipulate(image)
      // En una foto vertical, la cara suele estar por encima del centro.
      .crop({ originX: Math.floor((image.width - side) / 2), originY: Math.floor((image.height - side) / 3), width: side, height: side })
      .resize({ width: SIDE, height: SIDE })
      .renderAsync();
    for (const compress of [0.8, 0.5, 0.2]) {
      // Al volver a guardarla se pierden los datos de la original, como el lugar.
      const { base64 } = await small.saveAsync({ format: SaveFormat.JPEG, compress, base64: true });
      const uri = `data:image/jpeg;base64,${base64?.replace(/\s/g, '')}`;
      if (base64 && uri.length <= LIMIT) return uri;
    }
  } catch {
    // No es una imagen, o el dispositivo no sabe leerla.
  }
  throw { message: 'invalid_photo' };
}
