(function () {
  const MODRINTH_DEPENDENCIES_URL = 'https://api.modrinth.com/v2/project/gamma-files/dependencies';
  const MODS_STORAGE_KEY = 'gamma-files-included-mods';
  const REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;
  const EXCLUDED_MODS = new Set(['friends-and-foes-flowery-mooblooms-forge', 'quark-oddities', 'dyed']);
  const MOD_DISPLAY_NAMES = {
    'fog-looks-good-now-port': 'Fog Looks Good Now',
    'friends-and-foes-forge': 'Friends & Foes',
    neruina: 'Neruina',
    yacl: 'YetAnotherConfigLib',
    'second-chance-forge': 'Second Chance',
    morejs: 'MoreJS',
    keybindjs: 'KeybindJS'
  };
  const MOD_CATEGORIES = {
    critical: new Set([
      'alexs-mobs', 'amendments', 'crafttweaker',
      'embeddium', 'fancymenu', 'fog-looks-good-now-port',
      'kubejs', 'moderner-beta', 'modernfix',
      'nostalgic-tweaks', 'picture-mode', 'quark', 'rediscovered',
      'spelunkery', 'subtle-effects', 'supplementaries'
    ]),
    minor: new Set([
      'atmospheric', 'caverns-and-chasms', 'clayworks', 'easel-does-it', 'etcetera', 'friends-and-foes-forge', 'rosen', 'spawn-mod',
      'sweety-garden', 'upgrade-aquatic'
    ])
  };

  function parseMods(value) {
    if (!Array.isArray(value)) return null;

    const mods = value.filter(function (project) {
      return project &&
        typeof project.title === 'string' &&
        project.title.trim() &&
        typeof project.slug === 'string' &&
        project.slug &&
        !EXCLUDED_MODS.has(project.slug) &&
        (project.icon_url === undefined ||
          project.icon_url === null ||
          typeof project.icon_url === 'string');
    }).map(function (project) {
      return {
        title: MOD_DISPLAY_NAMES[project.slug] || project.title.trim(),
        slug: project.slug,
        icon_url: project.icon_url || null
      };
    });

    return mods.length ? mods : null;
  }

  function readCachedMods() {
    try {
      const cached = JSON.parse(localStorage.getItem(MODS_STORAGE_KEY));
      const mods = cached && parseMods(cached.mods);
      const updatedAt = cached && Number(cached.updatedAt);
      if (!mods || !Number.isFinite(updatedAt) || updatedAt > Date.now()) return null;
      if (JSON.stringify(mods) !== JSON.stringify(cached.mods)) {
        saveCachedMods(mods, updatedAt);
      }
      return { mods: mods, updatedAt: updatedAt };
    } catch (error) {
      console.warn('Could not read cached included mods:', error);
      return null;
    }
  }

  function saveCachedMods(mods, updatedAt) {
    try {
      localStorage.setItem(MODS_STORAGE_KEY, JSON.stringify({
        mods: mods,
        updatedAt: updatedAt === undefined ? Date.now() : updatedAt
      }));
    } catch (error) {
      console.warn('Could not cache included mods:', error);
    }
  }

  function getIconHue(slug) {
    let hash = 0;
    for (let i = 0; i < slug.length; i += 1) {
      hash = (hash * 31 + slug.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 360;
  }

  function createModItem(project) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'included-mod-link';
    link.href = 'https://modrinth.com/mod/' + encodeURIComponent(project.slug);
    link.target = '_blank';
    link.rel = 'noopener';

    const icon = document.createElement('span');
    icon.className = 'included-mod-icon';
    icon.setAttribute('aria-hidden', 'true');
    const hue = getIconHue(project.slug);
    icon.style.setProperty('--mod-icon-top', 'hsl(' + hue + ' 55% 48%)');
    icon.style.setProperty('--mod-icon-bottom', 'hsl(' + hue + ' 55% 28%)');

    const iconUrl = project.icon_url;
    if (iconUrl) {
      if (project.slug === 'etcetera') {
        icon.classList.add('included-mod-icon--unframed');
      }

      const image = document.createElement('img');
      image.src = iconUrl;
      image.alt = '';
      image.loading = 'lazy';
      image.addEventListener('error', function () {
        image.remove();
        icon.classList.remove('included-mod-icon--unframed');
        icon.textContent = project.title.trim().charAt(0).toUpperCase();
      }, { once: true });
      icon.appendChild(image);
    } else {
      icon.textContent = project.title.trim().charAt(0).toUpperCase();
    }

    const name = document.createElement('span');
    name.className = 'included-mod-name';
    name.textContent = project.title;

    link.append(icon, name);
    item.appendChild(link);
    return item;
  }

  function renderIncludedMods(mods) {
    const status = document.getElementById('included-mods-status');
    const groups = document.getElementById('included-mods');
    if (!status || !groups) return;

    const lists = {
      critical: document.getElementById('critical-dependency-mods'),
      minor: document.getElementById('minor-borrowings-mods'),
      other: document.getElementById('other-mods')
    };
    const fragments = {
      critical: document.createDocumentFragment(),
      minor: document.createDocumentFragment(),
      other: document.createDocumentFragment()
    };

    mods.forEach(function (project) {
      const category = MOD_CATEGORIES.critical.has(project.slug)
        ? 'critical'
        : MOD_CATEGORIES.minor.has(project.slug) ? 'minor' : 'other';
      fragments[category].appendChild(createModItem(project));
    });

    Object.keys(lists).forEach(function (category) {
      lists[category].replaceChildren(fragments[category]);
    });
    groups.hidden = false;
  }

  async function refreshIncludedMods() {
    const status = document.getElementById('included-mods-status');
    const groups = document.getElementById('included-mods');
    if (!status || !groups) return;

    try {
      const response = await fetch(MODRINTH_DEPENDENCIES_URL);
      if (!response.ok) {
        throw new Error('Modrinth returned HTTP ' + response.status);
      }

      const data = await response.json();
      if (!data || !Array.isArray(data.projects)) {
        throw new Error('Modrinth returned an invalid project list');
      }

      const mods = parseMods(data.projects.filter(function (project) {
        return project && project.project_type === 'mod';
      }));

      if (!mods) {
        throw new Error('Modrinth returned no included mods');
      }

      mods.sort(function (a, b) {
        return a.title.localeCompare(b.title);
      });
      renderIncludedMods(mods);
      saveCachedMods(mods);
      status.textContent = '';
    } catch (error) {
      console.warn('Unable to refresh the included mods from Modrinth:', error);
      if (!groups.hidden) {
        status.textContent = 'Showing saved mods. Could not refresh the list; please try again later.';
        return;
      }

      status.setAttribute('role', 'alert');
      status.textContent = 'The included mods could not be loaded right now. Please try again later.';
    } finally {
      window.setTimeout(refreshIncludedMods, REFRESH_INTERVAL_MS);
    }
  }

  function loadIncludedMods() {
    const status = document.getElementById('included-mods-status');
    if (!status) return;

    const cached = readCachedMods();
    if (cached) {
      renderIncludedMods(cached.mods);
      status.textContent = '';
      const timeUntilRefresh = Math.max(0, cached.updatedAt + REFRESH_INTERVAL_MS - Date.now());
      window.setTimeout(refreshIncludedMods, timeUntilRefresh);
      return;
    }

    refreshIncludedMods();
  }

  loadIncludedMods();
})();
