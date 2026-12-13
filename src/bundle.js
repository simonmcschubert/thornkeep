// The browser updater and node build.mjs package the same versioned source files.
const Bundle = (() => {
  function assemble(template, read) {
    let scripts = '';
    const html = template
      .replace(
        /<link rel="stylesheet" href="([^"]+)"\s*\/?>/,
        (_, file) => '<style>\n' + read(file) + '</style>'
      )
      .replace(/<script defer src="([^"]+)"><\/script>/g, (_, file) => {
        // This bundler is itself in the page. A literal end tag would cut its script short.
        scripts += '<script>\n' + read(file).replace(/<\/script/gi, '<\\/script') + '\n<\/script>\n';
        return '';
      })
      .replace(
        /src="(assets\/[^"]+\.webp)"/g,
        (_, file) => 'src="data:image/webp;base64,' + read(file, 'base64') + '"'
      );
    if (
      !scripts ||
      !html.includes('</body>') ||
      /<link\b|<(?:script|img)\b[^>]*\bsrc="(?!data:)/i.test(html)
    ) {
      throw new Error('Unbundled resources remain in the standalone game');
    }
    return html.replace('</body>', () => scripts + '</body>');
  }

  return { assemble };
})();
if (typeof module !== 'undefined') module.exports = Bundle;
