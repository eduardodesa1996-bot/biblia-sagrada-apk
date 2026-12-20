/* Bíblia Sagrada — aplicativo cliente (sem servidor).
   Texto bíblico: API pública Bolls.life (https://bolls.life).
   Endpoints usados:
     GET /get-books/<versão>/            -> lista de livros
     GET /get-chapter/<versão>/<livro>/<capítulo>/ -> versículos do capítulo
     GET /get-verse/<versão>/<livro>/<capítulo>/<versículo>/ -> um versículo
     GET /find/<versão>/<termo>/         -> busca em toda a Bíblia
   Nenhum texto bíblico é inventado: todo versículo exibido vem da API
   (ou do cache offline, que também veio da API). As reflexões do devocional
   e as mensagens de motivação são textos originais do app, claramente
   separados do texto bíblico. */
"use strict";

const API = "https://bolls.life";

const VERSIONS = [
  { code: "ARA",  label: "ARA — Almeida Revista e Atualizada", lang: "pt-BR" },
  { code: "NAA",  label: "NAA — Nova Almeida Atualizada", lang: "pt-BR" },
  { code: "NVT",  label: "NVT — Nova Versão Transformadora", lang: "pt-BR" },
  { code: "NTLH", label: "NTLH — Nova Tradução na Linguagem de Hoje", lang: "pt-BR" },
  { code: "VFL",  label: "VFL — Versão Fácil de Ler", lang: "pt-BR" },
  { code: "KJV",  label: "KJV — King James Version", lang: "en-US" },
  { code: "WEB",  label: "WEB — World English Bible", lang: "en-US" },
  { code: "LBLA", label: "LBLA — La Biblia de las Américas", lang: "es-ES" },
];
// A NVI não está na lista: o detentor dos direitos não permite sua
// distribuição gratuita nesta fonte.

/* ---------- armazenamento local ---------- */
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem("biblia." + key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("biblia." + key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  },
};

const state = {
  version: store.get("version", "ARA"),
  book: store.get("book", 43),      // João
  chapter: store.get("chapter", 1),
  fontSize: store.get("fontSize", 19),
  offlineOnly: store.get("offlineOnly", false),
  books: null,                       // lista da versão atual: [{bookid,name,chapters}]
  verses: [],                        // versículos do capítulo aberto
  highlights: store.get("highlights", {}), // {"ARA|43|1|1": "yellow"}
  saved: store.get("saved", []),           // ["ARA|43|1|1", ...]
  notes: store.get("notes", {}),           // {"ARA|43|1|1": "texto"}
  planDone: store.get("planDone", {}),     // {planoId: {dia: true}}
  offlineBooks: store.get("offlineBooks", {}), // {"ARA|43": {cap: [verses]}}
  currentVerse: null,                // {book, chapter, verse, text, ref}
};

