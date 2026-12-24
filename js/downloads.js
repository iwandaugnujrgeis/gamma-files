(function () {
  const INTERVAL_MS = 10 * 60 * 1000;
  const COUNT_STORAGE_KEY = 'gamma-files-download-counts';

  function parseDownloadCounts(data) {
    if (!data || typeof data !== 'object') return null;
    const countOrNull = function (value) {
      return Number.isSafeInteger(value) && value >= 0 ? value : null;
    };
    const counts = {
      modrinth: countOrNull(data.modrinth),
      curseforge: countOrNull(data.curseforge),
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null
    };
    return counts.modrinth === null && counts.curseforge === null ? null : counts;
  }

  function readCachedDownloadCounts() {
    try {
      return parseDownloadCounts(JSON.parse(localStorage.getItem(COUNT_STORAGE_KEY)));
    } catch (e) {
      console.warn('Could not read cached download counts:', e);
      return null;
    }
  }

  function saveDownloadCounts(counts) {
    try {
      localStorage.setItem(COUNT_STORAGE_KEY, JSON.stringify(counts));
    } catch (e) {
      console.warn('Could not cache download counts:', e);
    }
  }

  async function fetchDownloadCounts() {
    try {
      const res = await fetch(`download-counts.json?ts=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Download count fetch failed: HTTP ${res.status}`);
      return parseDownloadCounts(await res.json());
    } catch (e) {
      console.warn('Download count fetch error:', e);
      return null;
    }
  }

  function formatNumber(n) {
    if (n === null || n === undefined) return '???';
    return n.toLocaleString('en-US');
  }

  function formatCountDetails(counts) {
    const details = [];
    if (counts.modrinth !== null) details.push(`${formatNumber(counts.modrinth)} on Modrinth`);
    if (counts.curseforge !== null) details.push(`${formatNumber(counts.curseforge)} on CurseForge`);
    if (counts.updatedAt) details.push(`Last updated ${new Date(counts.updatedAt).toLocaleString()}`);
    return details.join(' + ');
  }

  function renderCount(el, count, animate) {
    const text = formatNumber(count);
    const previousCount = Number(el.dataset.count);
    const hasPreviousCount = Number.isSafeInteger(previousCount) && previousCount >= 0;
    if (hasPreviousCount && previousCount === count) return;

    const digitCount = text.replace(/,/g, '').length;
    const previousDigits = hasPreviousCount
      ? String(previousCount).slice(-digitCount).padStart(digitCount, '0')
      : '';
    const reels = [];
    let digitIndex = 0;
    el.replaceChildren();

    const accessibleCount = document.createElement('span');
    accessibleCount.className = 'download-count-label';
    accessibleCount.textContent = text;
    el.append(accessibleCount);

    const visualCount = document.createElement('span');
    visualCount.className = 'download-count-visual';
    visualCount.setAttribute('aria-hidden', 'true');
    el.append(visualCount);

    for (const character of text) {
      if (character < '0' || character > '9') {
        visualCount.append(document.createTextNode(character));
        continue;
      }

      const digit = Number(character);
      const startDigit = animate
        ? (previousDigits ? Number(previousDigits[digitIndex]) : 0)
        : digit;
      const window = document.createElement('span');
      const reel = document.createElement('span');
      window.className = 'download-digit';
      window.setAttribute('aria-hidden', 'true');
      reel.className = 'download-digit-reel';
      reel.style.transform = `translateY(-${startDigit * 1.15}em)`;

      for (let value = 0; value <= 9; value += 1) {
        const cell = document.createElement('span');
        cell.textContent = String(value);
        reel.append(cell);
      }

      window.append(reel);
      visualCount.append(window);
      if (animate) reels.push({ reel: reel, digit: digit, index: digitIndex });
      digitIndex += 1;
    }
    el.dataset.count = String(count);
    el.dataset.count = String(count);

    if (animate && reels.length > 0) {
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          reels.forEach(function (item) {
            item.reel.style.transitionDelay = `${(reels.length - item.index - 1) * 35}ms`;
            item.reel.style.transform = `translateY(-${item.digit * 1.15}em)`;
          });
        });
      });
    }
  }

  function updateCounterDisplay(el, counts, animate) {
    const availableCounts = [counts.modrinth, counts.curseforge].filter(Number.isSafeInteger);
    if (availableCounts.length === 0) return;
    const total = availableCounts.reduce((sum, count) => sum + count, 0);
    renderCount(el, total, animate);
    el.title = formatCountDetails(counts);
    el.classList.remove('loading');
  }

  async function updateCounter() {
    const el = document.getElementById('download-count');
    if (!el) return;

    const counts = await fetchDownloadCounts();
    if (!counts) {
      if (!el.dataset.count) {
        el.classList.remove('loading');
        el.textContent = '(download count unavailable)';
      }
      return;
    }

    updateCounterDisplay(el, counts, true);
    saveDownloadCounts(counts);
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
    const counter = document.getElementById('download-count');
    const cachedCounts = readCachedDownloadCounts();
    if (counter && cachedCounts) {
      updateCounterDisplay(counter, cachedCounts, false);
    }
    updateCounter();
    updateDiscord();
    setInterval(updateDiscord, INTERVAL_MS);
  });
})();
