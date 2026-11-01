
/* RailAtlas V0.5 单文件离线版：hash 路由，数据与样式内联 */
(function () {
  'use strict';

  var RA = window.RA || { series: [], models: [], specDefs: [], categories: [], countries: [], manufacturers: [], operators: [] };
  var app = document.getElementById('app');
  var root = document.documentElement;

  var TYPE_GROUPS = [
    { v: 'emu', n: '动车组', cats: ['high-speed-emu', 'conventional-emu', 'power-concentrated-emu'] },
    { v: 'loco', n: '机车', cats: ['electric-locomotive', 'diesel-locomotive', 'steam-locomotive'] },
    { v: 'coach', n: '客车', cats: ['passenger-coach'] },
    { v: 'wagon', n: '货车', cats: ['freight-wagon'] },
    { v: 'other', n: '其他', cats: ['metro', 'light-rail', 'maglev', 'engineering'] },
  ];
  var SPEED_GROUPS = [
    { v: 'under-120', n: '低于 120 km/h', min: 0, max: 120 },
    { v: '120-159', n: '120–159 km/h', min: 120, max: 160 },
    { v: '160-199', n: '160–199 km/h', min: 160, max: 200 },
    { v: '200-249', n: '200–249 km/h', min: 200, max: 250 },
    { v: '250-299', n: '250–299 km/h', min: 250, max: 300 },
    { v: '300-plus', n: '300 km/h 及以上', min: 300, max: Infinity },
    { v: 'unknown', n: '暂无速度数据' },
  ];
  var GROUP_NAMES = {
    basic: '基础参数',
    dimension: '外形与机械参数',
    performance: '动力与性能参数',
    electrical: '电气与控制系统',
    passenger: '客运参数',
    freight: '货运参数',
  };
  var GROUP_ORDER = ['basic', 'dimension', 'performance', 'electrical', 'passenger', 'freight'];
  var MEDIA_LABELS = { exterior: '外观', interior: '内部', cab: '驾驶室', detail: '机械细节', livery: '不同涂装', history: '历史照片', drawing: '技术图纸' };
  var STATUS = { in_service: '运营中', limited: '少量运用', under_development: '研制中', retired: '已退役', preserved: '静态保存' };

  var modelBySlug = {};
  var seriesBySlug = {};
  RA.models.forEach(function (m) { modelBySlug[m.s] = m; });
  RA.series.forEach(function (s) { seriesBySlug[s.s] = s; });
  var countryName = {};
  RA.countries.forEach(function (c) { countryName[c.c] = c.n; });
  var categoryName = {};
  RA.categories.forEach(function (c) { categoryName[c.s] = c.n; });
  var mfrName = {};
  RA.manufacturers.forEach(function (m) { mfrName[m.s] = m.n; });
  var operatorName = {};
  RA.operators.forEach(function (o) { operatorName[o.s] = o.n; });

  // A browse family is a projection; authoritative model/page IDs stay unchanged.
  // Keep AF/BF and the CRH380 technical branches separate from broad brands.
  function smallFamilyCode(m) {
    if (m.browseFamily) return m.browseFamily;
    if (!(m.ct || []).some(function (c) { return c[0] === 'CN'; })) return null;
    var code = String(m.c).toUpperCase();
    var match = code.match(/^(CR400[AB]F|CR300[AB]F|CRH380[ABCD]|CRH[12356]|SS[0-9]+|HXD[0-9]+|DF4[BD]|DF7|DF8B|DF11G?|HXN[0-9]+B?)(?=[^0-9]|$)/);
    return match ? match[1] : null;
  }
  function buildBrowseFamilies(models, pages) {
    var groups = {}, result = [], byModel = {}, original = {};
    pages.forEach(function (page) { original[page.s] = page; });
    models.forEach(function (m) {
      var key = smallFamilyCode(m) || m.s;
      if (!groups[key]) groups[key] = [];
      groups[key].push(m);
    });
    Object.keys(groups).forEach(function (key) {
      var members = groups[key].slice().sort(function (a, b) {
        return (a.c === key ? -1 : b.c === key ? 1 : a.c.localeCompare(b.c, undefined, { numeric: true }));
      });
      var first = members.find(function (m) { return m.browseFamilyDefault; }) || members[0], page = original[first.sr];
      if (!page) return;
      var family = Object.assign({}, page, {
        ms: members.map(function (m) { return m.s; }),
        n: members.length > 1 ? first.browseFamilyName || key + ' 系列' : page.n,
        hi: members.length > 1 ? '' : page.hi,
        sm: members.length > 1 ? '' : page.sm,
        ft: members.some(function (m) { return original[m.sr] && original[m.sr].ft; })
      });
      result.push(family);
      members.forEach(function (m) { byModel[m.sr] = family; });
    });
    return { series: result, byModel: byModel };
  }
  var browse = buildBrowseFamilies(RA.models, RA.series);

  // Keep display names separate from relationship IDs in the original dataset.
  function variantsOf(s) {
    return s.ms.map(function (id) { return modelBySlug[id]; }).filter(Boolean);
  }
  function seriesCountries(s) {
    return Array.from(new Set(variantsOf(s).flatMap(function (m) {
      return (m.ct || []).map(function (c) { return c[0]; });
    })));
  }
  function seriesTypes(s) {
    return Array.from(new Set(variantsOf(s).map(function (m) { return groupOf(m.cat).v; })));
  }
  function speedGroupOf(m) {
    var value = m.sp && m.sp.speed_operating;
    var speed = value && value[0];
    if (typeof speed !== 'number' || !Number.isFinite(speed) || speed <= 0) return 'unknown';
    return SPEED_GROUPS.find(function (group) { return speed >= group.min && speed < group.max; }).v;
  }
  function operatorId(name) {
    var op = RA.operators.find(function (o) { return o.s === name || o.n === name; });
    return op ? op.s : name;
  }
  function seriesId(id) {
    return seriesBySlug[id] ? id : modelBySlug[id] ? modelBySlug[id].sr : null;
  }
  function resolveSeriesTarget(slug, variant) {
    var legacy = (RA.legacySeries || {})[slug] || [];
    var model = modelBySlug[variant];
    if (model && (model.sr === slug || legacy.includes(model.sr))) return model.sr;
    return seriesBySlug[slug] ? slug : legacy[0] || slug;
  }
  function migrateFavoriteEntries(list) {
    return list.flatMap(function (item, i) {
      var id = typeof item === 'string' ? item : item && item.id;
      var time = Number(item && item.addedAt) || i + 1;
      var legacy = (RA.legacySeries || {})[id];
      var ids = typeof item === 'string' && modelBySlug[id] ? [modelBySlug[id].sr] : legacy || [id];
      return ids.map(function (entry) { return { id: entry, addedAt: time }; });
    });
  }
  function favorites() {
    var seen = {};
    var list = hasStoredList(FAV) ? readList(FAV) : migrateFavoriteEntries(readList('railatlas-favorites'));
    return list.map(function (item, i) {
      var id = seriesId(typeof item === 'string' ? item : item && item.id);
      return { id: id, addedAt: Number(item && item.addedAt) || i + 1 };
    }).sort(function (a, b) { return b.addedAt - a.addedAt; }).filter(function (item) {
      if (!item.id || seen[item.id]) return false;
      seen[item.id] = true;
      return true;
    }).sort(function (a, b) { return b.addedAt - a.addedAt; });
  }
  function comparisons() {
    return Array.from(new Set(readList(CMP).filter(function (id) {
      return typeof id === 'string' && modelBySlug[id];
    }))).slice(0, 3);
  }
  function normalize(value) {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/[\u0300-\u036f]/g, '').trim();
  }
  function compact(value) {
    return normalize(value).replace(/[\s\-_/·（）()]+/g, '');
  }
  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 99;
    var row = Array.from({ length: b.length + 1 }, function (_, i) { return i; });
    for (var i = 1; i <= a.length; i++) {
      var next = [i];
      for (var j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  function searchModels(query) {
    var needle = compact(query);
    if (!needle) return [];
    var terms = normalize(query).split(/\s+/).filter(Boolean).map(compact);
    return RA.models.map(function (m) {
      var s = seriesBySlug[m.sr];
      var primary = [m.c, m.n, m.s].map(compact);
      var alternate = [m.e].concat(m.al || [], s ? [s.n, s.e].concat(s.familyNames || []) : []).map(compact).filter(Boolean);
      var entities = (m.mf || []).flatMap(function (x) {
        var entity = RA.manufacturers.find(function (v) { return v.s === x[0]; });
        return [x[1], x[2], entity && entity.a, entity && entity.n];
      }).concat((m.op || []).flatMap(function (x) { return [x[0], operatorId(x[0]).replace(/-/g, ' ')]; })).map(compact).filter(Boolean);
      var related = [m.sm].concat((m.rel || []).flatMap(function (id) {
        var entity = modelBySlug[id] || seriesBySlug[id];
        return entity ? [entity.c, entity.n, entity.e] : [];
      })).map(compact).filter(Boolean);
      var score = 99, reason = '';
      if (primary.includes(needle)) { score = 0; reason = '型号 / 正式名称'; }
      else if (primary.some(function (v) { return v.startsWith(needle); })) { score = 1; reason = '型号匹配'; }
      else if (primary.some(function (v) { return v.includes(needle); })) { score = 2; reason = '名称匹配'; }
      else if (alternate.some(function (v) { return v.includes(needle); })) { score = 3; reason = '车型 / 别名'; }
      else if (entities.some(function (v) { return v.includes(needle); })) { score = 4; reason = '制造商 / 运营商'; }
      else if (terms.length > 1 && terms.every(function (term) { return primary.concat(alternate, entities).some(function (v) { return v.includes(term); }); })) { score = 5; reason = '组合匹配'; }
      else if (needle.length >= 4 && primary.concat(alternate).some(function (v) {
        return editDistance(needle, v) <= (needle.length >= 7 ? 2 : 1);
      })) { score = 6; reason = '近似拼写'; }
      else if (related.some(function (v) { return v.includes(needle); })) { score = 7; reason = '关联资料'; }
      return { m: m, score: score, reason: reason };
    }).filter(function (x) { return x.score < 99; }).sort(function (a, b) {
      return a.score - b.score || a.m.c.localeCompare(b.m.c);
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function groupOf(cat) {
    var category = RA.categories.find(function (c) { return c.s === cat || c.n === cat; });
    if (category) cat = category.s;
    for (var i = 0; i < TYPE_GROUPS.length; i++) if (TYPE_GROUPS[i].cats.indexOf(cat) !== -1) return TYPE_GROUPS[i];
    return { v: 'other', n: '其他' };
  }
  function fmt(n) {
    return typeof n === 'number' ? n.toLocaleString('zh-CN') : String(n == null ? '' : n);
  }
  // Presentation only: keep raw values, provenance and quality metadata intact.
  function parameterDisplayText(value) {
    var text = String(value);
    if (/^原文未列[；;]/.test(text)) return '';
    if (/^⚠/.test(text)) {
      var quotations = Array.from(text.matchAll(/「([^」]+)」/g)).map(function (m) {
        return m[1].replace(/^(?:编组定员|定员为?|牵引功率)\s*/, '').replace(/千瓦/g, 'kW');
      });
      if (quotations.length) return Array.from(new Set(quotations)).join(' / ');
    }
    var annotation = /来源|清单|待核|估算|推算|推测|存疑|冲突|未找到|未列|未单列|未明示|未确认|原文|信息框|正文|二手资料|一手|惯例|同系|参考|百度|豆瓣|文库|微信|维基|wiki|制造商产品页|技术特点章|概览表|与\s*\S+\s*同/i;
    // Recover the value from prose that explained how an approximation was obtained.
    text = text.replace(/^未找到具体原文[（(]基于.*?平台(?:应为|为)?([^）)]+)[）)]/, '$1');
    text = text.replace(/^.*?推算约\s*([\d,.]+\s*(?:t|kW|MW))/, '约 $1');
    text = text.replace(/^(约\s*[\d,.]+\s*t)\s*为按.*$/, '$1');
    text = text.replace(/^(?:与\s*\S+\s*同平台|同动力平台推算约)\s*([\d,.]+\s*(?:MW|kW))\s*级(?:推算)?/, '约 $1');
    text = text.replace(/^同平台\s*\S+\s*为\s*([\d ]+\s*kW).*$/, '约 $1');
    text = text.replace(/^(?:维基原文未列；另有二手资料称|维基未列；二手资料称)/, '');
    text = text.replace(/^未找到具体[（(]常见记\s*([^）)]+)[）)]/, '$1');
    // Strip source-only parentheses; preserve configuration, dates and physical scope.
    function cleanNote(inner, whole) {
      if (!annotation.test(inner)) return whole;
      var cut = inner.search(/(?:来源\s*[:：]|[,，;；]\s*(?:来源|推算|推测|属推算|非一手|存疑|精确值|具体|维基|未列|未找到|按本系列)|信息框|原文称|EN\s*\/\s*IT\s*Wiki|[A-Z]{2}\s*Wiki)/i);
      var kept = cut >= 0 ? inner.slice(0, cut).trim() : '';
      return kept && !annotation.test(kept) ? '（' + kept + '）' : '';
    }
    var cleaned = '', start = 0;
    while (start < text.length) {
      var open = text.slice(start).search(/[（(]/);
      if (open < 0) { cleaned += text.slice(start); break; }
      open += start;
      cleaned += text.slice(start, open);
      var depth = 1, end = open + 1;
      for (; end < text.length && depth; end++) {
        if (/[（(]/.test(text[end])) depth++;
        else if (/[）)]/.test(text[end])) depth--;
      }
      if (depth) { cleaned += text.slice(open); break; }
      cleaned += cleanNote(text.slice(open + 1, end - 1), text.slice(open, end));
      start = end;
    }
    text = cleaned;
    text = text.replace(/【[^】]*(?:来源|冲突|概览|待核|注：)[^】]*】/g, '');
    text = text.replace(/[,，;；]\s*(?:非直接来源|非一手来源|本文不列.*|未列入|未找到.*|全列电机数量维基.*).*$/g, '');
    text = text.replace(/(?:[,，;；]\s*)?(?:清单值|资料有冲突|待核实|待核验|估算|属推算|推算|推测|按本系列惯例|惯例)/g, '');
    text = text.split(/[；;]/).filter(function (clause) {
      return !/未找到|清单另记|未列入|不列总数|是否含站立待核/.test(clause);
    }).join('；');
    text = text.replace(/^(?:常见|同左)\s*/, '').replace(/\s*级\s*$/, '');
    text = text.replace(/^[，,；;：:\s]+|[，,；;：:\s]+$/g, '');
    return text;
  }
  function specText(m, key, unit) {
    var v = m.sp && m.sp[key];
    if (!v || v[0] == null || v[0] === '') return null;
    var text = typeof v[0] === 'number' ? fmt(v[0]) : parameterDisplayText(v[0]);
    if (!text || /^(?:[-—–]+|未知|不适用|未提供|暂无(?:数据)?|N\/A)$/i.test(text.trim())) return null;
    var hasUnit = typeof v[0] === 'string' && /(?:\b(?:mm|km\/h|kW|MW|kN|t|m)\b|人|座|铺|m\/s)/.test(text);
    return { text: text, unit: hasUnit ? '' : unit || '' };
  }
  function templateOf(cat) {
    if (cat === 'electric-locomotive') return 'loco_electric';
    if (cat === 'diesel-locomotive') return 'loco_diesel';
    if (cat === 'steam-locomotive') return 'loco_steam';
    if (cat === 'passenger-coach') return 'coach';
    if (cat === 'freight-wagon') return 'wagon';
    return 'emu';
  }
  var memoryLists = {};
  function hasStoredList(key) {
    if (Object.prototype.hasOwnProperty.call(memoryLists, key)) return true;
    try { return localStorage.getItem(key) !== null; } catch (e) { return false; }
  }
  function readList(key) {
    if (Object.prototype.hasOwnProperty.call(memoryLists, key)) return memoryLists[key];
    try {
      var v = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return memoryLists[key] || []; }
  }
  function writeList(key, list) {
    memoryLists[key] = list;
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* file:// 下可能被禁用 */ }
  }
  var FAV = 'railatlas-favorites-v2';
  var CMP = 'railatlas-compare';

  function icon(name) {
    var paths = {
      arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
      train: '<rect x="6" y="3" width="12" height="16" rx="5"/><path d="M9 3v7h6V3M8 22l2-3m6 3-2-3M6 12h12"/><circle cx="9" cy="15" r=".7"/><circle cx="15" cy="15" r=".7"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/>',
      bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>',
      compare: '<path d="M4 7h7M4 17h7M17 4v16M13 8l4-4 4 4M13 16l4 4 4-4"/>',
      close: '<path d="M6 6l12 12M18 6L6 18"/>',
      menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
      sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
      moon: '<path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a6.6 6.6 0 0 0 9.8 9.8Z"/>',
    };
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  }

  function header(active) {
    var nav = [['#/', '首页', '/'], ['#/vehicles', '车型数据库', '/vehicles'], ['#/explore', '探索', '/explore'], ['#/compare', '车型对比', '/compare']];
    var links = nav.map(function (n) {
      return '<a href="' + n[0] + '" data-active="' + (active === n[2]) + '"' + (active === n[2] ? ' aria-current="page"' : '') + '>' + n[1] + '</a>';
    }).join('');
    return '<header class="site-header"><div class="wrap">' +
      '<a class="brand" href="#/" aria-label="RailAtlas 首页"><span class="brand-mark">' + icon('train') + '</span><span>RailAtlas<small>RAILWAY ENCYCLOPEDIA</small></span></a>' +
      '<nav class="nav" aria-label="主导航">' + links + '</nav>' +
      '<div class="header-actions">' +
      '<a class="icon-btn" href="#/favorites" aria-label="我的收藏" title="我的收藏">' + icon('bookmark') + '<span class="icon-badge" id="fav-badge" hidden></span></a>' +
      '<button type="button" class="icon-btn" id="header-search" aria-label="定位搜索框">' + icon('search') + '</button>' +
      '</div></div></header>';
  }

  function footer() {
    return '<footer class="site-footer"><div class="wrap"><div class="footer-grid">' +
      '<div><span class="brand">RailAtlas</span><span style="font-size:11.5px;color:var(--text-3)">© ' + new Date().getFullYear() + '</span></div>' +
      '<div><div class="footer-links"><a href="#/about">关于与图片来源</a></div></div>' +
      '</div></div></footer>';
  }

  function tray() {
    return '<aside class="compare-tray" id="compare-tray" aria-label="已选对比车型" hidden><div class="wrap compare-tray-inner">' +
      '<div class="tray-heading">' + icon('compare') + '<span class="compare-tray-label" id="tray-count"></span></div>' +
      '<button type="button" class="btn btn-sm" id="tray-toggle" aria-expanded="true" aria-controls="tray-items">收起⌄</button>' +
      '<div class="compare-tray-items" id="tray-items"></div><a class="btn btn-sm btn-primary" id="tray-go" href="#/compare">开始对比</a>' +
      '<button type="button" class="icon-btn" id="tray-clear" aria-label="清空对比">' + icon('close') + '</button></div></aside>';
  }

  function mediaImg(m) {
    var src = m[1] || m[0];
    return '<img src="' + esc(src) + '" alt="' + esc(m[2] || '') + '" loading="lazy" decoding="async" onerror="this.style.display=\'none\'">';
  }

  function seriesCard(s, variant) {
    var selected = typeof variant === 'string' && s.ms.includes(variant) ? modelBySlug[variant] : null;
    var cover = selected && selected.md.length ? selected.md[0][1] || selected.md[0][0] : s.ct;
    var img = cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy" decoding="async">' : '<span class="media-empty">暂无照片</span>';
    var countries = seriesCountries(s).map(function (id) { return countryName[id] || id; });
    var types = seriesTypes(s).map(function (id) { return TYPE_GROUPS.find(function (g) { return g.v === id; }).n; });
    var href = '#/series/' + encodeURIComponent(s.s) + (typeof variant === 'string' ? '?variant=' + encodeURIComponent(variant) : '');
    return '<article class="v-card series-card" data-series="' + esc(s.s) + '">' +
      '<a class="series-card-link" href="' + href + '"><div class="v-media">' + img + '</div>' +
      '<div class="v-body"><h3>' + esc(s.n) + '</h3><div class="v-meta">' + esc(countries.join(' / ') + ' · ' + (s.cat || types.join(' / '))) + (s.ms.length > 1 ? '<span class="series-model-count">' + s.ms.length + ' 个子型号</span>' : '') + '</div></div></a></article>';
  }

  function modelCard(m) {
    var img = m.md && m.md.length ? mediaImg(m.md[0]) : '<span class="media-empty">' + esc(m.c) + '</span>';
    var href = '#/series/' + encodeURIComponent(m.sr || m.s) + '?variant=' + encodeURIComponent(m.s);
    var favs = favorites().map(function (x) { return x.id; });
    var cmps = comparisons();
    return '<article class="v-card" data-model="' + esc(m.s) + '"><div class="v-media-wrap">' +
      '<a class="v-media" href="' + href + '">' + img +
      (m.ct && m.ct.length ? '<span class="v-country">' + esc(countryName[m.ct[0][0]] || '') + '</span>' : '') + '</a>' +
      '<div class="card-actions">' +
      '<button type="button" class="card-action" data-fav="' + esc(m.sr) + '" data-on="' + (favs.indexOf(m.sr) !== -1) + '" aria-label="收藏">' + icon('bookmark') + '</button>' +
      '<button type="button" class="card-action" data-compare="' + esc(m.s) + '" data-on="' + (cmps.indexOf(m.s) !== -1) + '" aria-label="加入对比">' + icon('compare') + '</button>' +
      '</div></div>' +
      '<div class="v-body"><div class="v-top"><span class="code">' + esc(m.c) + '</span><span>' + esc(categoryName[m.cat] || '') + '</span></div>' +
      '<h3><a href="' + href + '">' + esc(m.n) + '</a></h3>' +
      '<div class="v-mfr">' + esc((m.mf || []).map(function (x) { return x[2] || x[1]; }).join(' / ')) + '</div>' +
      '</div></article>';
  }

  function specTable(m) {
    var tpl = templateOf(m.cat);
    var defs = RA.specDefs.filter(function (d) { return d.a === 'all' || String(d.a).split(',').includes(tpl); });
    var html = '';
    GROUP_ORDER.forEach(function (group) {
      var items = defs.filter(function (d) { return d.g === group && specText(m, d.k, d.u); });
      if (!items.length) return;
      html += '<section class="spec-section"><h3>' + GROUP_NAMES[group] + '</h3><table class="technical-specs"><tbody>' + items.map(function (d) {
        var value = specText(m, d.k, d.u);
        return '<tr><th scope="row">' + esc(d.n) + '</th><td>' + (value ? esc(value.text) + (value.unit ? '<span class="unit">' + esc(value.unit) + '</span>' : '') : '<span class="na">—</span>') + '</td></tr>';
      }).join('') + '</tbody></table></section>';
    });
    return html;
  }

  function galleryHtml(m) {
    var photos = m.md || [];
    if (!photos.length) return '<div class="notice"><div>暂无照片</div></div>';
    var cats = {};
    photos.forEach(function (p) { var k = p[8] || 'exterior'; cats[k] = (cats[k] || 0) + 1; });
    var filters = '<button type="button" class="gfilter" data-gfilter="all" data-on="true">全部 <span>' + photos.length + '</span></button>';
    Object.keys(cats).forEach(function (k) {
      filters += '<button type="button" class="gfilter" data-gfilter="' + esc(k) + '">' + esc(MEDIA_LABELS[k] || k) + ' <span>' + cats[k] + '</span></button>';
    });
    var items = photos.map(function (p, i) {
      return '<figure class="gallery-item" data-category="' + esc(p[8] || 'exterior') + '"><button type="button" class="gallery-open" data-lightbox="' + i + '">' +
        '<img src="' + esc(p[1] || p[0]) + '" alt="' + esc(p[2] || '') + '" loading="lazy" decoding="async"></button></figure>';
    }).join('');
    return '<div class="gallery"><div class="gallery-filters">' + filters + '</div><div class="gallery-grid">' + items + '</div></div>';
  }

  /* ---------------- 发现流排序 ---------------- */
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) / 4294967295;
  }

  var DISCOVER_POLICY = { strategy: 'legacy-mixed', batchSize: 12 };
  function buildDiscoverOrder(series, policy, day, seed) {
    var featured = policy.strategy === 'daily' ? [] : series.filter(function (s) { return s.ft; }).slice(0, 4);
    var used = new Set(featured.map(function (s) { return s.s; }));
    var daily = series.filter(function (s) { return !used.has(s.s); }).sort(function (a, b) {
      return hashStr(day + a.s) - hashStr(day + b.s);
    });
    if (policy.strategy === 'daily') return daily;
    daily = daily.slice(0, 4);
    daily.forEach(function (s) { used.add(s.s); });
    var tail = series.filter(function (s) { return !used.has(s.s); }).sort(function (a, b) {
      return hashStr(seed + a.s) - hashStr(seed + b.s);
    });
    return featured.concat(daily, tail);
  }
  var discoverOrder = buildDiscoverOrder(browse.series, DISCOVER_POLICY, new Date().toLocaleDateString('en-CA'), String(Date.now()));
  var discoverShown = Math.min(DISCOVER_POLICY.batchSize, discoverOrder.length);

  function searchForm(value) {
    return '<form class="hero-search-form" data-search-form role="search"><div class="search-shell">' + icon('search') +
      '<input name="q" type="search" placeholder="搜索车型、制造商、运营商…" value="' + esc(value || '') + '" autocomplete="off" aria-label="搜索车型" aria-controls="search-suggestions" aria-expanded="false">' +
      '<button class="btn btn-sm" type="submit">搜索</button></div><div id="search-suggestions" class="search-suggestions" hidden></div></form>';
  }

  function pageHome() {
    if (window.RANative) return pageUnifiedHome(new URLSearchParams(location.hash.split("?")[1] || ""));
    var cards = discoverOrder.slice(0, discoverShown).map(seriesCard).join('');
    return '<div class="page home"><div class="wrap">' +
      '<section class="home-search" aria-label="车型搜索">' + searchForm() + '</section>' +
      '<section class="home-discover"><div class="section-head"><h2>发现车型</h2><a class="collection-link" href="#/vehicles">浏览全部 ' + icon('arrow') + '</a></div>' +
      '<div class="vehicle-grid" id="discover-grid">' + cards + '</div>' +
      '<div class="discover-status" id="discover-status">' + (discoverShown < discoverOrder.length ? '继续向下滚动加载更多' : '已浏览全部车型') + '</div>' +
      '</section></div></div>';
  }

  function exploreOptions(params) {
    var country = params.get('country') || '';
    // Accept older links containing the display name of a country.
    var legacy = RA.countries.find(function (c) { return c.n === country; });
    if (legacy) country = legacy.c;
    var type = params.get('type') || '';
    var speed = params.get('speed') || '';
    var countries = RA.countries.filter(function (c) { return RA.series.some(function (s) { return seriesCountries(s).includes(c.c); }); });
    var types = TYPE_GROUPS.filter(function (g) { return RA.series.some(function (s) { return seriesTypes(s).includes(g.v); }); });
    var cOpts = '<option value="">全部国家 / 地区</option>' + countries.map(function (c) {
      return '<option value="' + esc(c.c) + '"' + (country === c.c ? ' selected' : '') + '>' + esc(c.n) + '</option>';
    }).join('');
    var tOpts = '<option value="">全部类型</option>' + types.map(function (g) {
      return '<option value="' + g.v + '"' + (type === g.v ? ' selected' : '') + '>' + g.n + '</option>';
    }).join('');
    var speedOpts = '<option value="">全部速度</option>' + SPEED_GROUPS.filter(function (group) {
      return RA.models.some(function (m) { return speedGroupOf(m) === group.v; }) || speed === group.v;
    }).map(function (group) {
      return '<option value="' + group.v + '"' + (speed === group.v ? ' selected' : '') + '>' + esc(group.n) + '</option>';
    }).join('');
    return { country: country, type: type, speed: speed, cOpts: cOpts, tOpts: tOpts, speedOpts: speedOpts };
  }
  function homeFilterControls(params) {
    var options = exploreOptions(params), cOpts = options.cOpts, tOpts = options.tOpts, speedOpts = options.speedOpts;
    return '<form class="explore-bar home-filters" data-home-filters><label class="field"><span>运营国家 / 地区</span><select class="select" name="country">' + cOpts + '</select></label>' +
      '<label class="field"><span>车辆类型</span><select class="select" name="type">' + tOpts + '</select></label>' +
      '<label class="field"><span>速度分类</span><select class="select" name="speed">' + speedOpts + '</select></label></form>';
  }
  var homeCounts = new Map(), homeItems = [], homeVariants = {};
  function pageUnifiedHome(params) {
    var q = (params.get('q') || '').trim(), country = params.get('country') || '';
    var legacy = RA.countries.find(function (c) { return c.n === country; });
    if (legacy) { country = legacy.c; params.set('country', country); }
    var type = params.get('type') || '', speed = params.get('speed') || '', sort = params.get('sort') || '';
    var scores = new Map(searchModels(q).map(function (x, i) { return [x.m.s, i]; }));
    homeVariants = {};
    homeItems = discoverOrder.filter(function (family) {
      var candidates = variantsOf(family).sort(function (a, b) { return a.s === family.s ? -1 : b.s === family.s ? 1 : 0; }).filter(function (m) {
        return (!q || scores.has(m.s)) && (!country || (m.ct || []).some(function (c) { return c[0] === country; })) &&
          (!type || groupOf(m.cat).v === type) && (!speed || speedGroupOf(m) === speed);
      });
      if (q) candidates.sort(function (a, b) { return scores.get(a.s) - scores.get(b.s); });
      if (candidates.length) homeVariants[family.s] = candidates[0].s;
      return candidates.length;
    });
    function model(f) { return modelBySlug[homeVariants[f.s]]; }
    if (sort === 'year') homeItems.sort(function (a, b) { return (model(b).iy || 0) - (model(a).iy || 0); });
    else if (sort === 'updated') homeItems.sort(function (a, b) { return String(model(b).up || '').localeCompare(String(model(a).up || '')); });
    else if (sort === 'name') homeItems.sort(function (a, b) { return String(model(a).c).localeCompare(String(model(b).c)); });
    else if (q) homeItems.sort(function (a, b) { return scores.get(homeVariants[a.s]) - scores.get(homeVariants[b.s]); });
    var key = params.toString();
    discoverShown = Math.min(homeCounts.get(key) || DISCOVER_POLICY.batchSize, homeItems.length);
    homeCounts.set(key, discoverShown);
    if (homeCounts.size > 12) homeCounts.delete(homeCounts.keys().next().value);
    return '<div class="page home unified-home"><div class="wrap"><div class="app-brand">RailAtlas</div>' +
      '<section class="home-search" aria-label="车型搜索">' + searchForm(q) + '</section>' + homeFilterControls(params) +
      ((q || country || type || speed) ? '<a class="home-clear" href="#/">清除搜索与筛选</a>' : '') +
      '<section class="home-discover"><div class="section-head"><div><h2>发现车型</h2><span class="result-count" role="status">' + homeItems.length + ' 个系列</span></div>' +
      '<select class="select home-sort" id="home-sort" aria-label="车型排序">' + [['', '发现顺序'], ['name', '按名称'], ['year', '按投入运营年份'], ['updated', '按最近更新']].map(function (x) {
        return '<option value="' + x[0] + '"' + (sort === x[0] ? ' selected' : '') + '>' + x[1] + '</option>';
      }).join('') + '</select></div><div class="vehicle-grid" id="discover-grid">' + homeItems.slice(0, discoverShown).map(function (f) { return seriesCard(f, homeVariants[f.s]); }).join('') + '</div>' +
      (!homeItems.length ? '<div class="empty"><h3>暂无符合条件的车型</h3><a class="btn" href="#/">清除搜索与筛选</a></div>' : '') +
      '<div class="discover-status" id="discover-status">' + (discoverShown < homeItems.length ? '继续向下浏览' : '已浏览全部车型') + '</div></section></div></div>';
  }
  function updateHomeQuery(name, value) {
    var params = new URLSearchParams(location.hash.split('?')[1] || '');
    if (value) params.set(name, value); else params.delete(name);
    location.hash = '#/' + (params.size ? '?' + params : '');
  }

  function pageExplore(params) {
    var options = exploreOptions(params), country = options.country, type = options.type, speed = options.speed;
    var cOpts = options.cOpts, tOpts = options.tOpts, speedOpts = options.speedOpts;
    var matchingModels = {};
    var items = browse.series.filter(function (s) {
      var matched = variantsOf(s).sort(function (a, b) { return a.s === s.s ? -1 : b.s === s.s ? 1 : 0; }).find(function (m) {
        return (!country || (m.ct || []).some(function (c) { return c[0] === country; })) &&
          (!type || groupOf(m.cat).v === type) && (!speed || speedGroupOf(m) === speed);
      });
      if (matched) matchingModels[s.s] = matched.s;
      return !!matched;
    });
    return '<div class="page"><div class="wrap"><header class="db-head"><h1>探索</h1></header>' +
      '<form class="explore-bar" data-explore><label class="field"><span>运营国家 / 地区</span><select class="select" name="country">' + cOpts + '</select></label>' +
      '<label class="field"><span>车辆类型</span><select class="select" name="type">' + tOpts + '</select></label>' +
      '<label class="field"><span>速度分类</span><select class="select" name="speed" aria-describedby="speed-classification-note">' + speedOpts + '</select></label>' +
      ((country || type || speed) ? '<a class="btn btn-sm" href="#/explore">清除筛选</a>' : '') + '</form>' +
      '<p class="explore-speed-note muted" id="speed-classification-note">按车型的最高运营速度分类。</p>' +
      '<div class="explore-result-head"><span class="result-count" role="status">共 <b>' + items.length + '</b> 个系列</span></div>' +
      (items.length ? '<div class="vehicle-grid">' + items.map(function (s) { return seriesCard(s, matchingModels[s.s]); }).join('') + '</div>' :
        '<div class="empty"><h3>暂无符合条件的车型</h3><p>请选择其他国家、车辆类型或速度。</p><a class="btn btn-sm" href="#/explore">清除筛选</a></div>') + '</div></div>';
  }

  function pageVehicles(params) {
    var sort = ['name', 'year', 'updated'].includes(params.get('sort')) ? params.get('sort') : 'name';
    var state = { sort: sort, view: params.get('view') === 'list' ? 'list' : 'grid' };
    var items = browse.series.map(function (family) {
      return Object.assign({}, modelBySlug[family.s] || modelBySlug[family.ms[0]], { browseFamily: family });
    });
    if (sort === 'year') items.sort(function (a, b) { return (b.iy || 0) - (a.iy || 0); });
    else if (sort === 'updated') items.sort(function (a, b) { return String(b.up).localeCompare(String(a.up)); });
    else items.sort(function (a, b) { return String(a.c).localeCompare(String(b.c)); });
    var viewParams = new URLSearchParams();
    if (sort !== 'name') viewParams.set('sort', sort);
    viewParams.set('view', state.view === 'list' ? 'grid' : 'list');

    var body = items.length
      ? (state.view === 'list'
        ? '<div class="vehicle-list">' + items.map(function (m) {
            return '<a class="v-row" href="#/series/' + encodeURIComponent(m.sr || m.s) + '?variant=' + encodeURIComponent(m.s) + '"><div class="thumb">' + (m.md && m.md.length ? mediaImg(m.md[0]) : '<span class="media-empty">' + esc(m.c) + '</span>') + '</div><div class="name"><b>' + esc(m.browseFamily.n) + '</b><span>' + esc(m.c) + ' · ' + esc(categoryName[m.cat] || '') + '</span></div><div class="cell opt">' + esc((m.mf || []).map(function (x) { return x[2] || x[1]; }).join(' / ')) + '</div><div class="cell">' + (m.ct.length ? esc(countryName[m.ct[0][0]] || '') : '—') + '</div></a>';
          }).join('') + '</div>'
        : '<div class="vehicle-grid">' + items.map(function (m) { return seriesCard(m.browseFamily); }).join('') + '</div>')
      : '<div class="empty"><h3>暂无收录车型</h3></div>';

    return '<div class="page"><div class="wrap"><header class="db-head"><h1>车型数据库</h1><div class="db-search">' + searchForm() + '</div></header>' +
      '<div class="db-results"><div class="toolbar"><span class="result-count">共 <b>' + items.length + '</b> 个系列 · ' + RA.models.length + ' 个型号</span><div class="spacer"></div>' +
      '<select class="select" id="sort-select" aria-label="车型排序"><option value="name"' + (sort === 'name' ? ' selected' : '') + '>按名称</option><option value="year"' + (sort === 'year' ? ' selected' : '') + '>按投入运营年份</option><option value="updated"' + (sort === 'updated' ? ' selected' : '') + '>按最近更新</option></select>' +
      '<a class="btn btn-sm" href="#/vehicles?' + esc(viewParams.toString()) + '">' + (state.view === 'list' ? '卡片' : '列表') + '</a></div>' + body + '</div></div></div>';
  }

  function pageSearch(params) {
    var q = (params.get('q') || '').trim();
    var scored = searchModels(q);
    return '<div class="page"><div class="wrap"><header class="db-head"><h1>搜索</h1><div class="db-search">' + searchForm(q) + '</div></header>' +
      (q ? '<div class="search-head"><p class="result-count">“' + esc(q) + '” 找到 <b>' + scored.length + '</b> 个型号</p><a class="link-more" href="#/vehicles">浏览车型数据库</a></div>' : '<p class="muted">输入车型名称、型号、制造商或运营商开始搜索。</p>') +
      (q && !scored.length ? '<div class="empty"><h3>没有找到匹配的车型</h3><p>试试更短的型号，或制造商名称。</p></div>' : '') +
      (scored.length ? '<div class="vehicle-grid">' + scored.map(function (x) { return '<div class="search-result"><span class="match-reason">' + esc(x.reason) + '</span>' + modelCard(x.m) + '</div>'; }).join('') + '</div>' : '') + '</div></div>';
  }

  function pageSeries(slug, params) {
    var s = browse.byModel[slug] || seriesBySlug[slug];
    if (!s) return notFound();
    var variants = s.ms.map(function (x) { return modelBySlug[x]; }).filter(Boolean).sort(function (a, b) { return (a.iy || 9999) - (b.iy || 9999); });
    if (!variants.length) return notFound();
    var wanted = params.get('variant') || slug;
    var m = variants.filter(function (x) { return x.s === wanted; })[0] || variants[0];
    var photos = m.md || [];
    var main = photos[0];
    var thumbs = photos.map(function (p, i) {
      return '<button type="button" class="hero-thumb" data-hero="' + i + '" aria-label="查看照片 ' + (i + 1) + '" data-on="' + (i === 0) + '"><img src="' + esc(p[1] || p[0]) + '" alt="" loading="lazy"></button>';
    }).join('');
    var tabs = variants.length > 1 ? '<nav class="variant-tabs" aria-label="选择子型号">' + variants.map(function (x) {
      return '<a href="#/series/' + encodeURIComponent(s.s) + '?variant=' + encodeURIComponent(x.s) + '" aria-current="' + (x.s === m.s ? 'page' : 'false') + '" data-on="' + (x.s === m.s) + '">' + esc(x.c) + '</a>';
    }).join('') + '</nav>' : '';
    var metrics = [
      ['最高运营速度', specText(m, 'speed_operating', 'km/h')],
      [m.cat === 'freight-wagon' ? '载重量' : '功率', specText(m, m.cat === 'freight-wagon' ? 'payload_t' : 'power_total', m.cat === 'freight-wagon' ? 't' : 'kW')],
      ['整备质量', specText(m, 'mass_t', 't')],
    ].filter(function (metric) { return !!metric[1]; });
    var relatedIds = variants.flatMap(function (v) { return v.rel || []; }).map(seriesId).filter(Boolean);
    var related = browse.series.filter(function (x) { return x.s !== s.s && x.ms.some(function (id) { return relatedIds.includes(modelBySlug[id].sr); }); });
    return '<div class="page series-page"><div class="wrap">' +
      '<nav class="crumbs"><a href="#/">首页</a><a href="#/vehicles">车型数据库</a><span>' + esc(s.n) + '</span></nav>' +
      '<header class="series-head"><h1>' + esc(s.n) + '</h1>' + (s.sm ? '<p class="series-summary">' + esc(s.sm) + '</p>' : '') + '<div class="series-meta"><span>' + esc(s.cn) + '</span><span>' + esc(s.cat) + '</span><span>' + variants.length + ' 个型号</span></div></header>' + (s.hi ? '<section class="series-history prose-block"><h2>发展历史</h2><p>' + esc(s.hi) + '</p></section>' : '') + tabs +
      '<section class="variant-block" data-variant="' + esc(m.s) + '"><div class="variant-title"><div><div class="mono variant-code">' + esc(m.c) + '</div><h2>' + esc(m.n) + '</h2></div>' +
      '<div class="variant-actions"><button type="button" class="btn btn-sm" data-fav="' + esc(m.sr) + '">' + icon('bookmark') + ' 收藏</button><button type="button" class="btn btn-sm" data-compare="' + esc(m.s) + '">' + icon('compare') + ' 加入对比</button></div></div>' +
      '<div class="variant-hero"><figure class="hero-photo">' + (main
        ? '<button type="button" class="hero-photo-open" data-lightbox="0"><img id="hero-photo-img" src="' + esc(main[0]) + '" alt="' + esc(m.n) + '"></button><figcaption id="hero-photo-credit">' + esc([main[3], main[4]].filter(Boolean).join(' · ')) + '</figcaption>'
        : '<span class="media-empty media-empty-lg">' + esc(m.c) + '</span><figcaption>暂无照片</figcaption>') + '</figure>' + (thumbs ? '<div class="hero-thumbs">' + thumbs + '</div>' : '') + '</div>' +
      '<div class="key-metrics">' + metrics.map(function (x) {
        return '<div class="key-metric"><span>' + x[0] + '</span>' + (x[1] ? '<strong' + (x[1].text.length > 24 ? ' class="metric-note"' : '') + '>' + esc(x[1].text) + '<em>' + esc(x[1].unit) + '</em></strong>' : '<strong class="na-text">—</strong>') + '</div>';
      }).join('') + '</div>' +
      '<div class="meta-chips"><span class="tag tag-status">' + esc(STATUS[m.st] || m.st) + '</span>' + (m.ct || []).map(function (c) { return '<span class="tag">' + esc(countryName[c[0]] || '') + '</span>'; }).join('') + '</div></section>' +
      '<section class="series-section"><div class="section-head"><h2>简介</h2></div><div class="prose-block"><p>' + esc((m.ov || m.sm).replace(/[；;][^。]*(?:估算|待核实|清单值)[^。]*[。]?/g, '。')) + '</p></div>' + (m.dv ? '<div class="prose-block"><p>' + esc(m.dv) + '</p></div>' : '') + (m.ft ? '<div class="prose-block"><p>' + esc(m.ft) + '</p></div>' : '') + '</section>' +
      '<section class="series-section"><div class="section-head"><h2>技术参数</h2></div>' + specTable(m) + '</section>' +
      '<section class="series-section"><div class="section-head"><h2>制造与运营</h2></div><div class="info-grid">' +
      (m.mf.length ? '<div class="info-card"><h4>制造商</h4><p>' + esc(m.mf.map(function (x) { return x[1]; }).join('、')) + '</p></div>' : '') +
      '<div class="info-card"><h4>运营商</h4><p>' + esc((m.op || []).map(function (x) { return x[0]; }).join('、') || '—') + '</p></div>' +
      (m.iy ? '<div class="info-card"><h4>投入运营</h4><p>' + m.iy + ' 年</p></div>' : '') + '</div></section>' +
      '<section class="series-section"><div class="section-head"><h2>图片</h2></div>' + galleryHtml(m) + '</section>' +
      '<section class="series-section"><div class="section-head"><h2>参考资料</h2></div>' + ((m.sc && m.sc.length) ? '<ul class="source-list">' + m.sc.map(function (x) { return '<li>' + (x[2] ? '<a href="' + esc(x[2]) + '" target="_blank" rel="noopener noreferrer">' + esc(x[0].replace(/（原清单引文）/g, '')) + '</a>' : '<span>' + esc(x[0].replace(/（原清单引文）/g, '')) + '</span>') + '<span>' + esc(x[1]) + '</span></li>'; }).join('') + '</ul>' : '<p class="muted">暂无参考资料。</p>') + '</section>' +
      (related.length ? '<section class="series-section"><div class="section-head"><h2>相关车型</h2></div><div class="vehicle-grid">' + related.map(seriesCard).join('') + '</div></section>' : '') +
      '</div></div>';
  }

  function pageCompare(params) {
    var models = comparisons().map(function (id) { return modelBySlug[id]; });
    var onlyDiff = params.get('diff') === '1';
    var content = '<div class="compare-empty"><h3>请选择至少两款车型开始对比</h3><p>最多同时对比 3 款，可在上方搜索并添加。</p></div>';
    if (models.length >= 2) {
      var templates = models.map(function (m) { return templateOf(m.cat); });
      var defs = RA.specDefs.filter(function (d) { return d.a === 'all' || d.a.split(',').some(function (t) { return templates.includes(t); }); });
      var visibleRows = 0;
      var rows = GROUP_ORDER.map(function (group) {
        var groupRows = defs.filter(function (d) { return d.g === group; }).map(function (d) {
          var vals = models.map(function (m) { return specText(m, d.k, d.u); });
          var known = vals.filter(Boolean).map(function (v) { return v.text; });
          if (!known.length) return '';
          var diff = new Set(known).size > 1;
          var same = known.length === models.length && !diff;
          if (onlyDiff && same) return '';
          visibleRows++;
          return '<tr data-difference="' + diff + '"><th scope="row">' + esc(d.n) + '</th>' + vals.map(function (v) {
            return '<td data-diff="' + (diff && !!v) + '">' + (v ? esc(v.text) + (v.unit ? '<span class="cmp-unit">' + esc(v.unit) + '</span>' : '') : '') + '</td>';
          }).join('') + '</tr>';
        }).join('');
        return groupRows ? '<tr class="comparison-group"><th scope="rowgroup">' + esc(GROUP_NAMES[group]) + '</th><td colspan="' + models.length + '"></td></tr>' + groupRows : '';
      }).join('');
      content = '<div class="compare-controls"><label class="switch-row"><input type="checkbox" id="only-differences"' + (onlyDiff ? ' checked' : '') + '><span>仅看差异</span></label></div>' +
        '<div class="comparison-scroll" tabindex="0" role="region" aria-label="车型参数对比，可横向滚动"><table class="comparison"><thead><tr><th scope="col">参数</th>' + models.map(function (m) {
          return '<th scope="col"><a href="#/series/' + encodeURIComponent(m.sr) + '?variant=' + encodeURIComponent(m.s) + '">' + esc(m.c) + '</a><span>' + esc(m.n) + '</span><button type="button" class="cmp-remove" data-compare-remove="' + esc(m.s) + '" aria-label="移除 ' + esc(m.c) + '">移除</button></th>';
        }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        (visibleRows ? '' : '<p class="empty">已知参数完全一致。</p>');
    }
    return '<div class="page"><div class="wrap"><header class="db-head"><h1>车型对比</h1><span class="result-count">已选 ' + models.length + ' / 3</span></header>' +
      '<form class="compare-add" data-compare-form><label for="compare-query">添加具体型号</label><div class="search-shell"><input class="input" id="compare-query" name="model" placeholder="搜索型号、名称或别名…" autocomplete="off" aria-controls="compare-suggestions"><button class="btn btn-sm" type="submit">添加</button></div><div class="compare-suggestions" id="compare-suggestions" hidden></div></form>' +
      '<div class="compare-selected">' + models.map(function (m) { return '<span class="tray-chip"><b>' + esc(m.c) + '</b><button type="button" data-compare-remove="' + esc(m.s) + '" aria-label="移除 ' + esc(m.c) + '">×</button></span>'; }).join('') + '</div>' + content + '</div></div>';
  }

  function pageFavorites() {
    var items = favorites();
    return '<div class="page"><div class="wrap"><header class="db-head"><h1>我的收藏</h1></header><p class="muted">按收藏时间排列，最新收藏在前。保存在当前浏览器中。</p>' +
      (items.length ? '<div class="favorite-list">' + items.map(function (item) {
        var s = seriesBySlug[item.id];
        return '<article class="favorite-row"><a href="#/series/' + encodeURIComponent(s.s) + '"><div class="favorite-thumb">' + (s.ct ? '<img src="' + esc(s.ct) + '" alt="" loading="lazy">' : '<span>暂无照片</span>') + '</div><div><h2>' + esc(s.n) + '</h2><p class="muted">' + esc(seriesCountries(s).map(function (id) { return countryName[id]; }).join(' / ')) + '</p></div></a><button class="btn btn-sm" type="button" data-fav="' + esc(s.s) + '">取消收藏</button></article>';
      }).join('') + '</div>' : '<div class="empty"><h3>还没有收藏车型</h3><p>在车型详情页点击收藏。</p><a class="btn btn-sm" href="#/vehicles">浏览车型数据库</a></div>') + '</div></div>';
  }

  function pageAbout() {
    return '<div class="page"><div class="wrap"><header class="db-head"><h1>关于</h1></header><div class="prose-block"><p>RailAtlas 是一个铁路车辆百科数据库，收录中国与德国铁路的主要车型，按国家、类型、制造商与运营商统一检索。</p><p>实车照片来自 Wikimedia Commons，照片来源与许可证可在车型详情中查看。</p></div></div></div>';
  }

  function notFound() {
    return '<div class="page"><div class="wrap" style="text-align:center;padding-top:60px"><h1>页面不存在</h1><p class="muted">链接可能已失效。</p><a class="btn btn-primary" href="#/">返回首页</a></div></div>';
  }

  var trayCollapsed = false;
  var discoverObserver = null;
  var currentRoute = '';
  var scrollPositions = {};
  var pendingFocus = null;
  var toastTimer;

  function toast(message, undo) {
    var el = document.getElementById('ra-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ra-toast';
      el.className = 'ra-toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    clearTimeout(toastTimer);
    el.replaceChildren();
    var text = document.createElement('span');
    text.textContent = message;
    el.appendChild(text);
    if (undo) {
      var button = document.createElement('button');
      button.type = 'button';
      button.textContent = '撤销';
      button.addEventListener('click', function () { undo(); el.hidden = true; });
      el.appendChild(button);
    }
    el.hidden = false;
    toastTimer = setTimeout(function () { el.hidden = true; }, undo ? 8000 : 4000);
  }

  function syncBadges() {
    var ids = favorites().map(function (x) { return x.id; });
    var badge = document.getElementById('fav-badge');
    if (badge) { badge.textContent = ids.length || ''; badge.hidden = !ids.length; }
    document.querySelectorAll('[data-fav]').forEach(function (b) {
      var on = ids.includes(seriesId(b.dataset.fav));
      b.dataset.on = String(on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? '取消收藏' : '收藏车型');
      if (!b.classList.contains('card-action')) b.innerHTML = icon('bookmark') + (b.closest('.favorite-row') ? ' 取消收藏' : on ? ' 已收藏' : ' 收藏车型');
    });
    var cmps = comparisons();
    document.querySelectorAll('[data-compare]').forEach(function (b) {
      var on = cmps.includes(b.dataset.compare);
      b.dataset.on = String(on);
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? '移出对比' : '加入对比');
      if (!b.classList.contains('card-action')) b.innerHTML = icon('compare') + (on ? ' 已加入对比' : ' 加入对比');
    });
    renderTray();
  }

  function renderTray() {
    var el = document.getElementById('compare-tray');
    if (!el) return;
    var list = comparisons();
    el.hidden = !list.length;
    document.body.classList.toggle('has-compare-tray', !!list.length);
    document.body.classList.toggle('tray-collapsed', trayCollapsed && !!list.length);
    el.dataset.collapsed = String(trayCollapsed);
    document.getElementById('tray-items').hidden = trayCollapsed;
    document.getElementById('tray-clear').hidden = trayCollapsed;
    document.getElementById('tray-count').textContent = '车型对比（' + list.length + '/3）';
    var toggle = document.getElementById('tray-toggle');
    toggle.textContent = trayCollapsed ? '展开⌃' : '收起⌄';
    toggle.setAttribute('aria-expanded', String(!trayCollapsed));
    document.getElementById('tray-items').innerHTML = list.map(function (id) {
      return '<span class="tray-chip"><b>' + esc(modelBySlug[id].c) + '</b><button type="button" data-compare-remove="' + esc(id) + '" aria-label="移除 ' + esc(modelBySlug[id].c) + '">×</button></span>';
    }).join('');
    document.getElementById('tray-go').textContent = list.length >= 2 ? '开始对比' : '继续选择车型';
    document.getElementById('tray-go').href = list.length >= 2 ? '#/compare' : '#/vehicles';
  }

  function addComparison(id) {
    if (!modelBySlug[id]) return false;
    var list = comparisons();
    if (list.includes(id)) { toast('该型号已在对比中'); return false; }
    if (list.length >= 3) { toast('最多同时对比 3 款，请先移除一款'); return false; }
    list.push(id);
    writeList(CMP, list);
    trayCollapsed = false;
    refreshSelections();
    toast('已加入对比：' + modelBySlug[id].c);
    return true;
  }
  function removeComparison(id) {
    writeList(CMP, comparisons().filter(function (x) { return x !== id; }));
    refreshSelections();
  }
  function refreshSelections() {
    if (/^#\/compare(?:\?|$)/.test(location.hash)) render(true);
    else syncBadges();
  }

  var lastLightboxFocus = null;
  function closeLightbox() {
    var lb = document.getElementById('ra-lightbox');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    document.body.style.overflow = '';
    if (lastLightboxFocus && lastLightboxFocus.isConnected) lastLightboxFocus.focus();
  }
  function openLightbox(photos, index) {
    if (!photos.length) return;
    var lb = document.getElementById('ra-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'ra-lightbox';
      lb.className = 'lightbox';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.setAttribute('aria-label', '车型高清照片');
      lb.innerHTML = '<div class="lb-backdrop" data-lb-close></div><div class="lb-inner"><button class="lb-btn lb-close" aria-label="关闭图片" data-lb-close>×</button><button class="lb-btn lb-prev" aria-label="上一张" data-lb-prev>‹</button><figure class="lb-figure"><img data-lb-img alt=""><figcaption><span class="lb-cap" data-lb-cap></span><span class="lb-meta" data-lb-meta></span><a data-lb-source target="_blank" rel="noopener noreferrer">图片来源</a><a data-lb-license target="_blank" rel="noopener noreferrer">授权信息</a></figcaption></figure><button class="lb-btn lb-next" aria-label="下一张" data-lb-next>›</button><div class="lb-counter" data-lb-counter></div></div>';
      document.body.appendChild(lb);
    }
    lastLightboxFocus = document.activeElement;
    var idx = index || 0;
    function show(i) {
      idx = (i + photos.length) % photos.length;
      var p = photos[idx];
      var image = lb.querySelector('[data-lb-img]');
      image.src = p[0];
      image.alt = p[2] || '车型照片';
      image.hidden = false;
      var error = lb.querySelector('.image-error');
      if (error) error.remove();
      lb.querySelector('[data-lb-cap]').textContent = p[2] || '';
      lb.querySelector('[data-lb-meta]').textContent = [p[3], p[4], p[7]].filter(Boolean).join(' · ');
      lb.querySelector('[data-lb-counter]').textContent = (idx + 1) + ' / ' + photos.length;
      ['source', 'license'].forEach(function (key) {
        var link = lb.querySelector('[data-lb-' + key + ']');
        var url = key === 'source' ? p[6] : p[5];
        link.hidden = !url;
        if (url) link.href = url;
      });
      lb.hidden = false;
      document.body.style.overflow = 'hidden';
    }
    show(idx);
    lb.onclick = function (e) {
      if (e.target.closest('[data-lb-close]')) closeLightbox();
      if (e.target.closest('[data-lb-prev]')) show(idx - 1);
      if (e.target.closest('[data-lb-next]')) show(idx + 1);
    };
    if (window.RANative) {
      var photoTouch;
      lb.ontouchstart = function (e) { if (e.touches.length === 1) photoTouch = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
      lb.ontouchend = function (e) {
        if (!photoTouch || !e.changedTouches.length) return;
        var dx = e.changedTouches[0].clientX - photoTouch.x, dy = e.changedTouches[0].clientY - photoTouch.y;
        photoTouch = null;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.8) show(idx + (dx < 0 ? 1 : -1));
      };
      lb.ontouchcancel = function () { photoTouch = null; };
    }
    lb.onkeydown = function (e) {
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
      if (e.key === 'Tab') {
        var controls = Array.from(lb.querySelectorAll('button, a[href]')).filter(function (x) { return !x.hidden; });
        var first = controls[0], last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    lb.querySelector('[data-lb-close].lb-close').focus();
  }

  function currentModel() {
    var block = document.querySelector('[data-variant]');
    return block ? modelBySlug[block.dataset.variant] : null;
  }
  function bindPage() {
    var tabs = document.querySelector('.variant-tabs');
    var activeTab = tabs && tabs.querySelector('[data-on="true"]');
    if (activeTab) tabs.scrollLeft += activeTab.getBoundingClientRect().left - tabs.getBoundingClientRect().left - (tabs.clientWidth - activeTab.offsetWidth) / 2;
    var search = document.querySelector('[data-search-form]');
    if (search) {
      var input = search.querySelector('input');
      var suggestions = document.getElementById('search-suggestions');
      search.addEventListener('submit', function (e) {
        e.preventDefault();
        suggestions.hidden = true;
        if (window.RANative && document.querySelector('.unified-home')) updateHomeQuery('q', input.value.trim());
        else location.hash = '#/search?q=' + encodeURIComponent(input.value.trim());
      });
      input.addEventListener('input', function () {
        var q = input.value.trim(), results = searchModels(q).slice(0, 6);
        suggestions.hidden = !q;
        input.setAttribute('aria-expanded', String(!!q));
        suggestions.innerHTML = results.length ? results.map(function (x) {
          return '<a href="#/series/' + encodeURIComponent(x.m.sr) + '?variant=' + encodeURIComponent(x.m.s) + '"><span><b>' + esc(x.m.c) + '</b> ' + esc(x.m.n) + '</span><small>' + esc(x.reason) + '</small></a>';
        }).join('') : '<p role="status">没有找到匹配的车型</p>';
      });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); }
        if (e.key === 'ArrowDown' && !suggestions.hidden) {
          var link = suggestions.querySelector('a');
          if (link) { e.preventDefault(); link.focus(); }
        }
      });
      search.addEventListener('focusout', function () {
        setTimeout(function () {
          if (!search.contains(document.activeElement)) { suggestions.hidden = true; input.setAttribute('aria-expanded', 'false'); }
        }, 0);
      });
    }
    var homeFilters = document.querySelector('[data-home-filters]');
    if (homeFilters) homeFilters.addEventListener('change', function (e) { updateHomeQuery(e.target.name, e.target.value); });
    var homeSort = document.getElementById('home-sort');
    if (homeSort) homeSort.addEventListener('change', function () { updateHomeQuery('sort', homeSort.value); });
    var explore = document.querySelector('[data-explore]');
    if (explore) explore.addEventListener('change', function (e) {
      pendingFocus = '[data-explore] [name="' + e.target.name + '"]';
      var params = new URLSearchParams();
      ['country', 'type', 'speed'].forEach(function (name) { var v = explore.elements[name].value; if (v) params.set(name, v); });
      location.hash = '#/explore?' + params;
    });
    var sortSelect = document.getElementById('sort-select');
    if (sortSelect) sortSelect.addEventListener('change', function () {
      var params = new URLSearchParams();
      if (sortSelect.value !== 'name') params.set('sort', sortSelect.value);
      if (new URLSearchParams(location.hash.split('?')[1] || '').get('view') === 'list') params.set('view', 'list');
      pendingFocus = '#sort-select';
      location.hash = '#/vehicles' + (params.size ? '?' + params : '');
    });
    var cmpForm = document.querySelector('[data-compare-form]');
    if (cmpForm) {
      var cmpInput = cmpForm.elements.model;
      var choices = document.getElementById('compare-suggestions');
      function suggestComparison() {
        var results = searchModels(cmpInput.value).slice(0, 8);
        choices.hidden = !cmpInput.value.trim();
        choices.innerHTML = results.length ? results.map(function (x) {
          return '<button type="button" data-add-compare="' + esc(x.m.s) + '"><b>' + esc(x.m.c) + '</b><span>' + esc(x.m.n) + '</span>' + (comparisons().includes(x.m.s) ? '<small>已加入</small>' : '') + '</button>';
        }).join('') : '<p role="status">没有找到匹配的型号</p>';
      }
      cmpInput.addEventListener('input', suggestComparison);
      cmpForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var results = searchModels(cmpInput.value);
        var exact = results.find(function (x) { return compact(x.m.c) === compact(cmpInput.value) || x.m.s === cmpInput.value; });
        if (exact || results.length === 1) addComparison((exact || results[0]).m.s);
        else { suggestComparison(); toast(results.length ? '请从结果中选择具体型号' : '没有找到该型号'); }
      });
    }
    document.querySelectorAll('.hero-thumb').forEach(function (t) {
      t.addEventListener('click', function () {
        var m = currentModel(), p = m && m.md[Number(t.dataset.hero)];
        var img = document.getElementById('hero-photo-img');
        if (!p || !img) return;
        img.hidden = false;
        var error = img.parentNode.querySelector('.image-error');
        if (error) error.remove();
        img.src = p[0];
        img.alt = p[2] || m.n;
        img.parentNode.dataset.lightbox = t.dataset.hero;
        document.getElementById('hero-photo-credit').textContent = [p[3], p[4]].filter(Boolean).join(' · ');
        document.querySelectorAll('.hero-thumb').forEach(function (x) { x.dataset.on = String(x === t); });
      });
    });
    document.querySelectorAll('[data-gfilter]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-gfilter]').forEach(function (x) { x.dataset.on = String(x === b); });
        document.querySelectorAll('.gallery-item').forEach(function (it) { it.hidden = b.dataset.gfilter !== 'all' && it.dataset.category !== b.dataset.gfilter; });
      });
    });
  }

  var pageCache = new Map();
  function render(keepScroll) {
    if (discoverObserver) discoverObserver.disconnect();
    closeLightbox();
    if (currentRoute) scrollPositions[currentRoute] = window.scrollY;
    if (window.RANative && currentRoute && !/^#\/(favorites|compare)(\?|$)/.test(currentRoute)) {
      var priorMain = document.getElementById('main');
      if (priorMain) pageCache.set(currentRoute, priorMain);
      if (pageCache.size > 6) pageCache.delete(pageCache.keys().next().value);
    }
    var raw = location.hash || '#/';
    if (window.RANative && /^#\/(vehicles|explore|search)(\?|$)/.test(raw)) {
      raw = raw.replace(/^#\/(vehicles|explore|search)/, '#/');
      history.replaceState(null, '', raw);
    }
    var parts = raw.replace(/^#/, '').split('?');
    var path = parts[0] || '/';
    var params = new URLSearchParams(parts[1] || '');
    // Read legacy comparison URLs once; all entry points share local selection.
    if (path === '/compare' && params.has('v')) {
      var refs = params.getAll('v').map(function (id) {
        return modelBySlug[id] ? id : (RA.models.find(function (m) { return compact(m.c) === compact(id); }) || {}).s;
      }).filter(Boolean);
      writeList(CMP, Array.from(new Set(refs)).slice(0, 3));
      params.delete('v');
      raw = '#/compare' + (params.size ? '?' + params : '');
      history.replaceState(null, '', raw);
    }
    var previousPath = currentRoute.split('?')[0];
    var preserve = keepScroll || (previousPath === '#' + path && path !== '/search');
    var y = preserve ? window.scrollY : scrollPositions[raw] || 0;
    var reusable = window.RANative && !keepScroll && !/^\/(favorites|compare)$/.test(path) && pageCache.get(raw);
    var body = '', active = '', match;
    if (reusable && path !== '/') { active = '/vehicles'; }
    else if (path === '/') { body = pageHome(); active = '/'; }
    else if (path === '/explore') { body = pageExplore(params); active = '/explore'; }
    else if (path === '/vehicles') { body = pageVehicles(params); active = '/vehicles'; }
    else if (path === '/search') { body = pageSearch(params); active = '/vehicles'; }
    else if (path === '/favorites') { body = pageFavorites(); active = '/favorites'; }
    else if (path === '/compare') { body = pageCompare(params); active = '/compare'; }
    else if (path === '/about') body = pageAbout();
    else if ((match = path.match(/^\/series\/([^/]+)$/))) {
      try {
        var requested = decodeURIComponent(match[1]);
        var resolved = resolveSeriesTarget(requested, params.get('variant'));
        if (resolved !== requested) {
          path = '/series/' + encodeURIComponent(resolved);
          raw = '#' + path + (parts[1] ? '?' + parts[1] : '');
          history.replaceState(null, '', raw);
        }
        body = pageSeries(resolved, params);
      } catch (e) { body = notFound(); }
      active = '/vehicles';
    } else body = notFound();
    currentRoute = raw;
    if (reusable) document.getElementById('main').replaceWith(reusable);
    else app.innerHTML = header(active) + '<main id="main">' + body + '</main>' + (path === '/' ? '' : footer()) + tray();
    var cachedHome = reusable;
    syncBadges();
    if (!cachedHome) bindPage();
    if (path === '/') setupInfinite();
    document.title = (document.querySelector('main h1') || {}).textContent ? document.querySelector('main h1').textContent + ' · RailAtlas' : 'RailAtlas · 铁路车辆百科数据库';
    requestAnimationFrame(function () {
      window.scrollTo({ top: y, behavior: 'instant' });
      if (pendingFocus) {
        var control = document.querySelector(pendingFocus);
        if (control) control.focus({ preventScroll: true });
        pendingFocus = null;
      }
    });
  }
  function loadDiscoverBatch() {
    var grid = document.getElementById('discover-grid');
    var status = document.getElementById('discover-status');
    var order = window.RANative ? homeItems : discoverOrder;
    if (!grid || !status || discoverShown >= order.length) return;
    var next = order.slice(discoverShown, discoverShown + DISCOVER_POLICY.batchSize);
    discoverShown += next.length;
    grid.insertAdjacentHTML('beforeend', next.map(function (f) { return seriesCard(f, window.RANative ? homeVariants[f.s] : undefined); }).join(''));
    if (window.RANative) homeCounts.set(new URLSearchParams(location.hash.split('?')[1] || '').toString(), discoverShown);
    if (discoverShown >= (window.RANative ? homeItems : discoverOrder).length) {
      status.textContent = '已浏览全部 ' + (window.RANative ? homeItems : discoverOrder).length + ' 款车型';
      if (discoverObserver) discoverObserver.disconnect();
    } else requestAnimationFrame(checkDiscoverPosition);
  }
  function checkDiscoverPosition() {
    var status = document.getElementById('discover-status');
    if (status && status.getBoundingClientRect().top < window.innerHeight + 300) loadDiscoverBatch();
  }
  function setupInfinite() {
    var status = document.getElementById('discover-status');
    if (!status || discoverShown >= (window.RANative ? homeItems : discoverOrder).length) return;
    status.setAttribute('role', 'status');
    if ('IntersectionObserver' in window) {
      discoverObserver = new IntersectionObserver(function (entries) {
        if (entries.some(function (entry) { return entry.isIntersecting; })) loadDiscoverBatch();
      }, { rootMargin: '300px 0px' });
      discoverObserver.observe(status);
    }
    requestAnimationFrame(checkDiscoverPosition);
  }
  window.addEventListener('scroll', checkDiscoverPosition, { passive: true });

  document.addEventListener('error', function (e) {
    var image = e.target;
    if (!image || image.tagName !== 'IMG') return;
    image.hidden = true;
    var parent = image.parentNode;
    if (!parent.querySelector('.image-error')) {
      var fallback = document.createElement('span');
      fallback.className = 'image-error';
      fallback.textContent = '照片暂时无法加载';
      parent.appendChild(fallback);
    }
  }, true);
  document.addEventListener('click', function (e) {
    var favorite = e.target.closest('[data-fav]');
    if (favorite) {
      var id = seriesId(favorite.dataset.fav), list = favorites();
      var removed = list.find(function (x) { return x.id === id; });
      if (removed) list = list.filter(function (x) { return x.id !== id; });
      else list.unshift({ id: id, addedAt: Date.now() });
      writeList(FAV, list);
      if (location.hash === '#/favorites') render(true); else syncBadges();
      toast(removed ? '已取消收藏' : '已收藏整款车型', removed ? function () {
        var restored = favorites().filter(function (x) { return x.id !== id; });
        restored.push(removed);
        writeList(FAV, restored);
        if (location.hash === '#/favorites') render(true); else syncBadges();
      } : null);
      return;
    }
    var add = e.target.closest('[data-add-compare]');
    if (add) { addComparison(add.dataset.addCompare); return; }
    var compare = e.target.closest('[data-compare]');
    if (compare) {
      if (comparisons().includes(compare.dataset.compare)) removeComparison(compare.dataset.compare);
      else addComparison(compare.dataset.compare);
      return;
    }
    var remove = e.target.closest('[data-compare-remove]');
    if (remove) { removeComparison(remove.dataset.compareRemove); return; }
    if (e.target.closest('#tray-clear')) { writeList(CMP, []); refreshSelections(); return; }
    if (e.target.closest('#tray-toggle')) { trayCollapsed = !trayCollapsed; renderTray(); return; }
    if (e.target.closest('#header-search')) {
      var input = document.querySelector('[data-search-form] input');
      if (input) { input.scrollIntoView({ block: 'center', behavior: 'smooth' }); input.focus({ preventScroll: true }); }
      else { pendingFocus = '[data-search-form] input'; location.hash = '#/search'; }
    }
    var photo = e.target.closest('[data-lightbox]');
    if (photo) { var m = currentModel(); if (m) openLightbox(m.md || [], Number(photo.dataset.lightbox) || 0); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'only-differences') {
      pendingFocus = '#only-differences';
      location.hash = '#/compare' + (e.target.checked ? '?diff=1' : '');
    }
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeLightbox();
    }
  });
  window.addEventListener('storage', function (e) {
    if (e.key === FAV || e.key === CMP) {
      delete memoryLists[e.key];
      if (/^#\/(favorites|compare)/.test(location.hash)) render(true); else syncBadges();
    }
  });
  root.dataset.theme = 'dark';
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  writeList(FAV, favorites());
  writeList(CMP, comparisons());
  window.addEventListener('hashchange', function () { render(false); });
  render(false);
})();
