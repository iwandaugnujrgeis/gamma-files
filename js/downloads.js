(function () {
  const INTERVAL_MS = 10 * 60 * 1000;

  async function fetchDownloadCounts() {
    try {
      const res = await fetch(`download-counts.json?ts=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Download count fetch failed: HTTP ${res.status}`);
      const data = await res.json();
      return {
        modrinth: Number.isSafeInteger(data.modrinth) && data.modrinth >= 0 ? data.modrinth : null,
        curseforge: Number.isSafeInteger(data.curseforge) && data.curseforge >= 0 ? data.curseforge : null,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null
      };
    } catch (e) {
      console.warn('Download count fetch error:', e);
      return null;
    }
  }

  function formatNumber(n) {
    if (n === null || n === undefined) return '???';
    return n.toLocaleString('en-US');
  }

  async function updateCounter() {
    const el = document.getElementById('download-count');
    if (!el) return;

    el.classList.add('loading');
    el.textContent = '…';

    const counts = await fetchDownloadCounts();

    el.classList.remove('loading');

    if (!counts || (counts.modrinth === null && counts.curseforge === null)) {
      el.textContent = '(download count unavailable)';
      return;
    }

    const availableCounts = [counts.modrinth, counts.curseforge].filter(Number.isSafeInteger);
    el.textContent = formatNumber(availableCounts.reduce((total, count) => total + count, 0));

    const details = [];
    if (counts.modrinth !== null) details.push(`${formatNumber(counts.modrinth)} on Modrinth`);
    if (counts.curseforge !== null) details.push(`${formatNumber(counts.curseforge)} on CurseForge`);
    if (counts.updatedAt) details.push(`Last updated ${new Date(counts.updatedAt).toLocaleString()}`);
    el.title = details.join(' + ');
  }

  const DISCORD_INVITE = 'xgf7VWUczW';

  async function fetchDiscord() {
    try {
      const res = await fetch(
        `https://discord.com/api/v9/invites/${DISCORD_INVITE}?with_counts=true`
      );
      if (!res.ok) throw new Error('Discord fetch failed');
      const data = await res.json();
      return {
        members: data.approximate_member_count ?? null,
        online:  data.approximate_presence_count ?? null
      };
    } catch (e) {
      console.warn('Discord fetch error:', e);
      return null;
    }
  }

  async function updateDiscord() {
    const elMembers = document.getElementById('discord-members');
    const elOnline  = document.getElementById('discord-online');
    if (!elMembers && !elOnline) return;

    const result = await fetchDiscord();

    if (result && result.members !== null) {
      elMembers.textContent = formatNumber(result.members);
      elMembers.classList.remove('loading');
    } else {
      elMembers.textContent = 'many';
      elMembers.classList.remove('loading');
    }

    if (result && result.online !== null) {
      elOnline.textContent = formatNumber(result.online);
      elOnline.classList.remove('loading');
    } else {
      elOnline.textContent = 'some';
      elOnline.classList.remove('loading');
    }
  }
  document.addEventListener('DOMContentLoaded', function () {
    updateCounter();
    updateDiscord();
    setInterval(updateDiscord, INTERVAL_MS);
  });
})();
