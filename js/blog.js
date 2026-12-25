(function () {

  async function loadPosts(rootPath) {
    const url = (rootPath || './') + 'blog.json';
    try {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      console.warn('[blog] Could not load blog.json:', e.message);
      return null;
    }
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso + 'T00:00:00');
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch (_) { return iso; }
  }

  function stripTags(html) {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[character];
    });
  }

  function trimWords(text, limit) {
    const trimmed = text.trim();
    const words = Array.from(trimmed.matchAll(/[^\s\u2022]+/g));
    if (words.length <= limit) return { text: trimmed, truncated: false };
    const end = words[limit - 1].index + words[limit - 1][0].length;
    return { text: trimmed.slice(0, end) + '\u2026', truncated: true };
  }

  function countWords(text) {
    return Array.from(text.matchAll(/[^\s\u2022]+/g)).length;
  }

  function parseMarkdownBlocks(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').trim().split('\n');
    const blocks = [];
    let index = 0;

    while (index < lines.length) {
      if (!lines[index].trim()) {
        index++;
        continue;
      }

      const listMatch = lines[index].match(/^\s*[-*+]\s+(.+)$/);
      if (listMatch) {
        const items = [];
        while (index < lines.length) {
          const itemMatch = lines[index].match(/^\s*[-*+]\s+(.+)$/);
          if (!itemMatch) break;
          items.push(itemMatch[1]);
          index++;
        }
        blocks.push({ type: 'list', items: items });
        continue;
      }

      const paragraph = [];
      while (index < lines.length && lines[index].trim() &&
             !/^\s*[-*+]\s+/.test(lines[index])) {
        paragraph.push(lines[index].trim());
        index++;
      }
      blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
    }

    return blocks;
  }

  function teaserMarkdownToHtml(text, limit, continuationHtml) {
    const blocks = parseMarkdownBlocks(text);
    const truncated = countWords(bodyToText(text)) > limit;
    const html = [];
    let remaining = limit;

    blocks.forEach(function (block) {
      if (remaining <= 0) return;

      if (block.type === 'list') {
        const items = [];
        for (const item of block.items) {
          if (remaining <= 0) break;
          const itemWordCount = countWords(item);
          const included = Math.min(itemWordCount, remaining);
          let excerpt = included < itemWordCount
            ? trimWords(item, included).text
            : item;
          remaining -= included;
          if (continuationHtml) excerpt = excerpt.replace(/\u2026$/, '');
          if (truncated && remaining === 0 && included === itemWordCount) {
            if (!continuationHtml) excerpt += '\u2026';
          }
          items.push('<li>' + escapeHtml(excerpt) + '</li>');
          if (included < itemWordCount) break;
        }
        if (items.length) {
          html.push('<ul class="blog-markdown-list">' + items.join('') + '</ul>');
        }
        return;
      }

      const paragraphWordCount = countWords(block.text);
      const included = Math.min(paragraphWordCount, remaining);
      let excerpt = included < paragraphWordCount
        ? trimWords(block.text, included).text
        : block.text;
      remaining -= included;
      if (continuationHtml) excerpt = excerpt.replace(/\u2026$/, '');
      if (truncated && remaining === 0 && included === paragraphWordCount) {
        if (!continuationHtml) excerpt += '\u2026';
      }
      html.push('<span class="blog-teaser-paragraph">' + escapeHtml(excerpt) + '</span>');
    });

    if (continuationHtml && html.length) {
      const lastIndex = html.length - 1;
      html[lastIndex] = html[lastIndex].endsWith('</ul>')
        ? html[lastIndex].replace(/<\/li><\/ul>$/, continuationHtml + '</li></ul>')
        : html[lastIndex].replace(/<\/span>$/, continuationHtml + '</span>');
    }

    return html.join('\n');
  }

  function bodyToHtml(text) {
    return parseMarkdownBlocks(text).map(function (block) {
      if (block.type === 'list') {
        return '<ul class="blog-markdown-list">' + block.items.map(function (item) {
          return '<li>' + escapeHtml(item) + '</li>';
        }).join('') + '</ul>';
      }
      return '<p>' + escapeHtml(block.text) + '</p>';
    }).join('\n');
  }

  function bodyToText(text) {
    return parseMarkdownBlocks(text).map(function (block) {
      if (block.type === 'list') {
        return block.items.map(function (item) { return '\u2022 ' + item; }).join('\n');
      }
      return block.text;
    }).join('\n\n');
  }

  function excerptToHtml(text) {
    return escapeHtml(text).replace(/\n\n/g, '<br><br>').replace(/\n/g, '<br>');
  }

  function renderModrinthTitle(post) {
    if (!post.modrinthUrl) return escapeHtml(post.title);
    const url = escapeHtml(post.modrinthUrl);
    return '<a href="' + url + '" target="_blank" rel="noopener">' +
      escapeHtml(post.title) + '</a>';
  }

  function renderFull(posts) {
    return posts.map(function (post) {
      const html = post.bodyHtml || bodyToHtml(post.body || '');
      return [
        '<article class="blog-post" id="' + escapeHtml(post.id) + '">',
        '  <h2>' + renderModrinthTitle(post) + '</h2>',
        '  <p class="post-date">' + formatDate(post.date) + '</p>',
        html,
        '</article>'
      ].join('\n');
    }).join('\n');
  }

  function renderTeaser(posts, count, rootPath, wordLimit) {
    const shown = posts.slice(0, count || 3);
    const limit = wordLimit || 30;

    if (shown.length === 0) return '<p class="dark">No posts yet.</p>';

    const items = shown.map(function (post) {
      const link = (rootPath || './') + 'blog.html#' + encodeURIComponent(post.id);

      const rawText = post.bodyHtml ? stripTags(post.bodyHtml) : bodyToText(post.body || '');

      const trimmed = trimWords(rawText, limit);
      const isMarkdown = !post.bodyHtml && typeof post.body === 'string';
      const isTruncated = isMarkdown ? countWords(rawText) > limit : trimmed.truncated;
      const continuationHtml = isTruncated
        ? '<a class="blog-continue" href="' + escapeHtml(link) +
          '" aria-label="Read full update" title="Read full update">...</a>'
        : '';
      const excerptHtml = isMarkdown
        ? teaserMarkdownToHtml(post.body, limit, continuationHtml)
        : excerptToHtml(trimmed.text.replace(/\u2026$/, '')) + continuationHtml;

      return [
        '<li>',
        '  <span class="post-title">' + renderModrinthTitle(post) + '</span>',
        '  <span class="post-date">' + formatDate(post.date) + '</span>',
        '  <div class="post-excerpt">' + excerptHtml + '</div>',
        '</li>'
      ].join('\n');
    }).join('\n');

    return '<ul id="updates-list">' + items + '</ul>';
  }

  window.renderBlog = function (targetId, opts) {
    const el = document.getElementById(targetId);
    if (!el) return;
    const options = opts || {};
    const rootPath = options.rootPath || './';

    loadPosts(rootPath).then(function (posts) {
      if (!posts || posts.length === 0) {
        el.innerHTML = '<p class="dark">No posts yet.</p>';
        return;
      }
      if (options.mode === 'teaser') {
        el.innerHTML = renderTeaser(posts, options.count, rootPath, options.wordLimit);
      } else {
        el.innerHTML = renderFull(posts, rootPath);
      }
    });
  };

})();