/* ---------- utilidades ---------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const stripTags = (s) => String(s ?? "").replace(/<[^>]*>/g, "");
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.classList.remove("hidden");
  clearTimeout(t._timer); t._timer = setTimeout(() => t.classList.add("hidden"), 2800);
}
function dayOfYear(d) {
  const start = new Date(d.getFullYear(), 0, 0);
  return Math.floor((d - start) / 86400000);
}
function refKey(version, book, chapter, verse) { return [version, book, chapter, verse].join("|"); }
function bookName(bookid) {
  const list = state.books || (window.BOOKS_FALLBACK && window.BOOKS_FALLBACK[state.version]) || [];
  const b = list.find((x) => (x.bookid || x[0]) === bookid);
  if (!b) return "Livro " + bookid;
  return b.name || b[1];
}
function bookChapters(bookid) {
  const list = state.books || (window.BOOKS_FALLBACK && window.BOOKS_FALLBACK[state.version]) || [];
  const b = list.find((x) => (x.bookid || x[0]) === bookid);
  return b ? (b.chapters || b[2]) : 1;
}
function verseLang() {
  const v = VERSIONS.find((x) => x.code === state.version);
  return v ? v.lang : "pt-BR";
}
function updateOfflineBadge() {
  $("offlineBadge").classList.toggle("hidden", navigator.onLine && !state.offlineOnly);
}
window.addEventListener("online", updateOfflineBadge);
window.addEventListener("offline", updateOfflineBadge);

/* ---------- livros (API + fallback verificado) ---------- */
async function loadBooks() {
  const cached = store.get("books." + state.version, null);
  if (cached && cached.length === 66) { state.books = cached; return; }
  try {
    const res = await fetch(`${API}/get-books/${state.version}/`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    const canon = data.filter((b) => b.bookid >= 1 && b.bookid <= 66);
    if (canon.length !== 66) throw new Error("lista incompleta");
    state.books = canon;
    store.set("books." + state.version, canon);
  } catch (e) {
    // Sem internet: usa a lista verificada embutida no app (só metadados).
    const fb = window.BOOKS_FALLBACK && window.BOOKS_FALLBACK[state.version];
    state.books = fb ? fb.map(([bookid, name, chapters]) => ({ bookid, name, chapters })) : [];
  }
}

function fillSelectors() {
  const vs = $("versionSelect");
  vs.innerHTML = VERSIONS.map((v) => `<option value="${v.code}">${esc(v.label)}</option>`).join("");
  vs.value = state.version;
  const bs = $("bookSelect");
  bs.innerHTML = (state.books || []).map((b) => `<option value="${b.bookid}">${esc(b.name)}</option>`).join("");
  bs.value = String(state.book);
  fillChapters();
}
function fillChapters() {
  const cs = $("chapterSelect");
  const n = bookChapters(state.book);
  cs.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
  cs.value = String(Math.min(state.chapter, n));
}

/* ---------- leitura do capítulo ---------- */
async function fetchChapter(version, book, chapter) {
  const res = await fetch(`${API}/get-chapter/${version}/${book}/${chapter}/`);
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.json(); // [{verse, text}]
}
function offlineChapter(version, book, chapter) {
  const b = state.offlineBooks[`${version}|${book}`];
  return b ? (b[String(chapter)] || b[chapter] || null) : null;
}

async function loadChapter() {
  const status = $("chapterStatus");
  const box = $("chapterText");
  $("chapterTitle").textContent = `${bookName(state.book)} ${state.chapter}`;
  store.set("version", state.version); store.set("book", state.book); store.set("chapter", state.chapter);
  status.textContent = "Carregando…";
  box.innerHTML = "";
  let verses = null; let fromOffline = false;
  if (state.offlineOnly) {
    verses = offlineChapter(state.version, state.book, state.chapter);
    if (!verses) { status.textContent = "Este capítulo não está baixado. Desative o modo offline ou baixe o livro."; return; }
    fromOffline = true;
  } else {
    try {
      verses = await fetchChapter(state.version, state.book, state.chapter);
      state.offlineBooks[`${state.version}|${state.book}`] = state.offlineBooks[`${state.version}|${state.book}`] || {};
      // guarda o último capítulo lido para abrir sem internet
      state.offlineBooks[`${state.version}|${state.book}`][state.chapter] = verses;
      store.set("offlineBooks", state.offlineBooks);
    } catch (e) {
      verses = offlineChapter(state.version, state.book, state.chapter);
      if (verses) { fromOffline = true; }
      else { status.textContent = "Sem conexão e sem cópia offline deste capítulo. Verifique a internet e tente de novo."; return; }
    }
  }
  state.verses = verses;
  status.textContent = fromOffline ? "Lendo cópia offline." : "";
  box.innerHTML = verses.map((v) => {
    const key = refKey(state.version, state.book, state.chapter, v.verse);
    const hl = state.highlights[key] || "";
    const hasNote = !!state.notes[key];
    return `<p data-verse="${v.verse}" class="${hl ? "hl-" + hl : ""}${hasNote ? " has-note" : ""}"><span class="verse-num">${v.verse}</span>${esc(stripTags(v.text))}</p>`;
  }).join("");
  box.querySelectorAll("p").forEach((p) => p.addEventListener("click", () => openVerseSheet(Number(p.dataset.verse))));
  $("prevChapter").disabled = state.chapter <= 1;
  $("nextChapter").disabled = state.chapter >= bookChapters(state.book);
}

function goChapter(delta) {
  const n = bookChapters(state.book);
  let ch = state.chapter + delta;
  if (ch < 1) {
    if (state.book > 1) { state.book -= 1; ch = bookChapters(state.book); } else return;
  } else if (ch > n) {
    if (state.book < 66) { state.book += 1; ch = 1; } else return;
  }
  state.chapter = ch; fillSelectors(); loadChapter();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- folha de ações do versículo ---------- */
function openVerseSheet(verseNum) {
  const v = state.verses.find((x) => x.verse === verseNum);
  if (!v) return;
  const text = stripTags(v.text);
  state.currentVerse = { book: state.book, chapter: state.chapter, verse: verseNum, text };
  const key = refKey(state.version, state.book, state.chapter, verseNum);
  $("verseSheetRef").textContent = `${bookName(state.book)} ${state.chapter}:${verseNum} (${state.version})`;
  $("verseSheetText").textContent = text;
  $("verseNote").value = state.notes[key] || "";
  $("btnSaveVerse").textContent = state.saved.includes(key) ? "✓ Versículo salvo" : "Salvar versículo";
  $("verseSheet").classList.remove("hidden");
}
function closeVerseSheet() { $("verseSheet").classList.add("hidden"); stopSpeech(); }

function currentKey() {
  const c = state.currentVerse; if (!c) return null;
  return refKey(state.version, c.book, c.chapter, c.verse);
}

/* ---------- voz (Text-to-Speech do aparelho) ---------- */
function speakText(text, lang) {
  if (!("speechSynthesis" in window)) { toast("Este aparelho não oferece leitura em voz alta."); return; }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang || verseLang();
  u.rate = Number($("ttsRate").value || 1);
  u.onend = () => { $("btnListen").classList.remove("hidden"); $("btnStopListen").classList.add("hidden"); };
  window.speechSynthesis.speak(u);
}
function stopSpeech() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  $("btnListen").classList.remove("hidden"); $("btnStopListen").classList.add("hidden");
}
function listenChapter() {
  if (!state.verses.length) return;
  if (!("speechSynthesis" in window)) { toast("Este aparelho não oferece leitura em voz alta."); return; }
  const text = `${bookName(state.book)}, capítulo ${state.chapter}. ` +
    state.verses.map((v) => `Versículo ${v.verse}. ${stripTags(v.text)}`).join(" ");
  $("btnListen").classList.add("hidden"); $("btnStopListen").classList.remove("hidden");
  speakText(text, verseLang());
}

/* ---------- busca ---------- */
async function doSearch(term) {
  const status = $("searchStatus"); const list = $("searchResults");
  list.innerHTML = ""; status.textContent = "Buscando em toda a Bíblia…";
  try {
    const res = await fetch(`${API}/find/${state.version}/${encodeURIComponent(term)}/`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!data.length) { status.textContent = "Nenhum resultado para “" + term + "”."; return; }
    status.textContent = `${data.length} resultado(s) — toque para abrir o capítulo.`;
    list.innerHTML = data.slice(0, 60).map((r) => {
      const bname = bookName(r.book);
      return `<li data-book="${r.book}" data-chapter="${r.chapter}"><p class="ref">${esc(bname)} ${r.chapter}:${r.verse} (${esc(r.translation || state.version)})</p><p class="txt">${r.text}</p></li>`;
    }).join("");
    list.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
      state.book = Number(li.dataset.book); state.chapter = Number(li.dataset.chapter);
      fillSelectors(); loadChapter(); switchTab("ler");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }));
  } catch (e) {
    status.textContent = "A busca precisa de internet. Verifique a conexão e tente de novo.";
  }
}

