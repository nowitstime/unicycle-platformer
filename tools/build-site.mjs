// Copies the game into _site for GitHub Pages and stamps every script and style address with the version.
// Pages lets browsers keep files for 10 minutes; without the stamp a phone could mix old and new scripts after an update.
import fs from 'fs';

const version = (process.argv[2] || 'dev').slice(0, 7), out = '_site';
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);
for (const f of ['js', 'style.css', 'new/js', 'new/style.css']) fs.cpSync(f, `${out}/${f}`, { recursive: true });

// Stamps one page: its import map gets a versioned address for every script in dirs, given as seen from that page.
function page(dir, dirs) {
  let html = fs.readFileSync(`${dir}index.html`, 'utf8');
  const swap = (from, to) => {
    if (html.split(from).length !== 2) throw new Error(`${dir}index.html should contain this exactly once: ${from}`);
    html = html.replace(from, () => to);
  };
  const map = html.match(/<script type="importmap">(.*?)<\/script>/s);
  if (!map) throw new Error(`${dir}index.html has no import map`);
  const imports = JSON.parse(map[1]);
  for (const d of dirs) for (const f of fs.readdirSync(dir + d, { recursive: true })) {
    const file = f.replaceAll('\\', '/');
    if (file.endsWith('.js')) imports.imports[`${d}/${file}`] = `${d}/${file}?v=${version}`;
  }
  swap(map[1], JSON.stringify(imports));
  swap('href="style.css"', `href="style.css?v=${version}"`);
  swap('src="js/main.js"', `src="js/main.js?v=${version}"`);
  swap('</head>', `<meta name="version" content="${version}">\n</head>`);
  fs.writeFileSync(`${out}/${dir}index.html`, html);
}
page('', ['./js']);
page('new/', ['./js', '../js']);
console.log(`Built ${out} at version ${version}`);
