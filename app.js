(function () {
  "use strict";

  var FLAG_KEY = "ca-review:will-retry";
  var DEFAULT_SET = "past";

  var SETS = [
    { id: "past", file: "data/problems/past.json", label: "往年真题" },
    { id: "ca1_1119", file: "data/problems/ca1_1119.json", label: "CA1 1119" },
    { id: "exercises", file: "data/problems/exercises.json", label: "习题课" }
  ];

  var ANSWER_FILES = {
    past: "data/answers/past.json",
    ca1_1119: "data/answers/ca1_1119.json",
    exercises: "data/answers/exercises.json"
  };

  var CARD_FILES = [
    "data/methods/01-ieee754-half.md",
    "data/methods/02-sequential-design-t-rom.md",
    "data/methods/03-combinational-andor-mux.md",
    "data/methods/04-sequential-analysis.md",
    "data/methods/05-read-circuit-function.md",
    "data/methods/06-simplify-nand-nor-pos.md",
    "data/methods/07-number-systems.md"
  ];

  var TYPE_LABELS = {
    "ieee754-half": "IEEE 754 半精度",
    "sequential-design-t-rom": "时序设计（触发器 + ROM）",
    "combinational-andor-mux": "组合电路 / 与或 / MUX",
    "sequential-analysis": "时序分析",
    "read-circuit-function": "读电路写函数",
    "simplify-nand-nor-pos": "化简 / 全与非与或非 / 标准 POS",
    "number-systems": "数制与编码"
  };

  var SYMBOLS = {
    times: "×",
    neq: "≠",
    ne: "≠",
    le: "≤",
    ge: "≥",
    pm: "±",
    infty: "∞",
    oplus: "⊕",
    odot: "⊙",
    cdot: "·",
    quad: "\u2003",
    qquad: "\u2003\u2003",
    Leftrightarrow: "⇔",
    ldots: "…",
    cdots: "⋯",
    dots: "…",
    sim: "∼",
    prod: "∏",
    sum: "∑",
    in: "∈",
    to: "→",
    rightarrow: "→",
    lfloor: "⌊",
    rfloor: "⌋",
    log: "log"
  };

  var app = document.getElementById("app");
  var cache = { sets: {}, answers: {}, cards: null };
  var renderGen = 0;

  if ("scrollRestoration" in history) history.scrollRestoration = "manual";

  function asset(path) {
    return new URL(path, document.baseURI).href;
  }

  function escapeHtml(text) {
    return String(text == null ? "" : text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function scrubText(text) {
    return String(text == null ? "" : text)
      .replace(/D:\\大学\\CA\\/g, "")
      .replace(/（见 data\/answers\/[^）]+）/g, "")
      .replace(/；?答案另存于 data\/answers\/[^。]*。?/g, "。")
      .replace(/练习时请用 drill\.py 抽题，写完再核对答案。/g, "")
      .replace(/见配图 figures\/\S+/g, "见上方配图")
      .replace(/。{2,}/g, "。")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
  }

  function loadFlags() {
    try {
      var raw = localStorage.getItem(FLAG_KEY);
      var list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list : [];
    } catch (err) {
      return [];
    }
  }

  function saveFlags(ids) {
    try {
      localStorage.setItem(FLAG_KEY, JSON.stringify(ids));
    } catch (err) {
      /* private mode or full storage: the mark just won't persist */
    }
  }

  function isFlagged(id) {
    return loadFlags().indexOf(id) !== -1;
  }

  function toggleFlag(id) {
    var cur = loadFlags();
    var i = cur.indexOf(id);
    if (i === -1) cur.push(id);
    else cur.splice(i, 1);
    saveFlags(cur);
    return i === -1;
  }

  async function getJson(path) {
    var res = await fetch(asset(path));
    if (!res.ok) {
      var err = new Error("载入失败（" + res.status + "）");
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function getText(path) {
    var res = await fetch(asset(path));
    if (!res.ok) {
      var err = new Error("载入失败（" + res.status + "）");
      err.status = res.status;
      throw err;
    }
    return res.text();
  }

  function latexToHtml(src) {
    var i = 0;
    function parseSeq(stopChar) {
      var out = "";
      while (i < src.length && src.charAt(i) !== stopChar) {
        var ch = src.charAt(i);
        if (ch === "{") {
          i += 1;
          out += parseSeq("}");
          if (src.charAt(i) === "}") i += 1;
          continue;
        }
        if (ch === "^" || ch === "_") {
          var tag = ch === "^" ? "sup" : "sub";
          i += 1;
          var inner = "";
          if (src.charAt(i) === "{") {
            i += 1;
            inner = parseSeq("}");
            if (src.charAt(i) === "}") i += 1;
          } else if (src.charAt(i) === "\\") {
            inner = parseAtom();
          } else if (i < src.length) {
            inner = src.charAt(i);
            i += 1;
          }
          out += "<" + tag + ">" + inner + "</" + tag + ">";
          continue;
        }
        if (ch === "\\") {
          out += parseAtom();
          continue;
        }
        out += ch;
        i += 1;
      }
      return out;
    }
    function parseAtom() {
      i += 1;
      var n = src.charAt(i);
      if (n === "," ) { i += 1; return "\u2009"; }
      if (n === " " || n === ";" || n === "!") { i += 1; return n === " " ? " " : ""; }
      if (n === "{" || n === "}") { i += 1; return n; }
      var name = "";
      while (i < src.length && /[A-Za-z]/.test(src.charAt(i))) {
        name += src.charAt(i);
        i += 1;
      }
      if (!name) return "";
      if (name === "overline" || name === "text" || name === "mathrm" || name === "mathbf") {
        if (src.charAt(i) === "{") {
          i += 1;
          var body = parseSeq("}");
          if (src.charAt(i) === "}") i += 1;
          if (name === "overline") return '<span class="over">' + body + "</span>";
          return body;
        }
      }
      if (Object.prototype.hasOwnProperty.call(SYMBOLS, name)) return SYMBOLS[name];
      return name;
    }
    return parseSeq("");
  }

  function renderLatex(escaped) {
    var s = escaped.replace(/\\\(([\s\S]*?)\\\)/g, function (_, inner) {
      return '<span class="math">' + latexToHtml(inner) + "</span>";
    });
    if (s.indexOf("\\") === -1) return s;
    return s.split(/(<[^>]+>)/).map(function (part) {
      if (!part || part.charAt(0) === "<") return part;
      return latexToHtml(part);
    }).join("");
  }

  function formatInline(raw) {
    var codes = [];
    var s = String(raw == null ? "" : raw).replace(/`([^`]+)`/g, function (_, code) {
      codes.push(code);
      return "\u0000C" + (codes.length - 1) + "\u0000";
    });
    s = escapeHtml(s);
    s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    s = renderLatex(s);
    s = s.replace(/\u0000C(\d+)\u0000/g, function (_, n) {
      return "<code>" + escapeHtml(codes[Number(n)]) + "</code>";
    });
    return s;
  }

  function plainTitle(text) {
    return String(text || "")
      .replace(/\\\(|\\\)|\\\[|\\\]/g, "")
      .replace(/\\overline\{([^}]*)\}/g, "$1")
      .replace(/\\[A-Za-z]+/g, "")
      .replace(/[{}_^]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function splitRow(line) {
    var s = line.trim();
    if (s.charAt(0) === "|") s = s.slice(1);
    if (s.charAt(s.length - 1) === "|") s = s.slice(0, -1);
    return s.split("|").map(function (cell) { return cell.trim(); });
  }

  function isSepRow(line) {
    return /^\|?\s*:?-{3,}/.test(line.trim()) && line.indexOf("|") !== -1;
  }

  function renderTable(rows) {
    var parsed = rows.map(splitRow);
    var header = null;
    var body = parsed;
    if (parsed.length > 1 && isSepRow(rows[1])) {
      header = parsed[0];
      body = parsed.slice(2);
    }
    var html = '<div class="table-scroll" tabindex="0" role="region" aria-label="表格可横向滚动"><table>';
    if (header) {
      html += "<thead><tr>" + header.map(function (cell) {
        return "<th scope=\"col\">" + formatInline(cell) + "</th>";
      }).join("") + "</tr></thead>";
    }
    html += "<tbody>" + body.map(function (row) {
      return "<tr>" + row.map(function (cell) {
        return "<td>" + formatInline(cell) + "</td>";
      }).join("") + "</tr>";
    }).join("") + "</tbody></table></div>";
    return html;
  }

  function renderMarkdown(md) {
    var lines = String(md || "").replace(/\r\n/g, "\n").split("\n");
    var i = 0;
    var out = [];
    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i += 1; continue; }
      if (line.trim() === "\\[") {
        var buf = [];
        i += 1;
        while (i < lines.length && lines[i].trim() !== "\\]") {
          buf.push(lines[i].trim());
          i += 1;
        }
        if (i < lines.length && lines[i].trim() === "\\]") i += 1;
        out.push('<p class="formula">' + formatInline(buf.join(" ")) + "</p>");
        continue;
      }
      if (line.trim().charAt(0) === "|") {
        var table = [];
        while (i < lines.length && lines[i].trim().charAt(0) === "|") {
          table.push(lines[i]);
          i += 1;
        }
        out.push(renderTable(table));
        continue;
      }
      var heading = /^(#{1,4})\s+(.*)$/.exec(line);
      if (heading) {
        var level = Math.min(heading[1].length + 1, 6);
        out.push("<h" + level + ">" + formatInline(heading[2]) + "</h" + level + ">");
        i += 1;
        continue;
      }
      if (/^[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
          items.push("<li>" + formatInline(lines[i].replace(/^[-*]\s+/, "")) + "</li>");
          i += 1;
        }
        out.push("<ul>" + items.join("") + "</ul>");
        continue;
      }
      if (/^\d+\.\s+/.test(line)) {
        var numbered = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
          var text = lines[i].replace(/^\d+\.\s+/, "");
          i += 1;
          var nested = [];
          while (i < lines.length && /^\s+[-*]\s+/.test(lines[i])) {
            nested.push("<li>" + formatInline(lines[i].replace(/^\s+[-*]\s+/, "")) + "</li>");
            i += 1;
          }
          var item = "<li>" + formatInline(text);
          if (nested.length) item += "<ul>" + nested.join("") + "</ul>";
          item += "</li>";
          numbered.push(item);
        }
        out.push("<ol>" + numbered.join("") + "</ol>");
        continue;
      }
      out.push("<p>" + formatInline(line.trim()) + "</p>");
      i += 1;
    }
    return out.join("\n");
  }

  function parseFrontmatter(md) {
    var text = String(md || "").replace(/^\uFEFF/, "");
    if (text.slice(0, 3) !== "---") return { meta: {}, body: text };
    var end = text.indexOf("\n---", 3);
    if (end === -1) return { meta: {}, body: text };
    var meta = {};
    text.slice(3, end).split("\n").forEach(function (row) {
      var cut = row.indexOf(":");
      if (cut === -1) return;
      meta[row.slice(0, cut).trim()] = row.slice(cut + 1).trim();
    });
    return { meta: meta, body: text.slice(end + 4).replace(/^\n/, "") };
  }

  function parseHash() {
    var hash = location.hash || "#/";
    if (hash.charAt(0) === "#") hash = hash.slice(1);
    if (!hash || hash.charAt(0) !== "/") hash = "/" + (hash || "");
    return hash.split("/").filter(Boolean).map(function (part) {
      try { return decodeURIComponent(part); }
      catch (err) { return part; }
    });
  }

  function setHomeHash(setId) {
    if (!setId || setId === DEFAULT_SET) return "#/";
    return "#/set/" + encodeURIComponent(setId);
  }

  var currentTab = null;
  var crossfadeTab = false;
  var fadeArmed = false;
  var pendingNavParts = null;
  var TAB_MS = 200;
  var setSlide = false;
  var shownSetId = null;
  var lastParts = null;
  var pageMotion = null;
  var PAGE_MS = 250;

  function tabOf(parts) {
    var head = parts[0] || "";
    if (head === "cards") return "cards";
    if (head === "search") return "search";
    return "practice";
  }

  function prefersReducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function updateNav(parts) {
    var head = parts[0] || "";
    var onCards = head === "cards";
    var onSearch = head === "search";
    var links = document.querySelectorAll(".tabbar a[data-nav]");
    for (var i = 0; i < links.length; i++) {
      var key = links[i].getAttribute("data-nav");
      var current = (key === "cards" && onCards) || (key === "search" && onSearch) || (key === "practice" && !onCards && !onSearch);
      if (current) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
  }

  function viewRoot() {
    return app.querySelector(".tab-layer-in") || app.querySelector(".page-in") || app;
  }

  function partsKind(parts) {
    if (!parts || !parts.length || parts[0] === "set") return { kind: "practice", id: "" };
    if (parts[0] === "q" && parts[1]) return { kind: "question", id: parts[1] };
    if (parts[0] === "cards" && parts[1]) return { kind: "card", id: parts[1] };
    if (parts[0] === "cards") return { kind: "cards", id: "" };
    if (parts[0] === "search") return { kind: "search", id: "" };
    return { kind: "practice", id: "" };
  }

  function isDetail(kind) {
    return kind === "question" || kind === "card";
  }

  function questionDelta(prevId, nextId) {
    var keys = Object.keys(cache.sets);
    for (var s = 0; s < keys.length; s++) {
      var probs = (cache.sets[keys[s]] && cache.sets[keys[s]].problems) || [];
      var a = -1;
      var b = -1;
      for (var i = 0; i < probs.length; i++) {
        if (probs[i].id === prevId) a = i;
        if (probs[i].id === nextId) b = i;
      }
      if (a !== -1 && b !== -1) return b - a;
    }
    return 0;
  }

  function pageDirection(prevParts, nextParts) {
    var prev = partsKind(prevParts);
    var next = partsKind(nextParts);
    if (prev.kind === "question" && next.kind === "question") {
      var delta = questionDelta(prev.id, next.id);
      if (delta > 0) return "forward";
      if (delta < 0) return "back";
      return null;
    }
    if (!isDetail(prev.kind) && isDetail(next.kind)) return "forward";
    if (isDetail(prev.kind) && !isDetail(next.kind)) return "back";
    if (isDetail(prev.kind) && isDetail(next.kind)) return "forward";
    return null;
  }

  function showStatus(html) {
    if (fadeArmed) return;
    app.innerHTML = html;
  }

  function unwrapLayer(token, incomingSelector) {
    if (token !== renderGen) return;
    var liveIn = app.querySelector(incomingSelector);
    if (!liveIn) return;
    var liveOut = incomingSelector === ".tab-layer-in"
      ? app.querySelector(".tab-layer-out")
      : app.querySelector(".page-out");
    if (liveOut) liveOut.remove();
    while (liveIn.firstChild) app.insertBefore(liveIn.firstChild, liveIn);
    liveIn.remove();
    app.classList.remove("tab-fading");
    app.classList.remove("page-sliding");
    app.classList.remove("is-anim");
    app.classList.remove("dir-forward");
    app.classList.remove("dir-back");
    app.style.minHeight = "";
    app.style.pointerEvents = "";
    var bar = document.querySelector(".tabbar");
    if (bar) bar.classList.remove("is-switching");
  }

  function finishTabLayers(token) {
    unwrapLayer(token, ".tab-layer-in");
  }

  function finishPageSlide(token) {
    unwrapLayer(token, ".page-in");
  }

  function commitView(html, gen) {
    if (gen !== renderGen) return false;
    var tabFade = fadeArmed;
    var slide = pageMotion;
    fadeArmed = false;
    pageMotion = null;
    var bar = document.querySelector(".tabbar");
    if (!tabFade && !slide) {
      if (bar) bar.classList.remove("is-switching");
      app.classList.remove("tab-fading");
      app.classList.remove("page-sliding");
      app.classList.remove("is-anim");
      app.style.minHeight = "";
      app.style.pointerEvents = "";
      app.innerHTML = html;
      if (pendingNavParts) {
        updateNav(pendingNavParts);
        pendingNavParts = null;
      }
      return true;
    }
    var previous = app.innerHTML;
    var hold = app.offsetHeight;
    app.style.pointerEvents = "";
    app.classList.remove("tab-fading");
    app.classList.remove("page-sliding");
    app.classList.remove("is-anim");
    app.classList.remove("dir-forward");
    app.classList.remove("dir-back");
    if (tabFade) {
      app.style.minHeight = hold + "px";
      app.classList.add("tab-fading");
      app.innerHTML =
        '<div class="tab-layer tab-layer-out" aria-hidden="true">' + previous + "</div>" +
        '<div class="tab-layer tab-layer-in">' + html + "</div>";
      var incoming = app.querySelector(".tab-layer-in");
      var outgoing = app.querySelector(".tab-layer-out");
      if (bar) bar.classList.add("is-switching");
      if (bar) bar.offsetWidth;
      if (incoming) incoming.offsetWidth;
      if (pendingNavParts) {
        updateNav(pendingNavParts);
        pendingNavParts = null;
      }
      if (outgoing) outgoing.classList.add("is-gone");
      if (incoming) incoming.classList.add("is-shown");
      scrollTop();
      window.setTimeout(function () { finishTabLayers(gen); }, TAB_MS + 40);
      return true;
    }
    app.classList.add("page-sliding");
    app.classList.add(slide === "back" ? "dir-back" : "dir-forward");
    app.innerHTML =
      '<div class="page-layer page-out" aria-hidden="true">' + previous + "</div>" +
      '<div class="page-layer page-in ' + (slide === "back" ? "from-left" : "from-right") + '">' + html + "</div>";
    var pageIn = app.querySelector(".page-in");
    if (pageIn) pageIn.offsetWidth;
    app.classList.add("is-anim");
    scrollTop();
    window.setTimeout(function () { finishPageSlide(gen); }, PAGE_MS + 40);
    return true;
  }

  function scrollTop() {
    window.scrollTo(0, 0);
  }

  async function loadSet(setId) {
    if (cache.sets[setId]) return cache.sets[setId];
    var spec = null;
    for (var i = 0; i < SETS.length; i++) {
      if (SETS[i].id === setId) spec = SETS[i];
    }
    if (!spec) throw new Error("没有这套题。");
    var data = await getJson(spec.file);
    var problems = (data.problems || []).map(function (p) {
      return {
        id: p.id,
        type: p.type,
        type_label: TYPE_LABELS[p.type] || p.type || "",
        source: scrubText(p.source || ""),
        points: p.points || 0,
        has_circuit: !!p.has_circuit,
        figure: p.figure || "",
        circuit: scrubText(p.circuit || ""),
        question: scrubText(p.question || ""),
        _set: spec.id,
        set_label: spec.label
      };
    });
    var pack = {
      id: spec.id,
      label: spec.label,
      note: scrubText(data.note || ""),
      problems: problems
    };
    cache.sets[setId] = pack;
    return pack;
  }

  async function loadAllSets() {
    var out = [];
    for (var i = 0; i < SETS.length; i++) out.push(await loadSet(SETS[i].id));
    return out;
  }

  async function findProblem(id) {
    var sets = await loadAllSets();
    for (var s = 0; s < sets.length; s++) {
      var list = sets[s].problems;
      for (var i = 0; i < list.length; i++) {
        if (list[i].id === id) {
          return { problem: list[i], pack: sets[s], index: i };
        }
      }
    }
    var err = new Error("没有这道题。");
    err.status = 404;
    throw err;
  }

  async function loadAnswers(setId) {
    if (cache.answers[setId]) return cache.answers[setId];
    var data = await getJson(ANSWER_FILES[setId]);
    cache.answers[setId] = data;
    return data;
  }

  function searchBlob(card) {
    return [
      card.title,
      card.type_label,
      card.exam_type,
      card.ca1_ref,
      card.body
    ].join("\n").toLowerCase();
  }

  async function loadCards() {
    if (cache.cards) return cache.cards;
    var cards = [];
    for (var i = 0; i < CARD_FILES.length; i++) {
      var raw = await getText(CARD_FILES[i]);
      var parsed = parseFrontmatter(raw);
      var meta = parsed.meta;
      var exam = meta.exam_type || "";
      var card = {
        id: exam,
        title: meta.title || exam,
        exam_type: exam,
        type_label: TYPE_LABELS[exam] || exam,
        ca1_ref: meta.ca1_ref || "",
        textbook: meta.textbook || "",
        html: renderMarkdown(parsed.body),
        body: parsed.body
      };
      card.search = searchBlob(card);
      cards.push(card);
    }
    cache.cards = cards;
    return cards;
  }

  function figureUrl(figure) {
    if (!figure) return "";
    var name = String(figure).split(/[/\\]/).pop();
    if (!name || !/^[\w.-]+$/.test(name)) return "";
    return asset("data/problems/figures/" + name);
  }

  function renderSwitcher(sets, currentId) {
    return '<div class="set-switch" role="tablist" aria-label="题库分组">' + sets.map(function (s) {
      var selected = s.id === currentId;
      return '<button type="button" role="tab" data-set="' + escapeHtml(s.id) + '"' +
        (selected ? ' aria-selected="true"' : ' aria-selected="false"') +
        '><span class="set-name">' + escapeHtml(s.label) + '</span>' +
        '<span class="set-count">' + s.problems.length + " 题</span></button>";
    }).join("") + "</div>";
  }

  function bindSwitcher() {
    var box = viewRoot().querySelector(".set-switch");
    if (!box) return;
    box.addEventListener("click", function (ev) {
      var btn = ev.target.closest("button[data-set]");
      if (!btn) return;
      var next = btn.getAttribute("data-set");
      if (!next || next === shownSetId) return;
      setSlide = true;
      location.hash = setHomeHash(next);
    });
  }

  function bindHomeActions(ids) {
    var root = viewRoot();
    var start = root.querySelector("#btn-start");
    var random = root.querySelector("#btn-random");
    if (start) {
      start.onclick = function () {
        if (ids[0]) location.hash = "#/q/" + encodeURIComponent(ids[0]);
      };
    }
    if (random) {
      random.onclick = function () {
        if (!ids.length) return;
        var pick = ids[Math.floor(Math.random() * ids.length)];
        location.hash = "#/q/" + encodeURIComponent(pick);
      };
    }
  }

  function updateSetSelection(currentId) {
    var buttons = viewRoot().querySelectorAll(".set-switch button[data-set]");
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute("data-set") === currentId;
      buttons[i].setAttribute("aria-selected", on ? "true" : "false");
    }
  }

  function setListHtml(pack, animate) {
    var items = pack.problems.map(function (p, index) {
      return problemRow(p, index, animate);
    }).join("");
    return '<h3 class="set-heading">' + escapeHtml(pack.label) + "</h3>" + items;
  }

  function paintSetList(pack, animate) {
    var list = viewRoot().querySelector("#set-list");
    if (!list) return;
    list.classList.remove("is-sliding");
    if (animate) {
      list.offsetWidth;
      list.classList.add("is-sliding");
    }
    list.innerHTML = setListHtml(pack, animate);
  }

  function scoreHtml(points) {
    if (!points) return "";
    return '<p class="score">' + escapeHtml(String(points)) + '<span class="score-unit">分</span></p>';
  }

  function paperMark() {
    return '<span class="paper-mark" title="需对照原卷">***</span>';
  }

  function needsPaper(problem) {
    return !!(problem.has_circuit && !figureUrl(problem.figure));
  }

  function problemKicker(p) {
    var bits = [];
    if (p.type_label) bits.push(escapeHtml(p.type_label));
    if (p.has_circuit) bits.push("含电路");
    var text = bits.join(" · ");
    if (!text && !needsPaper(p)) return "";
    return '<div class="problem-kicker">' + text + (needsPaper(p) ? paperMark() : "") + "</div>";
  }

  function problemRow(p, index, animate) {
    var flag = isFlagged(p.id) ? '<span class="flag">会再错</span>' : "";
    var href = "#/q/" + encodeURIComponent(p.id);
    var motion = animate ? ' style="--i:' + index + '"' : "";
    return '<div class="problem"' + motion + ">" +
      '<div class="problem-main">' +
        '<div class="problem-top">' +
          '<div class="problem-title"><strong>第 ' + (index + 1) + " 题</strong>" + flag + "</div>" +
          scoreHtml(p.points) +
        "</div>" +
        problemKicker(p) +
      "</div>" +
      '<a class="go" href="' + href + '" aria-label="开始这题">' +
        '<svg class="go-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l11 6.5-11 6.5z"></path></svg>' +
      "</a>" +
    "</div>";
  }

  function readRow(href, titleHtml) {
    return '<div class="entry">' +
      '<div class="entry-title">' + titleHtml + "</div>" +
      '<a class="btn secondary read" href="' + href + '">阅读</a>' +
    "</div>";
  }

  async function renderHome(setId) {
    var gen = ++renderGen;
    var animateThis = setSlide;
    setSlide = false;
    var wanted = setId || DEFAULT_SET;
    var keepShell = !!(document.querySelector(".practice-home") && document.querySelector("#set-list"));
    if (!keepShell) showStatus('<p class="muted">正在载入题目……</p>');
    try {
      var sets = await loadAllSets();
      if (gen !== renderGen) return;
      var known = sets.some(function (s) { return s.id === wanted; });
      var current = known ? wanted : DEFAULT_SET;
      var pack = null;
      for (var i = 0; i < sets.length; i++) if (sets[i].id === current) pack = sets[i];
      var ids = pack.problems.map(function (p) { return p.id; });
      var animate = animateThis && !prefersReducedMotion() && shownSetId && shownSetId !== current && !!document.querySelector("#set-list");
      if (document.querySelector(".practice-home") && document.querySelector("#set-list")) {
        pageMotion = null;
        updateSetSelection(current);
        paintSetList(pack, animate);
        shownSetId = current;
        bindHomeActions(ids);
        return;
      }
      if (!commitView(
        '<section class="lead practice-home">' +
          '<h2 class="page-title">今日练习</h2>' +
          renderSwitcher(sets, current) +
          '<div class="actions">' +
            '<button type="button" id="btn-start">从第一题开始</button>' +
            '<button type="button" class="secondary" id="btn-random">随机抽一题</button>' +
          "</div>" +
        "</section>" +
        '<section class="work-list set-list" id="set-list">' + setListHtml(pack, false) + "</section>",
        gen)) return;
      shownSetId = current;
      bindSwitcher();
      bindHomeActions(ids);
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">载入失败：' + escapeHtml(err.message) + "</p>", gen);
    }
  }

  function circuitBlock(problem) {
    var fig = figureUrl(problem.figure);
    var html = "";
    if (fig) {
      html += '<div class="circuit-figure"><img src="' + escapeHtml(fig) + '" alt="本题电路图"></div>';
    }
    if (problem.circuit) {
      html += '<div class="circuit"><strong>电路说明</strong>' + escapeHtml(problem.circuit) + "</div>";
    }
    if (needsPaper(problem)) html += '<p class="paper-mark" title="需对照原卷">***</p>';
    return html;
  }

  async function renderQuestion(id) {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入题目……</p>');
    try {
      var found = await findProblem(id);
      if (gen !== renderGen) return;
      var problem = found.problem;
      var ids = found.pack.problems.map(function (p) { return p.id; });
      var idx = found.index;
      var prev = idx > 0 ? ids[idx - 1] : null;
      var next = idx >= 0 && idx < ids.length - 1 ? ids[idx + 1] : null;
      var flagged = isFlagged(problem.id);
      var cardLink = problem.type && TYPE_LABELS[problem.type]
        ? '<a class="btn secondary" href="#/cards/' + encodeURIComponent(problem.type) + '">查看本题步骤卡</a>'
        : "";
      var kickerBits = [];
      if (idx >= 0) kickerBits.push("第 " + (idx + 1) + " / " + ids.length + " 题");
      if (problem.type_label) kickerBits.push(escapeHtml(problem.type_label));
      var leftTri = '<svg class="go-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M16 5.5 5 12l11 6.5z"></path></svg>';
      var rightTri = '<svg class="go-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l11 6.5-11 6.5z"></path></svg>';
      var book = '<svg class="go-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.2c2.3-.7 4.4-.2 6.2 1.3V19c-1.9-1.3-4-1.6-6.2-1"></path><path d="M19.5 6.2c-2.3-.7-4.4-.2-6.2 1.3V19c1.9-1.3 4-1.6 6.2-1"></path><path d="M12 7.6v11.3"></path></svg>';
      if (!commitView(
        '<article class="exam">' +
          '<div class="exam-tools">' +
            '<button type="button" class="add-wrong" id="btn-flag" aria-pressed="' + (flagged ? "true" : "false") + '">加错题</button>' +
          "</div>" +
          '<div class="exam-top">' +
            '<p class="exam-kicker">' + kickerBits.join(" · ") + "</p>" +
            scoreHtml(problem.points) +
          "</div>" +
          '<div class="question">' + escapeHtml(problem.question || "") + "</div>" +
          circuitBlock(problem) +
          '<div id="answer-slot"></div>' +
          '<div class="q-bar">' +
            '<div class="q-bar-main">' +
              '<button type="button" class="btn" id="btn-reveal">核对答案</button>' +
              cardLink +
            "</div>" +
            '<div class="q-bar-nav">' +
              '<button type="button" class="q-icon" id="btn-prev" aria-label="上一题"' + (prev ? "" : " disabled") + ">" + leftTri + "</button>" +
              '<a class="q-icon" id="btn-back" href="' + setHomeHash(problem._set) + '" aria-label="返回目录">' + book + "</a>" +
              '<button type="button" class="q-icon" id="btn-next" aria-label="下一题"' + (next ? "" : " disabled") + ">" + rightTri + "</button>" +
            "</div>" +
          "</div>" +
        "</article>",
        gen)) return;
      var exam = viewRoot().querySelector(".exam");
      var prevBtn = exam.querySelector("#btn-prev");
      var nextBtn = exam.querySelector("#btn-next");
      if (prevBtn && prev) {
        prevBtn.onclick = function () {
          location.hash = "#/q/" + encodeURIComponent(prev);
        };
      }
      if (nextBtn && next) {
        nextBtn.onclick = function () {
          location.hash = "#/q/" + encodeURIComponent(next);
        };
      }
      exam.querySelector("#btn-flag").onclick = function () {
        var now = toggleFlag(problem.id);
        this.setAttribute("aria-pressed", now ? "true" : "false");
      };
      exam.querySelector("#btn-reveal").onclick = function () {
        revealAnswer(problem, gen, exam);
      };
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">' + escapeHtml(err.message) + '</p><p><a href="#/">返回目录</a></p>', gen);
    }
  }

  async function revealAnswer(problem, gen, exam) {
    var root = exam || document;
    var slot = root.querySelector("#answer-slot");
    var btn = root.querySelector("#btn-reveal");
    if (!slot) return;
    if (btn) btn.disabled = true;
    slot.innerHTML = '<p class="muted">正在载入参考解法……</p>';
    try {
      var pack = await loadAnswers(problem._set);
      if (gen !== renderGen) return;
      var ans = pack.answers && pack.answers[problem.id];
      if (!ans) throw new Error("这道题没有可显示的参考解法。");
      slot.innerHTML =
        '<div class="answer-box">' +
          '<p class="notice">参考解法，不是官方答案</p>' +
          '<p class="label">' + escapeHtml(ans.label || "参考解法") + "</p>" +
          '<div class="body">' + escapeHtml(ans.body || "") + "</div>" +
          (pack.disclaimer ? '<p class="disclaimer">' + escapeHtml(pack.disclaimer) + "</p>" : "") +
        "</div>";
      if (btn) btn.textContent = "参考解法已显示";
      var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      slot.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    } catch (err) {
      if (gen !== renderGen) return;
      if (btn) btn.disabled = false;
      slot.innerHTML = '<p class="err">无法显示参考解法：' + escapeHtml(err.message) + "</p>";
    }
  }

  async function renderCards() {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入步骤卡……</p>');
    try {
      var cards = await loadCards();
      if (gen !== renderGen) return;
      var items = cards.map(function (c) {
        return readRow("#/cards/" + encodeURIComponent(c.id), "<strong>" + escapeHtml(plainTitle(c.title)) + "</strong>");
      }).join("");
      commitView(
        '<section class="lead title-only">' +
          '<h2 class="page-title">步骤卡</h2>' +
        "</section>" +
        '<section class="work-list">' + items + "</section>",
        gen);
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">载入失败：' + escapeHtml(err.message) + "</p>", gen);
    }
  }

  async function renderCard(cardId) {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入步骤卡……</p>');
    try {
      var cards = await loadCards();
      var sets = await loadAllSets();
      if (gen !== renderGen) return;
      var card = null;
      for (var i = 0; i < cards.length; i++) if (cards[i].id === cardId) card = cards[i];
      if (!card) throw new Error("没有这张步骤卡。");
      var related = [];
      sets.forEach(function (pack) {
        pack.problems.forEach(function (p) {
          if (p.type === card.exam_type) related.push(p);
        });
      });
      var past = null;
      for (var r = 0; r < related.length; r++) {
        if (related[r]._set === "past") { past = related[r]; break; }
      }
      var pick = past || related[0] || null;
      var jump = pick
        ? '<button type="button" class="span-2" id="btn-jump">' + (past ? "按此题型做一道往年真题" : "按此题型做一道题") + "</button>"
        : '<p class="muted">题库里暂时没有这一题型的题目。</p>';
      if (!commitView(
        '<section class="lead">' +
          '<p class="meta"><span class="tag">步骤卡</span><span>' + escapeHtml(card.type_label) + "</span>" +
            (card.ca1_ref ? "<span>" + escapeHtml(card.ca1_ref) + "</span>" : "") +
          "</p>" +
          '<div class="actions">' + jump +
            '<a class="btn ghost" href="#/cards">全部步骤卡</a>' +
            '<a class="btn ghost" href="#/search">查步骤</a>' +
          "</div>" +
        "</section>" +
        '<div class="prose">' + card.html + "</div>" +
        (card.textbook ? '<p class="muted card-foot">教材参照：' + escapeHtml(card.textbook) + "</p>" : ""),
        gen)) return;
      var btn = viewRoot().querySelector("#btn-jump");
      if (btn && pick) {
        btn.onclick = function () {
          location.hash = "#/q/" + encodeURIComponent(pick.id);
        };
      }
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">' + escapeHtml(err.message) + '</p><p><a href="#/cards">返回步骤卡</a></p>', gen);
    }
  }

  function queryTokens(q) {
    return q.toLowerCase().split(/[\s,，、]+/).filter(Boolean);
  }

  function cardMatches(card, query, examType) {
    if (examType && card.exam_type !== examType) return false;
    var q = query.trim().toLowerCase();
    if (!q) return true;
    var tokens = queryTokens(q);
    if (!tokens.length) return true;
    if (/[、，,]/.test(query) && tokens.length > 1) {
      return tokens.some(function (token) { return card.search.indexOf(token) !== -1; });
    }
    return tokens.every(function (token) { return card.search.indexOf(token) !== -1; });
  }

  function resultList(cards) {
    if (!cards.length) {
      return '<p class="muted">没有找到匹配的步骤卡。可换个关键词，或先看<a href="#/cards">全部步骤卡</a>。</p>';
    }
    return "<h3>检索结果</h3>" + cards.map(function (c) {
      return readRow("#/cards/" + encodeURIComponent(c.id), "<strong>" + escapeHtml(plainTitle(c.title)) + "</strong>");
    }).join("");
  }

  async function renderSearch() {
    var gen = ++renderGen;
    showStatus('<p class="muted">正在载入步骤卡目录……</p>');
    try {
      var cards = await loadCards();
      if (gen !== renderGen) return;
      var chips = cards.map(function (c) {
        return '<button type="button" class="chip" data-type="' + escapeHtml(c.exam_type) + '" aria-pressed="false">' +
          escapeHtml(c.type_label) + "</button>";
      }).join("");
      if (!commitView(
        '<section class="lead">' +
          '<h2 class="page-title">查步骤</h2>' +
          '<div class="chip-row" id="type-chips">' +
            '<button type="button" class="chip" data-type="" aria-pressed="true">全部题型</button>' +
            chips +
          "</div>" +
          '<form class="search-bar" id="search-form" action="#" method="get">' +
            '<label class="sr-only" for="search-q">关键词</label>' +
            '<input type="search" id="search-q" name="q" placeholder="例如：补码、半精度、MUX" autocomplete="off" enterkeyhint="search">' +
            '<button type="submit">检索</button>' +
          "</form>" +
        "</section>" +
        '<section class="work-list" id="search-results"></section>',
        gen)) return;
      var root = viewRoot();
      var input = root.querySelector("#search-q");
      var form = root.querySelector("#search-form");
      var chipBox = root.querySelector("#type-chips");
      var results = root.querySelector("#search-results");
      var currentType = "";
      function run() {
        if (!results || !results.isConnected) return;
        var matched = cards.filter(function (c) {
          return cardMatches(c, input.value || "", currentType);
        });
        results.innerHTML = resultList(matched);
      }
      chipBox.addEventListener("click", function (ev) {
        var btn = ev.target.closest("button[data-type]");
        if (!btn) return;
        currentType = btn.getAttribute("data-type") || "";
        var all = chipBox.querySelectorAll("button[data-type]");
        for (var i = 0; i < all.length; i++) {
          all[i].setAttribute("aria-pressed", all[i] === btn ? "true" : "false");
        }
        run();
      });
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        run();
      });
      input.addEventListener("input", run);
      run();
    } catch (err) {
      if (gen !== renderGen) return;
      commitView('<p class="err">载入失败：' + escapeHtml(err.message) + "</p>", gen);
    }
  }

  function route() {
    var parts = parseHash();
    var nextTab = tabOf(parts);
    var switching = crossfadeTab && currentTab !== null && nextTab !== currentTab && !prefersReducedMotion();
    crossfadeTab = false;
    currentTab = nextTab;
    fadeArmed = switching;
    pageMotion = (!switching && lastParts && !prefersReducedMotion()) ? pageDirection(lastParts, parts) : null;
    lastParts = parts.slice();
    if (switching) {
      pendingNavParts = parts;
      app.style.pointerEvents = "none";
    } else {
      pendingNavParts = null;
      app.style.pointerEvents = "";
      updateNav(parts);
      if (!pageMotion) scrollTop();
    }
    if (!parts.length) return renderHome(DEFAULT_SET);
    if (parts[0] === "set" && parts[1]) return renderHome(parts[1]);
    if (parts[0] === "q" && parts[1]) return renderQuestion(parts[1]);
    if (parts[0] === "cards" && parts[1]) return renderCard(parts[1]);
    if (parts[0] === "cards") return renderCards();
    if (parts[0] === "search") return renderSearch();
    return renderHome(DEFAULT_SET);
  }

  document.querySelector(".tabbar").addEventListener("click", function (ev) {
    var link = ev.target.closest("a[data-nav]");
    if (!link) return;
    if (link.getAttribute("data-nav") === currentTab) return;
    crossfadeTab = true;
  });

  window.addEventListener("hashchange", route);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", route);
  else route();
})();
