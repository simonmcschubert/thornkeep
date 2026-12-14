// Installing an update never writes into the checkout. The original file is always
// the launcher and the recovery copy, even when the network is unavailable.
const Updates = ((bundle) => {
  const repository = 'simonmcschubert/thornkeep';
  const api = 'https://api.github.com/repos/' + repository;
  const raw = 'https://raw.githubusercontent.com/' + repository;
  const sha = /^[a-f0-9]{40}$/;
  const source = /^(index\.html|style\.css|src\/[\w-]+\.js|assets\/[\w-]+\.webp)$/;
  const channelKey = 'thornkeep.channel.v1';
  const frameId = 'installed-thornkeep';
  const embedded = typeof window !== 'undefined' && window.frameElement?.id === frameId;
  const host = typeof window === 'undefined' ? null : embedded ? window.parent : window;
  const cacheKey = 'thornkeep.install.v1.' + (host?.location.pathname || '');
  const mapKey = cacheKey + '.nextMap';
  const active = embedded ? window.frameElement.dataset.revision : '';
  let pending = false;
  let message = '';
  let busy = false;

  async function get(url, signal) {
    const response = await fetch(url, { signal, cache: 'no-store', credentials: 'omit', redirect: 'error' });
    if (!response.ok) {
      if (response.status === 404 && url.endsWith('/releases/latest')) {
        throw new Error('No public stable release is available yet.');
      }
      if ([403, 429].includes(response.status))
        throw new Error('GitHub request limit reached. Try again later.');
      throw new Error('GitHub could not deliver this update (' + response.status + ').');
    }
    return response;
  }

  async function resolve(channel, signal) {
    let ref = 'main',
      label = 'Experimental';
    if (channel === 'stable') {
      const release = await (await get(api + '/releases/latest', signal)).json();
      if (release.draft || release.prerelease || !/^v?\d+\.\d+\.\d+$/.test(release.tag_name)) {
        throw new Error('Invalid stable release.');
      }
      label = 'Stable ' + release.tag_name;
      ref = 'tags/' + release.tag_name;
    } else if (channel !== 'experimental') throw new Error('Unknown update channel.');
    const commit = await (await get(api + '/commits/' + encodeURIComponent(ref), signal)).json();
    const tree = commit.commit?.tree?.sha;
    if (!sha.test(commit.sha) || !sha.test(tree)) throw new Error('Invalid GitHub revision.');
    return { revision: commit.sha, tree, label };
  }

  // Verify Git blob IDs against the tree of the resolved commit. A push or a
  // new release during the download cannot mix scripts from different versions.
  async function readBlob(revision, file, signal) {
    const bytes = await (await get(raw + '/' + revision + '/' + file.path, signal)).arrayBuffer();
    const blob = new Blob(['blob ' + bytes.byteLength + '\0', bytes]);
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', await blob.arrayBuffer()));
    const hex = Array.from(digest, (n) => n.toString(16).padStart(2, '0')).join('');
    if (hex !== file.sha) throw new Error('Verification failed for ' + file.path + '.');
    if (!file.path.endsWith('.webp')) return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    const data = new Uint8Array(bytes);
    let binary = '';
    for (let i = 0; i < data.length; i += 8192) binary += String.fromCharCode(...data.subarray(i, i + 8192));
    return btoa(binary);
  }

  async function download(target, signal) {
    const listing = await (await get(api + '/git/trees/' + target.tree + '?recursive=1', signal)).json();
    if (listing.truncated || listing.sha !== target.tree) throw new Error('Incomplete file list.');
    const files = new Map();
    const entries = listing.tree.filter((entry) => entry.type === 'blob' && source.test(entry.path));
    await Promise.all(
      entries.map(async (entry) => {
        files.set(entry.path, await readBlob(target.revision, entry, signal));
      })
    );
    const read = (path) => {
      if (!files.has(path)) throw new Error('Missing game file.');
      return files.get(path);
    };
    return bundle.assemble(read('index.html'), read);
  }

  function channel() {
    try {
      return host.localStorage.getItem(channelKey) === 'experimental' ? 'experimental' : 'stable';
    } catch {
      return 'stable';
    }
  }

  // Launch one self-contained game in the same browser origin so existing scores
  // survive. Do not start a second simulation in the launcher.
  function launch() {
    if (embedded || location.href === 'about:srcdoc') return false;
    let build;
    try {
      build = JSON.parse(host.localStorage.getItem(cacheKey));
      if (!build || !sha.test(build.revision) || !build.html) return false;
    } catch {
      return false;
    }
    const game = document.createElement('iframe');
    game.id = frameId;
    game.title = 'Thornkeep';
    game.allowFullscreen = true;
    game.dataset.revision = build.revision;
    game.dataset.label = build.label;
    game.hidden = true;
    game.onload = () => {
      if (game.contentDocument?.documentElement.dataset.ready === 'yes') {
        document.querySelector('main').hidden = true;
        game.hidden = false;
        game.focus();
      } else {
        // A broken build must never lock a player out of the original file.
        game.remove();
        host.localStorage.removeItem(cacheKey);
        host.location.reload();
      }
    };
    game.srcdoc = build.html;
    document.body.append(game);
    return true;
  }

  // Carry the chosen map and mode across a version change, never live simulation data.
  function applyPending(mapId, difficulty, custom, modeId) {
    if (!pending) return false;
    try {
      if (mapId != null || custom)
        host.sessionStorage.setItem(mapKey, JSON.stringify({ mapId, difficulty, custom, modeId }));
    } catch {
      /* Without session storage the game opens at the main menu. */
    }
    host.location.reload();
    return true;
  }

  function initialRun() {
    try {
      const start = JSON.parse(host.sessionStorage.getItem(mapKey));
      host.sessionStorage.removeItem(mapKey);
      return Number.isInteger(start) ? { mapId: start } : start;
    } catch {
      return null;
    }
  }

  function settings(modal, canRestart, restart) {
    modal(
      'Thornkeep',
      'Settings',
      '<div class="actions"><button id="audio"></button><button id="display">Fullscreen</button></div>' +
        '<hr><small>Landscape · L to cycle</small><div id="landscapes" role="group" aria-label="Landscape"></div>' +
        '<hr><small>Game updates</small><p id="installed"></p><div class="channels" role="group" aria-label="Update channel">' +
        '<button data-channel="stable">Stable<em>Published releases</em></button>' +
        '<button data-channel="experimental">Experimental<em>Latest on main</em></button></div>' +
        '<p>Updates stay in this browser. Keep opening the same game file. Your scores are preserved.</p>' +
        '<div class="actions"><button id="restore">Use original file</button>' +
        '<button class="primary" id="update">Update now</button></div>' +
        '<p id="update-state" role="status"></p>'
    );
    const $ = (id) => document.getElementById(id);
    const options = document.querySelectorAll('[data-channel]');
    const label = active ? window.frameElement.dataset.label + ' · ' + active.slice(0, 8) : 'Original file';
    $('installed').textContent = 'Playing · ' + label;
    function refresh() {
      if (!$('update-state')) return;
      for (const button of document.querySelectorAll('[data-channel]')) {
        button.disabled = busy;
        button.setAttribute('aria-pressed', String(button.dataset.channel === channel()));
      }
      $('update-state').textContent = message;
      $('restore').hidden = !active && !pending;
      $('restore').disabled = busy;
      $('update').disabled = busy;
    }
    function finish(text) {
      pending = true;
      message = text + ' It will open on your next run.';
      if (canRestart() && $('update-state')) restart();
    }
    for (const button of options)
      button.onclick = () => {
        try {
          host.localStorage.setItem(channelKey, button.dataset.channel);
          if (!pending) message = '';
        } catch {
          message = 'Enable browser storage to save this choice.';
        }
        refresh();
      };
    $('restore').onclick = () => {
      try {
        host.localStorage.removeItem(cacheKey);
        finish('Original version selected.');
      } catch {
        message = 'Could not change the stored version.';
      }
      refresh();
    };
    $('update').onclick = async () => {
      if (busy) return;
      busy = true;
      message = 'Checking GitHub…';
      refresh();
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 30000);
      try {
        const target = await resolve(channel(), controller.signal);
        if (active === target.revision && target.label === window.frameElement?.dataset.label && !pending) {
          message = target.label + ' is already installed.';
          return;
        }
        message = 'Downloading and verifying ' + target.label + '…';
        refresh();
        const html = await download(target, controller.signal);
        // setItem replaces a single record atomically, including on quota failure.
        host.localStorage.setItem(cacheKey, JSON.stringify({ ...target, html }));
        finish(target.label + ' installed.');
      } catch (error) {
        controller.abort();
        message =
          error.name === 'QuotaExceededError'
            ? 'Not enough browser storage.'
            : error.name === 'AbortError'
              ? 'Download timed out.'
              : error.name === 'Error'
                ? error.message
                : 'Could not update. Check your connection and browser storage.';
        message += ' Your current game is unchanged.';
      } finally {
        clearTimeout(timeout);
        busy = false;
        refresh();
      }
    };
    refresh();
  }

  return { resolve, download, launch, settings, applyPending, initialRun };
})(typeof module !== 'undefined' ? require('./bundle.js') : Bundle);
if (typeof module !== 'undefined') module.exports = Updates;
