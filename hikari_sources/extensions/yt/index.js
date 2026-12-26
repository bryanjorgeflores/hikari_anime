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
  const isChallenge = body =>
    /<title>\s*just a moment|id=["']challenge-form["']/i.test(body);

  class NativeTransportRequired extends Error {}

  function network(base, {nativeOnly = false, restartOnFailure = false} = {}) {
    return async function get(url) {
      let failure;
      if (!nativeOnly) {
        try {
          const response = await fetch(url, {
            headers: {
              Referer: base,
              'User-Agent': 'Mozilla/5.0 (Linux; Android 10) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
            }
          });
          if (!response.ok) throw new Error(`HTTP ${response.status} ${url}`);
          const body = await response.text();
          if (isChallenge(body)) {
            throw new Error(`Challenge response from ${url}`);
          }
          return body;
        } catch (error) {
          failure = error;
        }
      }
      if (!globalThis.HikariNative?.get) {
        throw failure ?? new Error(`Native transport unavailable for ${url}`);
      }
      if (restartOnFailure && !nativeOnly) {
        throw new NativeTransportRequired(String(failure));
      }
      const body = await globalThis.HikariNative.get(url, base);
      if (isChallenge(body)) {
        throw new Error(`Native transport received a challenge from ${url}`);
      }
      nativeOnly = true;
      return body;
    };
  }

  function decodeBase64(value) {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const clean = value.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean) || clean.length % 4 === 1) {
      throw new Error('Invalid base64');
    }
    let bits = 0, count = 0, bytes = '';
    for (const char of clean.replace(/=+$/, '')) {
      bits = (bits << 6) | alphabet.indexOf(char);
      count += 6;
      if (count >= 8) {
        count -= 8;
        bytes += '%' + ((bits >> count) & 255).toString(16).padStart(2, '0');
      }
    }
    return decodeURIComponent(bytes);
  }

  const https = value => value.startsWith('/') ? 'https:' + value : value.trim();

  function videoTabs(html) {
    const script = HikariDOM.parse(html).findAll('script')
      .find(node => node.innerHTML.includes('videoTabs'));
    const match = script?.innerHTML.match(/videoTabs\s*=\s*(\[[^\]]*\])/);
    if (!match) return [];
    try {
      return JSON.parse(match[1]).map(item => ({
        url: https(String(item.url ?? '')), title: String(item.tab_name ?? '')
      }));
    } catch (error) {
      throw new Error(`Invalid Mytsumi videoTabs: ${error}`);
    }
  }

  async function resolveMytsumi(url, get) {
    const html = await get(url);
    const doc = HikariDOM.parse(html);
    const runtimeUrl = doc.find('.mytsumi-intro-play')?.attr('href');
    if (runtimeUrl?.includes('container.php')) {
      const runtimeDoc = HikariDOM.parse(await get(runtimeUrl.replaceAll('&amp;', '&')));
      const tabs = runtimeDoc.findAll('.mytsumi-tab').flatMap(tab => {
        const player = tab.attr('data-player-url'), title = tab.attr('data-player-label');
        return player && title ? [{url: https(player), title}] : [];
      });
      if (tabs.length) return tabs;
    }
    const languages = doc.findAll('a').filter(link =>
      (link.attr('href') ?? '').includes('contenedor.php') && link.text.trim());
    if (languages.length) {
      const videos = [];
      for (const link of languages) {
        const prefix = link.text.toLowerCase().includes('lat') ? 'Lat' : 'Sub';
        for (const tab of videoTabs(await get(link.attr('href')))) {
          videos.push({url: tab.url, title: `${prefix} - ${tab.title}`});
        }
      }
      return videos;
    }
    const match = html.match(/azakuEncodedURL\s*=\s*"([^"]+)"/);
    if (!match) return [];
    return videoTabs(await get(decodeBase64(match[1])));
  }

  async function serversMap(html, get) {
    const doc = HikariDOM.parse(html);
    const iframes = doc.findAll('iframe')
      .map(node => node.attr('data-src') ?? node.attr('src'))
      .filter(src => src != null);
    const videos = [];
    for (const src of iframes.filter(src => src.includes('mytsumi'))) {
      videos.push(...await resolveMytsumi(src.replaceAll('&amp ', '')
        .replaceAll('\n', '').replaceAll('&amp;', ''), get));
    }
    for (const option of doc.find('.mirror')?.findAll('option') ?? []) {
      let iframe;
      try {
        iframe = HikariDOM.parse(decodeBase64(option.attr('value') ?? '')).find('iframe');
      } catch (error) {
        continue;
      }
      const url = iframe?.attr('src') ?? iframe?.attr('data-src') ?? '';
      const title = option.text.trim();
      if (https(url).includes('mytsumi')) {
        videos.push(...await resolveMytsumi(https(url), get));
      } else if (title && url) {
        videos.push({url: https(url), title});
      }
    }
    if (!videos.length) {
      for (const src of iframes.map(value => value.trim()).filter(Boolean)) {
        const url = https(src.replaceAll('&amp;', '&'));
        if (url.includes('mytsumi')) {
          videos.push(...await resolveMytsumi(url, get));
        } else {
          const host = url.match(/^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i)?.[1] ?? '';
          videos.push({url, title: host ? host.replace(/^www\./, '').split('.')[0] : 'Server'});
        }
      }
    }
    const navigation = doc.findAll('.aniyt-watch-nav a');
    const previous = navigation.find(link => link.attr('aria-label') === 'Anterior');
    const next = navigation.find(link => link.attr('aria-label') === 'Siguiente');
    const seen = new Map();
    return videos.filter(video => {
      if (seen.has(video.url)) {
        if (seen.get(video.url) !== video.title) {
          throw new Error('Duplicate AnimeYT URL with different titles requires Dart ordering');
        }
        return false;
      }
      seen.set(video.url, video.title);
      return true;
    }).map(video => ({
      server: video.title, title: video.title, code: video.url, url: video.url,
      hasPreviousEpisode: !!previous, hasNextEpisode: !!next,
      previousEpisodeUrl: previous?.attr('href') ?? null,
      nextEpisodeUrl: next?.attr('href') ?? null
    }));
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
      return searchMap(await network(baseUrl)(abs(baseUrl, `/?s=${encodeURIComponent(query)}`)));
    },
    async recent(baseUrl) {
      return recentMap(await network(baseUrl)(baseUrl));
    },
    async explore(baseUrl, path = '/tv/') {
      return searchMap(await network(baseUrl)(abs(baseUrl, path)));
    },
    async details(id, baseUrl, url) {
      if (id.includes('capitulo') || url?.includes('capitulo')) {
        throw new Error('AnimeYT legacy episode IDs require the Dart resolver');
      }
      const target = url || abs(baseUrl, `/tv/${id}`);
      return detailsMap(id, await network(baseUrl)(target), target);
    },
    async servers(episodeUrl, baseUrl) {
      if (!/\/\d+\/anime\/[^/?#]+/.test(episodeUrl)) return [];
      const target = /^https?:\/\//i.test(episodeUrl)
        ? episodeUrl : abs(baseUrl, episodeUrl.startsWith('/') ? episodeUrl : `/anime/${episodeUrl}`);
      const resolve = async get => serversMap(await get(target), get);
      try {
        return await resolve(network(baseUrl, {restartOnFailure: true}));
      } catch (error) {
        if (!(error instanceof NativeTransportRequired)) throw error;
        return resolve(network(baseUrl, {nativeOnly: true}));
      }
    },
    mapSearchFromHtml: searchMap,
    mapExploreFromHtml: searchMap,
    mapRecentFromHtml: recentMap,
    mapDetailsFromHtml(id, html, baseUrl, url) {
      return detailsMap(id, html, url);
    }
  };
})(globalThis);
