import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';

export async function pickFile(): Promise<Uint8Array | null> {
  const { assets } = await getDocumentAsync();
  if (!assets) return null;
  const file = new File(assets[0].uri);
  try {
    return await file.bytes();
  } finally {
    // Es una copia con datos personales: no se deja en el móvil.
    file.delete();
  }
}
