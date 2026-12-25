(function () {

  function rootPath() {
    const p = location.pathname;
    if (p.includes('/game/'))  return '../';
    if (p.includes('/help/'))  return '../';
    return './';
  }

  const NAV_ITEMS = [
    { id: 'home',      label: 'Home',      href: 'index.html',      children: [] },
    { id: 'game',      label: 'Game',      href: 'game/index.html', children: [] },
    { id: 'blog',      label: 'Blog',      href: 'blog.html',       children: [] },
    { id: 'community', label: 'Community', href: 'community.html',  children: [] },
    { id: 'store',     label: 'Store',     href: 'store.html',      children: [] },
    { id: 'credits',   label: 'Credits',   href: 'credits.html',    children: [] },
    { id: 'help',      label: 'Help',      href: 'help.html',       children: [] },
  ];

  function buildHeader(active) {
    const r = rootPath();
    const menuItems = NAV_ITEMS.map(function (item) {
      const isActive = item.id === active ? ' class="active"' : '';
      return '<li' + isActive + '><a href="' + r + item.href + '">' + item.label + '</a></li>';
    }).join('');

    return [
      '<header>',
      '  <div id="header-container">',
      '    <a id="logo" href="' + r + 'index.html">Gamma Files: The Lost Update</a>',
      '    <ul id="menu">' + menuItems + '</ul>',
      '    <div id="userbox">',
      '      <a href="https://modrinth.com/modpack/gamma-files" target="_blank" rel="noopener">Download</a>',
      '    </div>',
      '  </div>',
      '</header>'
    ].join('\n');
  }

  function buildFooter(r) {
    return [
      '<footer>',
      '  <p>',
      '    &ldquo;Gamma Files: The Lost Update&rdquo; is an independent Minecraft fan-project. Not affiliated with Mojang AB or Microsoft!',
      '  </p>',
      '  <p>',
      '    &ldquo;Minecraft&rdquo; is a trademark of Mojang AB, Microsoft',
      '    &bull; <a href="' + r + 'credits.html">Credits</a>',
      '  </p>',
      '</footer>'
    ].join('\n');
  }

  window.initNav = function (activePage) {
    const r = rootPath();

    const wrap = document.getElementById('wrap');
    if (wrap) {
      wrap.insertAdjacentHTML('beforebegin', buildHeader(activePage));
    } else {
      document.body.insertAdjacentHTML('afterbegin', buildHeader(activePage));
    }

    const header = document.querySelector('header');
    if (header) {
      const updateStickyHeaderHeight = function () {
        document.documentElement.style.setProperty(
          '--sticky-header-height',
          header.getBoundingClientRect().height + 'px'
        );
      };

      updateStickyHeaderHeight();
      window.addEventListener('resize', updateStickyHeaderHeight);
    }

    const target = document.getElementById('wrap') || document.body;
    target.insertAdjacentHTML('afterend', buildFooter(r));
  };

})();
