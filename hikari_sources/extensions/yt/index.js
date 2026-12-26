/* Hikari extension: AnimeYT. */
(function (g) {
  const abs = (base, path) => {
    if (/^https?:\/\//i.test(path)) return path;
    if (path.startsWith('//')) return 'https:' + path;
    return base.replace(/\/+$/, '') + '/' + path.replace(/^\/+/, '');
  };
  const image = node => node?.attr('data-src') ?? node?.attr('src') ?? null;
  const pathSlug = url => {
    const parts = url.split('/');
    return parts.length < 2 ? null : parts[parts.length - 2];
  };
  const episodeNumber = slug => slug.match(/(?:capitulo|cap)-(\d+)/)?.[1];
  const animeSlug = slug => slug.split(/-capitulo-|-cap-/)[0];
  const badgeNumber = card => (card.find('.aniyt-card-code')?.text ?? '')
    .replace('EP ', '').replace('Ep. ', '');

  async function get(url, base) {
    const response = await fetch(url, {
      headers: {
        Referer: base,
        'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
      }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
    return response.text();
  }

  function searchMap(html) {
    const doc = HikariDOM.parse(html);
    const cards = doc.findAll('.aniyt-anime-card');
    const ranking = cards.length ? [] : doc.findAll('.aniyt-ranking-list li a');
    if (ranking.length) {
      return ranking.flatMap(item => {
        const url = item.attr('href') ?? '';
        const id = pathSlug(url);
        if (id == null) return [];
        const poster = image(item.find('.aniyt-ranking-poster img'));
        const rating = (item.find('.aniyt-ranking-copy small')?.text ?? '')
          .split('·')[0].trim().split(' ')[0].replaceAll(',', '.');
        return [{id, title: item.find('.aniyt-ranking-copy strong')?.text ?? null,
          poster, banner: poster, animeInformationUrl: url, rating}];
      });
    }
    return cards.flatMap(card => {
      const url = (card.find('a.aniyt-anime-poster') ?? card.find('a'))?.attr('href') ?? '';
      const id = pathSlug(url);
      if (id == null) return [];
      const poster = image(card.find('img'));
      const type = card.find('.aniyt-anime-type')?.text.trim() ??
        (url.includes('/pelicula/') ? 'Película' : 'TV');
      return [{id, title: card.find('.aniyt-anime-body h3 a')?.text ?? null,
        poster, banner: poster, type: type.toLowerCase(), animeInformationUrl: url,
        rating: (card.find('.aniyt-card-score')?.text ?? '').trim()}];
    });
  }

  function recentMap(html) {
    return HikariDOM.parse(html).findAll('.aniyt-episode-card').flatMap(card => {
      const url = (card.find('a.aniyt-episode-media') ?? card.find('a'))?.attr('href') ?? '';
      const slug = pathSlug(url);
      if (slug == null || url.includes('linktr.ee')) return [];
      const title = (card.find('.aniyt-episode-body h3 a') ??
        card.find('.eggtitle') ?? card.find('.eggtitle2'))?.text.trim().split('Cap')[0] ?? null;
      const quality = (card.find('.aniyt-anime-type') ?? card.find('.eggtype') ??
        card.find('.typez'))?.text.trim() ?? '';
      const isTv = quality === 'TV' || quality === '' ||
        slug.includes('-capitulo-') || slug.includes('-cap-');
      return [{anime: title, episode: episodeNumber(slug) ?? badgeNumber(card),
        id: url, idOffNumber: isTv ? animeSlug(slug) : slug,
        imagePreview: image(card.find('img')), sourceName: 'animeYT', url, quality}];
    });
  }

  function detailsMap(id, html, url) {
    const doc = HikariDOM.parse(html);
    const title = doc.find('.aniyt-detail-copy h1')?.text ?? null;
    const status = doc.find('.aniyt-detail-badges span')?.text.trim() ?? '';
    const backdrop = image(doc.find('.aniyt-detail-backdrop img'));
    const posterImage = image(doc.find('.aniyt-detail-poster img'));
    const banner = backdrop ?? posterImage;
    const poster = posterImage ?? backdrop;
    const synopsisNode = doc.find('.aniyt-detail-synopsis');
    const synopsis = (synopsisNode?.find('p') ?? synopsisNode)?.text ?? null;
    const meta = doc.find('.aniyt-meta-list');
    const genreGroup = meta?.findAll('div').find(div => div.find('dt')?.text.trim() === 'Géneros');
    const genres = genreGroup?.findAll('a').map(a => a.text.trim()) ?? [];
    const grid = doc.find('.aniyt-episode-grid--library');
    const cards = grid?.findAll('.aniyt-episode-card') ?? [];
    let episodes = cards.flatMap(card => {
      const href = (card.find('a.aniyt-episode-media') ?? card.find('a'))?.attr('href') ?? '';
      const slug = pathSlug(href);
      if (slug == null) return [];
      return [{anime: title, episode: episodeNumber(slug) ?? badgeNumber(card),
        id: href, idOffNumber: animeSlug(slug), imagePreview: banner,
        sourceName: 'animeYT', url: href}];
    });
    if (!episodes.length) {
      episodes = (doc.find('.eplister')?.findAll('li') ?? []).flatMap(item => {
        const href = item.find('a')?.attr('href') ?? '';
        const slug = pathSlug(href);
        if (slug == null) return [];
        return [{anime: title, episode: item.find('.epl-num')?.text.split(' ')[0] ?? '',
          id: href, idOffNumber: slug, imagePreview: banner,
          sourceName: 'animeYT', url: href}];
      });
    }
    return {id, title, poster, banner, synopsis,
      rating: doc.find('[data-rating-average]')?.text ?? null,
      likes: doc.find('[data-count-like]')?.text ?? '0',
      followers: doc.find('[data-count-list]')?.text ?? '0',
      debut: status, type: url?.includes('/pelicula/') ? 'movie' : 'tv',
      airing: status.toLowerCase().includes('emisi'), nextEpisode: null,
      relatedAnime: [], genres, episodes: episodes.reverse(), sourceName: 'animeYT'};
  }

  g.HikariSources = g.HikariSources || {};
  g.HikariSources.yt = {
    id: 'animeYT',
    name: 'Anime YT',
    async search(query, page, baseUrl) {
      return searchMap(await get(abs(baseUrl, `/?s=${encodeURIComponent(query)}`), baseUrl));
    },
    async recent(baseUrl) {
      return recentMap(await get(baseUrl, baseUrl));
    },
    async explore(baseUrl, path = '/tv/') {
      return searchMap(await get(abs(baseUrl, path), baseUrl));
    },
    async details(id, baseUrl, url) {
      if (id.includes('capitulo') || url?.includes('capitulo')) {
        throw new Error('AnimeYT legacy episode IDs require the Dart resolver');
      }
      const target = url || abs(baseUrl, `/tv/${id}`);
      return detailsMap(id, await get(target, baseUrl), target);
    },
    async servers() {
      throw new Error('AnimeYT player resolution requires Dart');
    },
    mapSearchFromHtml: searchMap,
    mapExploreFromHtml: searchMap,
    mapRecentFromHtml: recentMap,
    mapDetailsFromHtml(id, html, baseUrl, url) {
      return detailsMap(id, html, url);
    }
  };
})(globalThis);
