/* Hikari extension: TioHentai. */
(function (g) {
  const abs = (base, path) => {
    if (/^https?:\/\//i.test(path)) return path;
    if (path.startsWith('//')) return 'https:' + path;
    return base.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '');
  };
  const plain = value => value == null ? null : value
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  const episodeId = href => (href ?? '').match(/ver\/([^/]+)\/?$/)?.[1] ?? null;
  const animeId = id => {
    const match = id.match(/-(?:episodio|ep|capitulo|cap)-?\d+/) ?? id.match(/-\d+$/);
    return match ? id.slice(0, match.index) : id;
  };
  const episodeNumber = href => href.match(/(?:capitulo|cap|episodio|ep)-(\d+)/)?.[1] ??
    href.match(/-(\d+)$/)?.[1] ?? href;

  async function get(url, base) {
    const response = await fetch(url, {
      headers: {Referer: base,
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'}
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
    return response.text();
  }

  function recentMap(html, base) {
    const doc = HikariDOM.parse(html);
    return (doc.find('.episodes')?.findAll('.episode') ?? []).map(card => {
      const href = card.find('a')?.attr('href');
      const id = episodeId(href);
      return {anime: (card.find('.title')?.text ?? '').replace(/\s+\d+$/, ''),
        episode: episodeNumber(href ?? ''), id, idOffNumber: id == null ? '' : animeId(id),
        imagePreview: `${base}${card.find('img')?.attr('src') ?? 'null'}`,
        sourceName: 'animeHTio'};
    });
  }

  function searchMap(html, base) {
    const doc = HikariDOM.parse(html);
    return (doc.find('.animes')?.findAll('.anime') ?? []).map(card => {
      const poster = `${base}${card.find('img')?.attr('src') ?? 'null'}`;
      return {id: card.find('a')?.attr('href') ?? null,
        title: plain(card.find('.title')?.text ?? null), poster, banner: poster, type: 'H'};
    });
  }

  function detailsMap(id, html, base) {
    const doc = HikariDOM.parse(html);
    const title = plain(doc.find('.title')?.text ?? null);
    const poster = `${base}${doc.find('.thumb img')?.attr('src') ?? 'null'}`;
    const genres = doc.find('.genres')?.findAll('.btn').map(item => item.text) ?? [];
    const episodes = [];
    for (const script of doc.findAll('script')) {
      const infoJson = HikariDOM.jsonArrayAfter(script.innerHTML, 'var anime_info = ');
      const episodesJson = HikariDOM.jsonArrayAfter(script.innerHTML, 'var episodes = ');
      if (infoJson == null || episodesJson == null) continue;
      const slug = JSON.parse(infoJson)[1];
      for (const number of JSON.parse(episodesJson)) {
        episodes.push({anime: title, episode: String(number), id: `${slug}-${number}`,
          idOffNumber: slug, imagePreview: poster, sourceName: 'animeHTio'});
      }
    }
    return {id, title, poster, banner: poster, synopsis: doc.find('.original-title')?.text ?? null,
      rating: null, likes: '120', followers: '148', debut: '', type: 'H', airing: false,
      nextEpisode: null, relatedAnime: [], genres, episodes: episodes.reverse(), sourceName: 'animeHTio'};
  }

  function serversMap(html) {
    const doc = HikariDOM.parse(html);
    let videos = [];
    for (const script of doc.findAll('script')) {
      const raw = HikariDOM.jsonArrayAfter(script.innerHTML, 'var videos = ');
      if (raw != null) videos = JSON.parse(raw);
    }
    const nav = doc.findAll('.episodes-nav .btn-primary');
    const previous = nav[0];
    const next = nav[nav.length - 1];
    return videos.map(video => ({
      server: video[0], title: video[0], code: video[1], url: video[1],
      hasPreviousEpisode: !!previous && !previous.outerHTML.toLowerCase().includes('visibility'),
      hasNextEpisode: !!next && !next.outerHTML.toLowerCase().includes('visibility')
    }));
  }

  function unsupportedExplore() {
    throw new Error('TioHentai exploration requires the Dart implementation');
  }

  g.HikariSources = g.HikariSources || {};
  g.HikariSources.htio = {
    id: 'animeHTio', name: 'TioHentai',
    async search(query, page, base) {
      return searchMap(await get(abs(base, `/directorio?q=${encodeURIComponent(query)}`), base), base);
    },
    async recent(base) { return recentMap(await get(base, base), base); },
    async explore() { return unsupportedExplore(); },
    async details(id, base, url) {
      return detailsMap(id, await get(url || abs(base, id), base), base);
    },
    async servers(episodeUrl, base) {
      const target = /^https?:\/\//i.test(episodeUrl) || episodeUrl.startsWith('/')
        ? abs(base, episodeUrl) : abs(base, `/ver/${episodeUrl}`);
      return serversMap(await get(target, base));
    },
    mapSearchFromHtml: searchMap,
    mapExploreFromHtml: unsupportedExplore,
    mapRecentFromHtml: recentMap,
    mapDetailsFromHtml: detailsMap
  };
})(globalThis);
