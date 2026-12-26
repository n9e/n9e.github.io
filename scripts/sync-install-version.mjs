// Keep the checked-in Markdown copyable, including when the release fetch falls back to cached data.
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const { nightingale } = JSON.parse(await readFile(new URL('src/data/releases.json', root), 'utf8'));
const { tag, assets } = nightingale;
if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error('Invalid Nightingale release tag');
for (const arch of ['amd64', 'arm64']) {
  const file = `n9e-${tag}-linux-${arch}.tar.gz`;
  if (!assets.some((asset) => asset.name === file && asset.sha256)) {
    throw new Error(`Missing package or checksum for ${file}`);
  }
}

const docs = ['docs', 'i18n/zh-Hans/docusaurus-plugin-content-docs/current'];
const updates = await Promise.all(
  docs.map(async (dir) => {
    const path = new URL(`${dir}/install/binary.md`, root);
    const body = await readFile(path, 'utf8');
    const version = /^VERSION=\d+\.\d+\.\d+$/gm;
    const example = /n9e-v\d+\.\d+\.\d+-linux-amd64\.tar\.gz: OK/g;
    if (body.match(version)?.length !== 1 || body.match(example)?.length !== 1) {
      throw new Error(`Check version markers in ${path.pathname}`);
    }
    const next = body
      .replace(version, `VERSION=${tag.slice(1)}`)
      .replace(example, `n9e-${tag}-linux-amd64.tar.gz: OK`);
    return { path, body, next };
  }),
);
for (const { path, body, next } of updates) {
  if (body !== next) await writeFile(path, next);
}