/* ---------- baixar livro para offline ---------- */
async function downloadBook() {
  const n = bookChapters(state.book);
  const name = bookName(state.book);
  const status = $("chapterStatus");
  const key = `${state.version}|${state.book}`;
  const saved = {};
  status.textContent = `Baixando ${name} (0/${n} capítulos)…`;
  for (let ch = 1; ch <= n; ch++) {
    try { saved[ch] = await fetchChapter(state.version, state.book, ch); }
    catch (e) { status.textContent = `Falha ao baixar o capítulo ${ch}. Verifique a internet.`; return; }
    if (ch % 5 === 0 || ch === n) status.textContent = `Baixando ${name} (${ch}/${n} capítulos)…`;
  }
  state.offlineBooks[key] = saved;
  if (!store.set("offlineBooks", state.offlineBooks)) {
    status.textContent = "O livro é grande demais para o espaço disponível neste aparelho.";
    delete state.offlineBooks[key];
    return;
  }
  status.textContent = `${name} disponível offline.`;
  toast(`${name} baixado para ler offline.`);
  renderSaved();
}

/* ---------- planos de leitura ---------- */
function distributeChapters(readings, days) {
  // readings: [{book, chapter}] em ordem; distribui em `days` dias.
  const per = Math.ceil(readings.length / days);
  const out = [];
  for (let d = 0; d < days; d++) {
    const slice = readings.slice(d * per, (d + 1) * per);
    if (slice.length) out.push({ day: d + 1, readings: slice });
  }
  return out;
}
function allChapters(bookIds) {
  const out = [];
  for (const id of bookIds) {
    const n = bookChapters(id);
    for (let c = 1; c <= n; c++) out.push({ book: id, chapter: c });
  }
  return out;
}
function getPlans() {
  const fb = window.BOOKS_FALLBACK[state.version] || window.BOOKS_FALLBACK.ARA;
  const chaptersOf = (id) => { const b = fb.find((x) => x[0] === id); return b ? b[2] : 0; };
  const range = (a, b) => { const r = []; for (let i = a; i <= b; i++) r.push(i); return r; };
  const list = (ids) => { const o = []; ids.forEach((id) => { for (let c = 1; c <= chaptersOf(id); c++) o.push({ book: id, chapter: c }); }); return o; };
  return [
    { id: "ano", title: "A Bíblia em 1 ano", desc: "Toda a Bíblia, do Gênesis ao Apocalipse, em 365 dias.", days: distributeChapters(list(range(1, 66)), 365) },
    { id: "nt90", title: "Novo Testamento em 90 dias", desc: "Mateus a Apocalipse em 3 meses.", days: distributeChapters(list(range(40, 66)), 90) },
    { id: "evangelhos40", title: "Os Evangelhos em 40 dias", desc: "Mateus, Marcos, Lucas e João em 40 dias.", days: distributeChapters(list([40, 41, 42, 43]), 40) },
    { id: "salmos30", title: "Salmos e Provérbios em 30 dias", desc: "Um mês de sabedoria e louvor.", days: distributeChapters(list([19, 20]), 30) },
  ];
}
function planProgress(plan) {
  const done = state.planDone[plan.id] || {};
  const total = plan.days.length;
  const n = plan.days.filter((d) => done[d.day]).length;
  return { done: n, total, pct: total ? Math.round((n / total) * 100) : 0 };
}
function renderPlans() {
  const wrap = $("plansList");
  wrap.innerHTML = getPlans().map((p) => {
    const pr = planProgress(p);
    return `<div class="plan-card"><h3>${esc(p.title)}</h3><p>${esc(p.desc)}</p>
      <div class="progress"><span style="width:${pr.pct}%"></span></div>
      <p>${pr.done} de ${pr.total} dias • ${pr.pct}%</p>
      <button class="btn btn-primary" data-plan="${p.id}" type="button">Ver plano</button></div>`;
  }).join("");
  wrap.querySelectorAll("[data-plan]").forEach((b) => b.addEventListener("click", () => showPlan(b.dataset.plan)));
}
function showPlan(planId) {
  const plan = getPlans().find((p) => p.id === planId);
  if (!plan) return;
  const detail = $("planDetail");
  detail.classList.remove("hidden");
  const done = state.planDone[plan.id] || {};
  detail.innerHTML = `<h3>${esc(plan.title)}</h3>
    <p class="hint">Toque num dia para ler. Toque no círculo para marcar o dia como concluído.</p>
    ${plan.days.map((d) => {
      const label = d.readings.map((r) => `${bookName(r.book)} ${r.chapter}`).join(" • ");
      return `<div class="day-row ${done[d.day] ? "done" : ""}" data-day="${d.day}">
        <span class="day-check">${done[d.day] ? "✓" : ""}</span>
        <span class="day-title"><strong>Dia ${d.day}</strong> — ${esc(label)}</span>
      </div>`;
    }).join("")}
    <button class="btn btn-ghost" id="btnClosePlan" type="button" style="margin-top:12px">Fechar plano</button>`;
  detail.querySelectorAll(".day-row").forEach((row) => row.addEventListener("click", (ev) => {
    const day = Number(row.dataset.day);
    const d = plan.days.find((x) => x.day === day);
    if (ev.target.classList.contains("day-check")) {
      state.planDone[plan.id] = state.planDone[plan.id] || {};
      state.planDone[plan.id][day] = !state.planDone[plan.id][day];
      if (!state.planDone[plan.id][day]) delete state.planDone[plan.id][day];
      store.set("planDone", state.planDone);
      renderPlans(); showPlan(planId);
      return;
    }
    const first = d.readings[0];
    state.book = first.book; state.chapter = first.chapter;
    fillSelectors(); loadChapter(); switchTab("ler");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  $("btnClosePlan").addEventListener("click", () => detail.classList.add("hidden"));
}

/* ---------- devocional e motivação (conteúdo do dia) ---------- */
// Referências reais; o texto de cada versículo é buscado na API na hora.
const DAILY_VERSES = [
  { book: 19, chapter: 23, verse: 1,  reflection: "O Senhor cuida de você como um pastor cuida das ovelhas: nada do que você realmente precisa vai faltar.", prayer: "Senhor, obrigado porque o Senhor é o meu pastor. Ensina-me a confiar no Teu cuidado hoje. Amém." },
  { book: 43, chapter: 3, verse: 16, reflection: "Deus amou o mundo de um jeito que se pode medir: entregando o Seu Filho. Quem crê não está sozinho.", prayer: "Pai, obrigado pelo Teu amor. Ajuda-me a viver hoje como alguém muito amado. Amém." },
  { book: 19, chapter: 90, verse: 12, reflection: "Contar os dias é lembrar que o tempo é dom de Deus. Um dia bem vivido vale mais que muitos dias perdidos.", prayer: "Senhor, ensina-me a contar os meus dias e a viver cada um deles com sabedoria. Amém." },
  { book: 20, chapter: 3, verse: 5, reflection: "Confiar no Senhor é descansar mesmo sem entender tudo. Ele endireita o caminho de quem confia.", prayer: "Senhor, eu confio em Ti mais do que no meu próprio entendimento. Guia os meus passos. Amém." },
  { book: 50, chapter: 4, verse: 13, reflection: "A força não vem de você, vem de Cristo que habita em você. Por isso, nenhum dia é impossível.", prayer: "Senhor, fortalece-me hoje para fazer o que eu não consigo sozinho. Amém." },
  { book: 24, chapter: 29, verse: 11, reflection: "Os planos de Deus para você são de paz, não de mal. Mesmo quando o caminho parece confuso, o fim é esperança.", prayer: "Pai, confio nos Teus planos. Dá-me paciência enquanto eles se cumprem. Amém." },
  { book: 45, chapter: 8, verse: 28, reflection: "Deus usa até o que deu errado para o bem de quem O ama. Nada da sua história está fora das mãos dEle.", prayer: "Senhor, usa até as minhas dificuldades para o meu bem. Eu confio em Ti. Amém." },
  { book: 19, chapter: 119, verse: 105, reflection: "A Palavra é lâmpada: não mostra o caminho inteiro, mas ilumina o próximo passo. E é só dele que você precisa agora.", prayer: "Senhor, que a Tua Palavra ilumine o meu próximo passo hoje. Amém." },
  { book: 23, chapter: 41, verse: 10, reflection: "Não tenha medo: Deus está com você, te fortalece e te segura com a mão direita. Você não enfrenta hoje sozinho.", prayer: "Senhor, tira o medo do meu coração e lembra-me que o Senhor está comigo. Amém." },
  { book: 40, chapter: 11, verse: 28, reflection: "Jesus convida os cansados. Você não precisa chegar forte: é só chegar. O descanso é dEle.", prayer: "Jesus, eu venho a Ti cansado. Dá-me o Teu descanso hoje. Amém." },
  { book: 19, chapter: 27, verse: 1, reflection: "Se o Senhor é a sua luz e salvação, de quem você vai ter medo? A presença dEle é a sua segurança.", prayer: "Senhor, Tu és a minha luz. Afasta todo medo do meu coração. Amém." },
  { book: 20, chapter: 18, verse: 10, reflection: "O nome do Senhor é torre forte. Quando tudo balança, corra para Ele: ali há segurança.", prayer: "Senhor, que o Teu nome seja o meu refúgio em todo momento difícil. Amém." },
  { book: 46, chapter: 13, verse: 4, reflection: "O amor é paciente e bondoso. Hoje, ame alguém com paciência — é assim que o amor se prova.", prayer: "Senhor, ensina-me a amar com paciência e bondade, como Tu me amas. Amém." },
  { book: 48, chapter: 5, verse: 22, reflection: "O fruto do Espírito cresce em quem anda com Deus: amor, alegria, paz. Peça a Ele o fruto que falta em você.", prayer: "Espírito Santo, produz em mim o Teu fruto hoje. Amém." },
  { book: 59, chapter: 1, verse: 5, reflection: "Falta sabedoria? Peça a Deus — Ele dá de boa vontade, sem reprovar. Pedir é o primeiro passo.", prayer: "Pai, dá-me sabedoria para as decisões de hoje. Amém." },
  { book: 19, chapter: 37, verse: 4, reflection: "Deleite-se no Senhor e os desejos do seu coração vão se alinhando com os dEle. A alegria vem primeiro.", prayer: "Senhor, que o meu prazer esteja em Ti acima de tudo. Amém." },
  { book: 40, chapter: 6, verse: 33, reflection: "Busque primeiro o Reino, e o resto vem por acréscimo. Organize o dia começando por Deus.", prayer: "Pai, ajuda-me a buscar primeiro o Teu Reino em tudo hoje. Amém." },
  { book: 43, chapter: 14, verse: 27, reflection: "A paz de Jesus não depende das circunstâncias. Receba a paz dEle antes de resolver os problemas.", prayer: "Jesus, dá-me a Tua paz, que o mundo não pode dar. Amém." },
  { book: 19, chapter: 46, verse: 1, reflection: "Deus é refúgio e fortaleza, socorro bem presente na angústia. Ele não chega atrasado.", prayer: "Senhor, Tu és o meu refúgio. Socorre-me hoje. Amém." },
  { book: 45, chapter: 15, verse: 13, reflection: "O Deus da esperança pode encher você de alegria e paz. Esperança não é otimismo: é confiança nEle.", prayer: "Deus da esperança, enche-me de alegria e paz hoje. Amém." },
  { book: 58, chapter: 11, verse: 1, reflection: "A fé é a certeza do que não se vê. Ande hoje como quem já sabe que Deus está agindo.", prayer: "Senhor, aumenta a minha fé para confiar no que ainda não vejo. Amém." },
  { book: 19, chapter: 34, verse: 8, reflection: "Prove e veja que o Senhor é bom. A fé não é só ideia: é experiência com Deus, dia após dia.", prayer: "Senhor, quero provar da Tua bondade hoje, em coisas pequenas e grandes. Amém." },
  { book: 25, chapter: 3, verse: 22, reflection: "As misericórdias do Senhor se renovam cada manhã. Hoje é um recomeço, não uma continuação do erro.", prayer: "Pai, obrigado pelas Tuas misericórdias novas nesta manhã. Amém." },
  { book: 49, chapter: 2, verse: 8, reflection: "A salvação é pela graça, um presente. Você não precisa merecer: é só receber com fé.", prayer: "Senhor, obrigado pela graça. Ajuda-me a viver como alguém salvo por Ti. Amém." },
  { book: 60, chapter: 5, verse: 7, reflection: "Lance sobre Ele toda a sua ansiedade, porque Ele cuida de você. Descarregue o peso em oração.", prayer: "Senhor, entrego a Ti as minhas ansiedades. Cuida de mim. Amém." },
  { book: 19, chapter: 121, verse: 1, reflection: "Levante os olhos: o socorro vem do Senhor, que fez o céu e a terra. Olhe para cima antes de olhar para o problema.", prayer: "Senhor, meu socorro vem de Ti. Levanto os meus olhos para Ti hoje. Amém." },
  { book: 23, chapter: 40, verse: 31, reflection: "Quem espera no Senhor renova as forças, como a águia. Esperar nEle não é perder tempo: é ganhar asas.", prayer: "Senhor, renova as minhas forças enquanto espero em Ti. Amém." },
  { book: 6, chapter: 1, verse: 9, reflection: "Seja forte e corajoso: Deus está com você por onde você andar. Coragem é andar com Ele, não sem medo.", prayer: "Senhor, dá-me coragem para enfrentar este dia, sabendo que estás comigo. Amém." },
  { book: 19, chapter: 19, verse: 1, reflection: "Os céus declaram a glória de Deus. Olhe para a criação hoje e lembre-se de quem a fez — e de quem fez você.", prayer: "Senhor, que a Tua criação me lembre da Tua grandeza hoje. Amém." },
  { book: 47, chapter: 5, verse: 17, reflection: "Em Cristo, você é nova criatura: o passado ficou para trás. Viva hoje como alguém novo.", prayer: "Senhor, obrigado pela vida nova em Cristo. Ajuda-me a viver nela hoje. Amém." },
];

const MOTIVATIONS = [
  "Hoje é um novo dia que o Senhor fez — alegre-se nele e faça o melhor que puder com o que você tem.",
  "Você não precisa resolver tudo hoje. Dê o próximo passo com fé, e Deus cuida do resto.",
  "Pequenos passos de fé, todos os dias, constroem uma vida inteira de vitória.",
  "Deus não te trouxe até aqui para te deixar no meio do caminho. Continue.",
  "A sua oração de hoje pode ser o começo da resposta que você espera há tanto tempo.",
  "Não desista na véspera da bênção. Persevere mais um dia.",
  "Você é mais forte do que imagina, porque quem te fortalece é o Senhor.",
  "Comece o dia com Deus e o resto do dia fica mais leve — tente e veja.",
  "Cada capítulo que você lê é uma semente plantada. A colheita vem no tempo certo.",
  "Se Deus é por você, nenhum obstáculo de hoje é maior que a promessa dEle.",
  "A gratidão transforma um dia comum em um dia de bênção. Agradeça por três coisas agora.",
  "Você foi criado com propósito. Hoje, faça uma coisa que honre esse propósito.",
  "O deserto não é o fim — é o caminho. Deus está com você nele.",
  "Sorria: a alegria do Senhor é a sua força, e ela se renova a cada manhã.",
];

async function loadDaily() {
  const today = new Date();
  const dateStr = today.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  $("dailyDate").textContent = dateStr;
  const idx = dayOfYear(today) % DAILY_VERSES.length;
  const pick = DAILY_VERSES[idx];
  $("dailyMotivation").textContent = "“" + MOTIVATIONS[dayOfYear(today) % MOTIVATIONS.length] + "”";
  $("dailyReflection").textContent = pick.reflection;
  $("dailyPrayer").textContent = pick.prayer;
  const refText = `${bookName(pick.book)} ${pick.chapter}:${pick.verse} (${state.version})`;
  $("dailyRef").textContent = refText;
  $("btnDailyOpen").onclick = () => { state.book = pick.book; state.chapter = pick.chapter; fillSelectors(); loadChapter(); switchTab("ler"); };
  $("btnDailyListen").onclick = () => {
    const t = $("dailyVerse").textContent;
    if (t && t !== "Carregando…") speakText(t, verseLang());
  };
  try {
    const res = await fetch(`${API}/get-verse/${state.version}/${pick.book}/${pick.chapter}/${pick.verse}/`);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const v = await res.json();
    $("dailyVerse").textContent = "“" + stripTags(v.text) + "”";
    store.set("daily", { date: today.toDateString(), verse: v.text, ref: refText });
  } catch (e) {
    const cached = store.get("daily", null);
    if (cached && cached.date === today.toDateString()) {
      $("dailyVerse").textContent = "“" + stripTags(cached.verse) + "”";
    } else {
      $("dailyVerse").textContent = "Sem conexão no momento. Conecte-se à internet para ver o versículo do dia — ou abra o capítulo na aba Ler.";
    }
  }
}

/* ---------- salvos: destaques, versículos, anotações, offline ---------- */
let savedView = "highlights";
function parseKey(key) {
  const [version, book, chapter, verse] = key.split("|");
  return { version, book: Number(book), chapter: Number(chapter), verse: Number(verse) };
}
function renderSaved() {
  const list = $("savedList");
  list.innerHTML = "";
  if (savedView === "offline") {
    const keys = Object.keys(state.offlineBooks);
    if (!keys.length) { list.innerHTML = "<li>Nenhum livro baixado ainda. Na aba Ler, toque em “Baixar livro p/ offline”.</li>"; return; }
    list.innerHTML = keys.map((k) => {
      const [version, book] = k.split("|");
      const n = Object.keys(state.offlineBooks[k]).length;
      return `<li data-offline="${esc(k)}"><p class="ref">${esc(bookName(Number(book)))} (${esc(version)})</p><p class="txt">${n} capítulo(s) no aparelho.</p><div class="actions"><button type="button" data-open="${esc(k)}">Abrir</button><button type="button" data-del="${esc(k)}">Excluir</button></div></li>`;
    }).join("");
    list.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
      const [version, book] = b.dataset.open.split("|");
      state.version = version; state.book = Number(book); state.chapter = 1;
      loadBooks().then(() => { fillSelectors(); loadChapter(); switchTab("ler"); });
    }));
    list.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
      delete state.offlineBooks[b.dataset.del];
      store.set("offlineBooks", state.offlineBooks);
      renderSaved(); toast("Livro removido do aparelho.");
    }));
    return;
  }
  if (savedView === "highlights") {
    const keys = Object.keys(state.highlights);
    if (!keys.length) { list.innerHTML = "<li>Nenhum destaque ainda. Toque num versículo na leitura e escolha uma cor.</li>"; return; }
    list.innerHTML = keys.map((k) => { const p = parseKey(k); return `<li data-key="${esc(k)}"><p class="ref">${esc(bookName(p.book))} ${p.chapter}:${p.verse} (${esc(p.version)})</p><p class="txt">Destaque ${esc(state.highlights[k])}.</p><div class="actions"><button type="button" data-open="${esc(k)}">Abrir</button><button type="button" data-del="${esc(k)}">Remover</button></div></li>`; }).join("");
  } else if (savedView === "saved") {
    if (!state.saved.length) { list.innerHTML = "<li>Nenhum versículo salvo ainda.</li>"; return; }
    list.innerHTML = state.saved.map((k) => { const p = parseKey(k); return `<li data-key="${esc(k)}"><p class="ref">${esc(bookName(p.book))} ${p.chapter}:${p.verse} (${esc(p.version)})</p><div class="actions"><button type="button" data-open="${esc(k)}">Abrir</button><button type="button" data-del="${esc(k)}">Remover</button></div></li>`; }).join("");
  } else {
    const keys = Object.keys(state.notes);
    if (!keys.length) { list.innerHTML = "<li>Nenhuma anotação ainda. Toque num versículo e escreva sua anotação.</li>"; return; }
    list.innerHTML = keys.map((k) => { const p = parseKey(k); return `<li data-key="${esc(k)}"><p class="ref">${esc(bookName(p.book))} ${p.chapter}:${p.verse} (${esc(p.version)})</p><p class="note-text">${esc(state.notes[k])}</p><div class="actions"><button type="button" data-open="${esc(k)}">Abrir</button><button type="button" data-del="${esc(k)}">Excluir</button></div></li>`; }).join("");
  }
  list.querySelectorAll("[data-open]").forEach((b) => b.addEventListener("click", () => {
    const p = parseKey(b.dataset.open);
    state.version = p.version; state.book = p.book; state.chapter = p.chapter;
    loadBooks().then(() => { fillSelectors(); loadChapter(); switchTab("ler"); });
  }));
  list.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.del;
    if (savedView === "highlights") { delete state.highlights[k]; store.set("highlights", state.highlights); }
    if (savedView === "saved") { state.saved = state.saved.filter((x) => x !== k); store.set("saved", state.saved); }
    if (savedView === "notes") { delete state.notes[k]; store.set("notes", state.notes); }
    renderSaved(); loadChapter();
  }));
}

