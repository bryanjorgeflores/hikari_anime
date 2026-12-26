/* Hikari extension: TioAnime. */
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
      return {anime: card.find('.title')?.text ?? null, episode: episodeNumber(href ?? ''),
        id, idOffNumber: id == null ? '' : animeId(id),
        imagePreview: `${base}${card.find('img')?.attr('src') ?? 'null'}`,
        sourceName: 'animeTio', url: `${base}${href ?? 'null'}`};
    });
  }

  function searchMap(html, base) {
    const doc = HikariDOM.parse(html);
    return (doc.find('.animes')?.findAll('.anime') ?? []).map(card => {
      const poster = `${base}${card.find('img')?.attr('src') ?? 'null'}`;
      return {id: card.find('a')?.attr('href') ?? null,
        title: plain(card.find('.title')?.text ?? null), poster, banner: poster, type: 'tv'};
    });
  }

  function detailsMap(id, html, base) {
    const doc = HikariDOM.parse(html);
    const title = plain(doc.find('.title')?.text ?? null);
    const poster = `${base}${doc.find('.thumb img')?.attr('src') ?? 'null'}`;
    const genres = doc.find('.genres')?.findAll('a.btn').map(item => item.text) ?? [];
    const relatedAnime = doc.findAll('.w-history article').map(item => ({
      id: item.find('.thumb a')?.attr('href') ?? null,
      title: item.find('.title')?.text ?? null,
      relation: `${item.find('.anime-type-peli')?.text ?? 'null'} ${item.find('.year')?.text ?? 'null'}`,
      image: `${base}${item.find('.thumb img')?.attr('src') ?? 'null'}`
    }));
    const episodes = [];
    for (const script of doc.findAll('script')) {
      const infoJson = HikariDOM.jsonArrayAfter(script.innerHTML, 'var anime_info = ');
      const episodesJson = HikariDOM.jsonArrayAfter(script.innerHTML, 'var episodes = ');
      if (infoJson == null || episodesJson == null) continue;
      const slug = JSON.parse(infoJson)[1];
      for (const number of JSON.parse(episodesJson)) {
        episodes.push({anime: title, episode: String(number), id: `${slug}-${number}`,
          idOffNumber: slug, imagePreview: poster, sourceName: 'animeTio',
          url: `${base}/ver/${slug}-${number}`});
      }
    }
    return {id, title, poster, banner: poster, synopsis: doc.find('.sinopsis')?.text ?? null,
      rating: null, likes: '120', followers: '148', debut: '',
      type: doc.find('.anime-type-peli')?.text ?? null, airing: false,
      nextEpisode: null, relatedAnime, genres, episodes: episodes.reverse(), sourceName: 'animeTio'};
  }

  function serversMap(html, base) {
    const doc = HikariDOM.parse(html);
    let videos = [];
    for (const script of doc.findAll('script')) {
      const raw = HikariDOM.jsonArrayAfter(script.innerHTML, 'var videos = ');
      if (raw != null) videos = JSON.parse(raw);
    }
    const nav = doc.findAll('.episodes-nav .btn-primary');
    const previous = nav[0];
    const next = nav[nav.length - 1];
    const previousHref = previous?.find('a')?.attr('href');
    const nextHref = next?.find('a')?.attr('href');
    return videos.map(video => ({
      server: video[0], title: video[0], code: video[1], url: video[1],
      hasPreviousEpisode: !!previous && !previous.outerHTML.toLowerCase().includes('visibility'),
      hasNextEpisode: !!next && !next.outerHTML.toLowerCase().includes('visibility'),
      previousEpisodeUrl: previousHref == null ? null : `${base}${previousHref}`,
      nextEpisodeUrl: nextHref == null ? null : `${base}${nextHref}`
    }));
  }

  g.HikariSources = g.HikariSources || {};
  g.HikariSources.tio = {
    id: 'animeTio', name: 'TioAnime',
    async search(query, page, base) {
      return searchMap(await get(abs(base, `/directorio?q=${encodeURIComponent(query)}`), base), base);
    },
    async recent(base) { return recentMap(await get(base, base), base); },
    async explore(base, path = '/directorio?status=1') {
      return searchMap(await get(abs(base, path), base), base);
    },
    async details() {
      throw new Error('TioAnime details require the Dart provider to bypass cache');
    },
    async servers(episodeUrl, base) {
      const target = /^https?:\/\//i.test(episodeUrl) || episodeUrl.startsWith('/')
        ? abs(base, episodeUrl) : abs(base, `/ver/${episodeUrl}`);
      return serversMap(await get(target, base), base);
    },
    mapSearchFromHtml: searchMap,
    mapExploreFromHtml: searchMap,
    mapRecentFromHtml: recentMap,
    mapDetailsFromHtml: detailsMap
  };
})(globalThis);
