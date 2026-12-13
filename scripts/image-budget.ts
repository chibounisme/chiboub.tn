import { stat } from 'node:fs/promises';
import { extname, join } from 'node:path';

export const maxImageBytes = 80 * 1024;
const imageExtensions = new Set([
  '.avif',
  '.webp',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.svg',
  '.ico',
]);

export async function checkImageBudget(root: string, file: string) {
  if (!imageExtensions.has(extname(file).toLowerCase())) return;
  const { size } = await stat(join(root, file));
  if (size > maxImageBytes) {
    throw new Error(
      `Image budget exceeded: ${file} is ${size} bytes; ` +
      `the limit is ${maxImageBytes} bytes (80 KiB). ` +
      'Resize to the rendered dimensions and compress before publishing.',
    );
  }
}
