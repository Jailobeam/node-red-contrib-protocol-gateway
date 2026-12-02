'use strict';

function plan(releases, latestId) {
  const stable = releases.filter(
    (r) => !r.draft && !r.prerelease && /^v\d+\.\d+\.\d+$/.test(r.tag_name),
  );
  const latest = stable.find((r) => r.id === latestId);
  if (!latest) throw Error('Das aktuelle reguläre Release fehlt; keine Bereinigung.');
  stable.sort((a, b) => {
    const av = a.tag_name.slice(1).split('.').map(Number);
    const bv = b.tag_name.slice(1).split('.').map(Number);
    for (let i = 0; i < 3; i++) if (av[i] !== bv[i]) return bv[i] - av[i];
    return b.id - a.id;
  });
  const keep = [latest, ...stable.filter((r) => r.id !== latestId).slice(0, 2)];
  const ids = new Set(keep.map((r) => r.id));
  return { keep, remove: stable.filter((r) => !ids.has(r.id)) };
}

async function prune({ repo, token, apply = false, fetch: request = globalThis.fetch }) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !token)
    throw Error('GH_REPO und GH_TOKEN müssen gesetzt sein.');
  const base = 'https://api.github.com/repos/' + repo;
  const api = async (route, method = 'GET') => {
    const r = await request(base + route, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'protocol-gateway-release-retention',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) throw Error('GitHub API: HTTP ' + r.status + '; Bereinigung abgebrochen.');
    return r.status === 204 ? null : r.json();
  };
  const releases = [];
  for (let page = 1; ; page++) {
    const chunk = await api('/releases?per_page=100&page=' + page);
    releases.push(...chunk);
    if (chunk.length < 100) break;
  }
  const latest = await api('/releases/latest');
  const result = plan(releases, latest.id);
  if (apply && result.remove.length) {
    const v = latest.tag_name.slice(1);
    const required = [
      'node-red-contrib-protocol-gateway-' + v + '-linux-x64.tgz',
      'node-red-contrib-protocol-gateway-' + v + '-linux-arm64.tgz',
      'Protokoll-Gateway-' + v + '-Linux-x86_64.zip',
      'Protokoll-Gateway-' + v + '-RaspberryPi-ARM64.zip',
    ];
    if (!required.every((name) => latest.assets?.some((a) => a.name === name && a.size > 0)))
      throw Error('Die aktuellen Plattformpakete sind noch nicht vollständig; keine Bereinigung.');
    for (const release of result.remove) {
      if ((await api('/releases/latest')).id !== latest.id)
        throw Error('Das aktuelle Release hat sich geändert; Bereinigung abgebrochen.');
      if (!Number.isSafeInteger(release.id)) throw Error('Ungültige Release-ID.');
      // Only delete the release and its assets. The Git ref/tag is retained.
      await api('/releases/' + release.id, 'DELETE');
    }
  }
  return {
    kept: result.keep.map((r) => r.tag_name),
    [apply ? 'removed' : 'wouldRemove']: result.remove.map((r) => r.tag_name),
  };
}

module.exports = { plan, prune };
if (require.main === module) {
  prune({
    repo: process.env.GH_REPO,
    token: process.env.GH_TOKEN,
    apply: process.argv.includes('--apply'),
  })
    .then((result) => console.log(JSON.stringify(result)))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
