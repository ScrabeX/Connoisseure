// Kleiner Webserver für die Tests: liefert public/ so aus wie Cloudflare, mit _redirects und _headers.
// Von Hand ansehen: node app/web/test/server.cjs, dann http://localhost:8788/g/ABCD2345
const { createServer } = require('node:http');
const { readFileSync, existsSync, statSync } = require('node:fs');
const { extname, join, normalize } = require('node:path');

const root = join(__dirname, '../public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.txt': 'text/plain' };
const rules = readFileSync(join(root, '_redirects'), 'utf8').trim().split('\n').map((line) => line.split(/\s+/));
const headers = Object.fromEntries(readFileSync(join(root, '_headers'), 'utf8').trim().split('\n').slice(1).map((line) => line.trim().split(/:\s(.*)/s)));

exports.serve = (port = 0) => new Promise((resolve) => {
  const server = createServer((request, response) => {
    let path = new URL(request.url, 'http://localhost').pathname;
    const rule = rules.find(([from]) => path.startsWith(from.slice(0, -1)));
    if (rule) path = rule[1];
    let file = join(root, normalize(decodeURIComponent(path)));
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    const found = existsSync(file) && !/\/_/.test(path);
    if (!found) file = join(root, '404.html');
    response.writeHead(found ? 200 : 404, { ...headers, 'Content-Type': types[extname(file)] });
    response.end(readFileSync(file));
  }).listen(port, '127.0.0.1', () => resolve({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
});

if (require.main === module) exports.serve(8788).then(({ url }) => console.log(url));
