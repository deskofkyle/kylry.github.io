// Share controls for a blog post.
//
// Call setupSharing({ url, title, excerpt, content, mount }) once the post is on the page:
//   content  the element that holds the post's text
//   mount    the element to fill with the share block
(function () {
  const enc = encodeURIComponent;

  // `quote` is empty when the whole post is being shared.
  const SITES = {
    LinkedIn: ({ url }) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}`,
    X: ({ url, text }) => `https://x.com/intent/tweet?text=${enc(text)}&url=${enc(url)}`,
    Bluesky: ({ url, text }) => `https://bsky.app/intent/compose?text=${enc(`${text}\n\n${url}`)}`,
    Threads: ({ url, text }) => `https://www.threads.com/intent/post?text=${enc(text)}&url=${enc(url)}`,
    Facebook: ({ url }) => `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`,
    Email: ({ url, text, title }) => `mailto:?subject=${enc(title)}&body=${enc(`${text}\n\n${url}`)}`,
  };

  // These take our words as well as the link, so a quote can go with it.
  const QUOTE_SITES = ['X', 'Bluesky', 'Threads'];
  const QUOTE_MAX = 200; // leaves room for the link in a 280 character post

  const isTouch = matchMedia('(hover: none) and (pointer: coarse)').matches;

  function el(tag, props = {}, children = []) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function siteLink(name, details) {
    const link = el('a', { href: SITES[name](details), textContent: name });
    if (name !== 'Email') Object.assign(link, { target: '_blank', rel: 'noopener' });
    return link;
  }

  function shorten(text) {
    if (text.length <= QUOTE_MAX) return text;
    return `${text.slice(0, QUOTE_MAX).replace(/\s+\S*$/, '')}…`;
  }

  // A link that opens the page scrolled to the quote, with it highlighted.
  // https://developer.mozilla.org/en-US/docs/Web/URI/Reference/Fragment/Text_fragments
  function quoteUrl(url, quote) {
    const part = (words) => enc(words.join(' ')).replace(/-/g, '%2D');
    const words = quote.split(' ');
    const range = words.length > 10
      ? `${part(words.slice(0, 4))},${part(words.slice(-4))}`
      : part(words);
    return `${url}#:~:text=${range}`;
  }

  let status;
  let statusTimer;
  function say(message) {
    status.textContent = message;
    status.dataset.on = '';
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => delete status.dataset.on, 1800);
  }

  async function copy(text, message) {
    try {
      await navigator.clipboard.writeText(text);
      say(message);
    } catch {
      prompt('Copy this:', text);
    }
  }

  // Opens the phone's or computer's own share sheet.
  async function openSheet(data) {
    try {
      await navigator.share(data);
    } catch (error) {
      if (error.name !== 'AbortError') copy(data.url, 'Link copied');
    }
  }

  function addSectionLinks(content, url) {
    const used = new Set();
    for (const heading of content.querySelectorAll('h2, h3')) {
      const base = heading.id
        || heading.textContent.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
        || 'section';
      let id = base;
      for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
      used.add(id);
      heading.id = id;

      const link = el('a', { className: 'share-anchor', href: `#${id}` });
      link.setAttribute('aria-label', `Copy link to “${heading.textContent}”`);
      link.addEventListener('click', (event) => {
        event.preventDefault();
        history.replaceState(null, '', `#${id}`);
        copy(`${url}#${id}`, 'Link to this section copied');
      });
      heading.append(link);
    }
    // The headings had no ids when the browser first looked for the one in the address.
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }

  function selectedQuote(content) {
    const selection = getSelection();
    if (!selection.rangeCount || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0);
    if (!content.contains(range.commonAncestorContainer)) return null;
    const text = selection.toString().replace(/\s+/g, ' ').trim();
    return text.length < 3 ? null : { text, range };
  }

  window.setupSharing = function ({ url, title, excerpt = '', content, mount }) {
    const post = { url, title, text: title };

    status = el('div', { className: 'share-status' });
    status.setAttribute('role', 'status');
    document.body.append(status);

    const buttons = [];
    if (navigator.share) {
      const share = el('button', { type: 'button', textContent: 'Share' });
      share.addEventListener('click', () => openSheet({ title, text: excerpt, url }));
      buttons.push(share);
    }
    const copyLink = el('button', { type: 'button', textContent: 'Copy link' });
    copyLink.addEventListener('click', () => copy(url, 'Link copied'));
    buttons.push(copyLink);

    mount.className = 'share';
    mount.replaceChildren(
      el('h2', { textContent: 'Know someone who would like this?' }),
      el('div', { className: 'share-main' }, buttons),
      el('ul', { className: 'share-sites' },
        Object.keys(SITES).map((name) => el('li', {}, [siteLink(name, post)]))),
    );

    addSectionLinks(content, url);
    if (isTouch) setupPill({ url, title, excerpt, content, mount });
    else setupQuoteBar({ url, title, content });
  };

  function setupPill({ url, title, excerpt, content, mount }) {
    const pill = el('button', { type: 'button', className: 'share-pill', textContent: 'Share' });
    pill.dataset.off = '';
    document.body.append(pill);

    let quote = null;
    let atEnd = false;
    const update = () => {
      const reading = content.getBoundingClientRect().top < 0 && !atEnd;
      pill.toggleAttribute('data-off', !quote && !reading);
      pill.textContent = quote ? 'Share quote' : 'Share';
    };

    addEventListener('scroll', update, { passive: true });
    new IntersectionObserver(([entry]) => {
      atEnd = entry.isIntersecting || entry.boundingClientRect.top < 0;
      update();
    }).observe(mount);

    document.addEventListener('selectionchange', () => {
      const next = selectedQuote(content);
      // Tapping the button clears the selection first, so hold on to the quote for a moment.
      if (next) quote = next.text;
      else setTimeout(() => { if (!selectedQuote(content)) { quote = null; update(); } }, 400);
      update();
    });

    pill.addEventListener('click', () => {
      const data = quote
        ? { title, text: `“${shorten(quote)}”`, url: quoteUrl(url, quote) }
        : { title, text: excerpt, url };
      if (navigator.share) openSheet(data);
      else copy(quote ? `${data.text}\n${data.url}` : url, quote ? 'Quote copied' : 'Link copied');
    });
  }

  function setupQuoteBar({ url, title, content }) {
    const bar = el('div', { className: 'share-quote', hidden: true });
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', 'Share this quote');
    document.body.append(bar);

    const show = () => {
      const quote = selectedQuote(content);
      if (!quote) { bar.hidden = true; return; }

      const link = quoteUrl(url, quote.text);
      const details = { url: link, title, text: `“${shorten(quote.text)}”` };
      const copyQuote = el('button', { type: 'button', textContent: 'Copy quote' });
      copyQuote.addEventListener('click', () => {
        copy(`“${quote.text}”\n${link}`, 'Quote and link copied');
        bar.hidden = true;
      });
      bar.replaceChildren(copyQuote, ...QUOTE_SITES.map((name) => siteLink(name, details)));
      bar.hidden = false;

      const box = quote.range.getBoundingClientRect();
      const page = document.documentElement.clientWidth;
      const left = Math.min(Math.max(8, box.left + box.width / 2 - bar.offsetWidth / 2), page - bar.offsetWidth - 8);
      const above = box.top - bar.offsetHeight - 8;
      const top = above > 8 ? above : box.bottom + 8;
      // Offsets are from the page, or from <body> when the site positions it.
      const origin = (bar.offsetParent === document.body && getComputedStyle(document.body).position !== 'static')
        ? document.body.getBoundingClientRect()
        : { left: -scrollX, top: -scrollY };
      bar.style.left = `${left - origin.left}px`;
      bar.style.top = `${top - origin.top}px`;
    };

    document.addEventListener('mouseup', (event) => { if (!bar.contains(event.target)) setTimeout(show); });
    document.addEventListener('keyup', (event) => {
      if (event.key === 'Escape') bar.hidden = true;
      else if (event.shiftKey || event.key === 'Shift') show();
    });
    document.addEventListener('selectionchange', () => { if (getSelection().isCollapsed) bar.hidden = true; });
  }
})();
