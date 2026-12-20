import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const start = '<!-- AUTOJUALAN_CHECKOUT_START -->';
const end = '<!-- AUTOJUALAN_CHECKOUT_END -->';
const block = new RegExp(start + '[\\s\\S]*?' + end, 'g');
const dialog = /<dialog\b[^>]*\bid="checkout"[^>]*>[\s\S]*?<\/dialog>/g;

export function materializeCheckout(home, salePage) {
  const dialogs = [...salePage.matchAll(dialog)];
  if (dialogs.length !== 1 || [...home.matchAll(block)].length !== 1) {
    throw new Error('Expected one AUTOJUALAN checkout dialog and one homepage slot.');
  }
  return home.replace(block, () => [start, dialogs[0][0], end].join('\n'));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const source = new URL('../public/landing-autojualan.html', import.meta.url);
  const target = new URL('../public/home-jualagi.html', import.meta.url);
  const [home, salePage] = await Promise.all([readFile(target, 'utf8'), readFile(source, 'utf8')]);
  await writeFile(target, materializeCheckout(home, salePage));
}
