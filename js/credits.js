(function () {
  const MODRINTH_DEPENDENCIES_URL = 'https://api.modrinth.com/v2/project/gamma-files/dependencies';
  const MODS_STORAGE_KEY = 'gamma-files-included-mods';
  const REFRESH_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

  function parseMods(value) {
    if (!Array.isArray(value)) return null;

    const mods = value.filter(function (project) {
      return project &&
        typeof project.title === 'string' &&
        project.title.trim() &&
        typeof project.slug === 'string' &&
        project.slug &&
        (project.icon_url === undefined ||
          project.icon_url === null ||
          typeof project.icon_url === 'string');
    }).map(function (project) {
      return {
        title: project.title.trim(),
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
      return { mods: mods, updatedAt: updatedAt };
    } catch (error) {
      console.warn('Could not read cached included mods:', error);
      return null;
    }
  }

  function saveCachedMods(mods) {
    try {
      localStorage.setItem(MODS_STORAGE_KEY, JSON.stringify({
        mods: mods,
        updatedAt: Date.now()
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
    const list = document.getElementById('included-mods');
    if (!status || !list) return;

    const fragment = document.createDocumentFragment();
    mods.forEach(function (project) {
      fragment.appendChild(createModItem(project));
    });
    list.replaceChildren(fragment);
    list.hidden = false;
  }

  async function refreshIncludedMods() {
    const status = document.getElementById('included-mods-status');
    const list = document.getElementById('included-mods');
    if (!status || !list) return;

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
      if (!list.hidden) {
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
