import { getDocumentAsync } from 'expo-document-picker';

/** Abre el selector de archivos; null si no se elige ninguno. `pick.native.ts` es la versión de las apps. */
export async function pickFile(): Promise<Uint8Array | null> {
  const { assets } = await getDocumentAsync({ base64: false });
  const file = assets?.[0].file;
  return file ? new Uint8Array(await file.arrayBuffer()) : null;
}
