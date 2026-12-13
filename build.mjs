// Bundle the local scripts after the DOM and carry the two images inside the file.
import { readFileSync, writeFileSync } from 'node:fs';
const read = (file, encoding = 'utf8') => readFileSync(new URL(file, import.meta.url), encoding);
let scripts = '';
const html = read('index.html')
  .replace(/<link rel="stylesheet" href="([^"]+)"\s*\/?>/, (_, file) => '<style>\n' + read(file) + '</style>')
  .replace(/<script defer src="([^"]+)"><\/script>/g, (_, file) => {
    scripts += '<script>\n' + read(file) + '\n</script>\n';
    return '';
  })
  .replace(
    /src="(assets\/[^"]+\.webp)"/g,
    (_, file) => 'src="data:image/webp;base64,' + read(file, 'base64') + '"'
  )
  .replace('</body>', () => scripts + '</body>');
if (/<link\b|<(?:script|img)\b[^>]*\bsrc="(?!data:)/i.test(html)) {
  throw new Error('Unbundled resources remain in the standalone game');
}
writeFileSync(new URL('Thornkeep.html', import.meta.url), html);
console.log('Created Thornkeep.html · ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB');