/* ---------- navegação por abas ---------- */
function switchTab(name) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
  $("tab-" + name).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  if (name === "planos") renderPlans();
  if (name === "salvos") renderSaved();
  if (name === "devocional") loadDaily();
}

/* ---------- inicialização ---------- */
function applyFontSize() {
  document.documentElement.style.setProperty("--reader-size", state.fontSize + "px");
}

async function init() {
  applyFontSize();
  updateOfflineBadge();
  $("offlineToggle").checked = state.offlineOnly;
  $("offlineToggle").addEventListener("change", (e) => {
    state.offlineOnly = e.target.checked;
    store.set("offlineOnly", state.offlineOnly);
    updateOfflineBadge();
    toast(state.offlineOnly ? "Modo offline ativo." : "Modo offline desativado.");
    loadChapter();
  });

  document.querySelectorAll(".nav-btn").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));

  await loadBooks();
  if (!state.books || !state.books.length) {
    $("chapterStatus").textContent = "Não foi possível carregar a lista de livros. Verifique a internet e reabra o app.";
    return;
  }
  fillSelectors();
  loadChapter();

  $("versionSelect").addEventListener("change", async (e) => {
    state.version = e.target.value;
    await loadBooks(); fillSelectors(); loadChapter(); loadDaily();
  });
  $("bookSelect").addEventListener("change", (e) => { state.book = Number(e.target.value); state.chapter = 1; fillChapters(); loadChapter(); });
  $("chapterSelect").addEventListener("change", (e) => { state.chapter = Number(e.target.value); loadChapter(); });
  $("prevChapter").addEventListener("click", () => goChapter(-1));
  $("nextChapter").addEventListener("click", () => goChapter(1));

  $("btnListen").addEventListener("click", listenChapter);
  $("btnStopListen").addEventListener("click", stopSpeech);
  $("btnFontMinus").addEventListener("click", () => { state.fontSize = Math.max(15, state.fontSize - 2); store.set("fontSize", state.fontSize); applyFontSize(); });
  $("btnFontPlus").addEventListener("click", () => { state.fontSize = Math.min(28, state.fontSize + 2); store.set("fontSize", state.fontSize); applyFontSize(); });
  $("btnDownloadBook").addEventListener("click", downloadBook);

  $("searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const term = $("searchInput").value.trim();
    if (term) doSearch(term);
  });

  document.querySelectorAll("[data-saved]").forEach((b) => b.addEventListener("click", () => {
    document.querySelectorAll("[data-saved]").forEach((x) => x.classList.remove("active"));
    b.classList.add("active");
    savedView = b.dataset.saved;
    renderSaved();
  }));

  // Folha do versículo
  document.querySelectorAll(".highlight-colors .hl").forEach((b) => b.addEventListener("click", () => {
    const key = currentKey(); if (!key) return;
    const color = b.dataset.color;
    if (color) state.highlights[key] = color; else delete state.highlights[key];
    store.set("highlights", state.highlights);
    toast(color ? "Versículo destacado." : "Destaque removido.");
    loadChapter();
  }));
  $("btnSaveVerse").addEventListener("click", () => {
    const key = currentKey(); if (!key) return;
    if (state.saved.includes(key)) { state.saved = state.saved.filter((x) => x !== key); toast("Versículo removido dos salvos."); }
    else { state.saved.push(key); toast("Versículo salvo."); }
    store.set("saved", state.saved);
    $("btnSaveVerse").textContent = state.saved.includes(key) ? "✓ Versículo salvo" : "Salvar versículo";
  });
  $("btnCopyVerse").addEventListener("click", async () => {
    const c = state.currentVerse; if (!c) return;
    const text = `“${c.text}” — ${bookName(c.book)} ${c.chapter}:${c.verse} (${state.version})`;
    try { await navigator.clipboard.writeText(text); toast("Versículo copiado."); }
    catch (e) { toast("Não foi possível copiar neste aparelho."); }
  });
  $("btnListenVerse").addEventListener("click", () => {
    const c = state.currentVerse; if (!c) return;
    speakText(`${bookName(c.book)}, capítulo ${c.chapter}, versículo ${c.verse}. ${c.text}`, verseLang());
  });
  $("btnSaveNote").addEventListener("click", () => {
    const key = currentKey(); if (!key) return;
    const text = $("verseNote").value.trim();
    if (text) { state.notes[key] = text; toast("Anotação salva."); }
    else { delete state.notes[key]; toast("Anotação removida."); }
    store.set("notes", state.notes);
    loadChapter();
  });
  $("btnCloseSheet").addEventListener("click", closeVerseSheet);
  $("verseSheet").addEventListener("click", (e) => { if (e.target === $("verseSheet")) closeVerseSheet(); });

  loadDaily();
  renderPlans();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

document.addEventListener("DOMContentLoaded", init);
