/** Längste Seite in Pixeln. Mehr sieht die KI nicht genauer, es dauert nur länger. */
const MAX_SIDE = 1024;

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

/**
 * Foto verkleinern und neu als JPEG erzeugen (`data:`-Adresse). Dabei fallen alle Angaben aus der Datei weg, auch der
 * Aufnahmeort. Bewusst über `<img>`: So dreht Safari Hochkant-Fotos richtig.
 */
export async function shrinkPhoto(file: Blob): Promise<string> {
  const image = new Image();
  image.src = await readAsDataUrl(file);
  await image.decode();
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas nicht verfügbar");
  // durchsichtige Bilder bekämen sonst einen schwarzen Hintergrund
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}
