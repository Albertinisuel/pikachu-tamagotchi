"use strict";

const storageKey = "pikachu-chat-prototype-v1";
const title = document.querySelector("#screen-title");
const status = document.querySelector("#chat-status");
const content = document.querySelector("#screen-content");
const actions = document.querySelector("#actions");
const journal = document.querySelector("#journal");
const phone = document.querySelector(".phone");
const conversation = document.querySelector(".conversation");
const portrait = document.querySelector("#portrait");
const gauges = document.querySelector("#gauges");
const statCards = document.querySelector("#stats");
const svgNamespace = "http://www.w3.org/2000/svg";
const initialStats = { food: 70, mood: 58, energy: 76 };
const metrics = [
  { key: "food", label: "Сытость", tint: "#eed591", ink: "#744708" },
  { key: "mood", label: "Настроение", tint: "#edb6cb", ink: "#8b315b" },
  { key: "energy", label: "Энергия", tint: "#a9eee5", ink: "#166663" },
];
const pictureTemplate = document.querySelector("#picture-template");
const trickPictureTemplate = document.querySelector("#trick-picture-template");

const titles = {
  login: "Мой тамагочи", adopt: "Знакомство", home: "Дом", feed: "Кормление",
  play: "Игра", sleep: "Сон", journal: "Дневник", trick: "Новый трюк", flip: "Сальто!",
};
const descriptions = {
  login: "Пикачу ждёт знакомства", adopt: "Пикачу ждёт своего имени",
  home: "Пикачу дома", feed: "Пикачу держит яблоко",
  play: "Пикачу играет с мячом", sleep: "Пикачу спит на мягкой подушке",
  trick: "Из щёк Пикачу летят искры", flip: "Пикачу делает сальто",
};

const foodNames = { apple: "яблоко", pear: "грушу", carrot: "морковь", banana: "банан", cucumber: "огурец", plum: "сливу", tomato: "помидор" };
const otherFoods = Object.keys(foodNames).filter(id => id !== "apple");
const toys = [
  { id: "football", name: "футбольный мяч", event: "Забил гол" },
  { id: "racket", name: "теннисная ракетка", event: "Отбил подачу" },
  { id: "monster", name: "кубический монстрик", event: "Поиграл с монстриком" },
  { id: "marker", name: "пейнтбольный маркер", event: "Попал краской в мишень" },
];
function currentToy() {
  return toys[(pet.games - 1) % toys.length];
}
let storageAvailable = true;
let pet = cloudEnabled ? null : restore();
let view = pet?.sleepUntil ? "sleep" : pet ? "home" : "login";
let notice = "";
let backFromJournal = "home";
let nameDraft = "Искра";

function restore() {
  let raw;
  try {
    raw = localStorage.getItem(storageKey);
  } catch {
    storageAvailable = false;
    return null;
  }

  try {
    const saved = JSON.parse(raw);
    if (typeof saved?.name !== "string" || !saved.name.trim()) return null;
    for (const { key } of metrics) {
      saved[key] = Number.isFinite(saved[key])
        ? Math.min(100, Math.max(0, Math.round(saved[key])))
        : initialStats[key];
    }
    saved.games = Number.isSafeInteger(saved.games) && saved.games >= 0 ? saved.games : 0;
    saved.sleepUntil = Number.isSafeInteger(saved.sleepUntil) && saved.sleepUntil > 0 ? saved.sleepUntil : 0;
    saved.events = Array.isArray(saved.events) ? saved.events.filter(event =>
      typeof event?.label === "string" && typeof event.detail === "string" &&
      Number.isFinite(event.at) && Number.isFinite(new Date(event.at).getTime())
    ).slice(0, 10) : [];
    return saved;
  } catch {
    return null;
  }
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(pet));
  } catch {
    storageAvailable = false;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function bubble(text, isReply = false) {
  content.append(element("p", isReply ? "bubble reply" : "bubble", text));
}

function action(label, onClick) {
  const button = element("button", actions.childElementCount ? "action" : "action primary", label);
  button.type = "button";
  button.addEventListener("click", onClick);
  actions.append(button);
  return button;
}

function navigate(next) {
  view = next;
  notice = "";
  render();
  conversation.scrollTop = 0;
  title.focus({ preventScroll: true });
}

function art() {
  if (view === "journal") return;
  const hero = cloudEnabled && activeSpecies();
  if (hero && hero.id !== "pikachu" && view !== "login") {
    const icon = element("span", "species-art", hero.icon);
    icon.setAttribute("role", "img");
    icon.setAttribute("aria-label", hero.label);
    portrait.append(icon);
    return;
  }
  const isTrick = view === "trick" || view === "flip";
  const template = isTrick ? trickPictureTemplate : pictureTemplate;
  const picture = template.content.firstElementChild.cloneNode(true);
  if (isTrick) {
    picture.setAttribute("aria-label", descriptions[view]);
  } else {
    picture.src = "assets/" + view + ".svg";
    picture.alt = descriptions[view];
  }
  if (view === "flip") {
    const trail = element("img", "flip-trail");
    trail.src = "assets/flip-trail.svg";
    trail.alt = "";
    trail.width = 390;
    trail.height = 300;
    portrait.append(trail);
    picture.classList.add("flipping");
    picture.addEventListener("animationend", () => {
      picture.classList.replace("flipping", "landed");
    }, { once: true });
  }
  portrait.append(picture);
  if (view === "play") {
    const toy = currentToy();
    const item = element("img", "play-toy");
    item.src = "assets/toy-" + toy.id + ".svg";
    item.alt = toy.name;
    picture.alt = "Пикачу играет";
    portrait.append(item);
  }
  if (view === "feed") {
    const food = element("img", "held-food");
    food.src = "assets/food-" + pet.lastFood + ".svg";
    food.alt = "";
    picture.alt = "Пикачу держит " + foodNames[pet.lastFood];
    portrait.append(food);
  }
}

function log(label, detail) {
  pet.events.unshift({ label, detail, at: Date.now() });
  pet.events = pet.events.slice(0, 10);
}

function addStat(key, amount) {
  const before = pet[key];
  pet[key] = Math.max(0, Math.min(100, before + amount));
  return pet[key] - before;
}

function svgElement(tag, attributes = {}) {
  const node = document.createElementNS(svgNamespace, tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function stats() {
  const defs = svgElement("defs");
  gauges.replaceChildren(defs);
  statCards.replaceChildren();

  metrics.forEach(({ key, label, tint, ink }, index) => {
    const value = pet?.[key] ?? initialStats[key];
    const radius = 155 - 7 * index;
    const start = 195 - radius;
    const end = 195 + radius;
    const arc = "M " + start + " 266 A " + radius + " " + radius + " 0 0 1 " + end + " 266";
    const markerAngle = Math.PI * (1 + value / 100);
    const gradientId = "stat-glass-" + key;
    const gradient = svgElement("linearGradient", {
      id: gradientId, gradientUnits: "userSpaceOnUse", x1: 45, y1: 260, x2: 342, y2: 140,
    });
    gradient.append(
      svgElement("stop", { "stop-color": tint, "stop-opacity": .58 }),
      svgElement("stop", { offset: .55, "stop-color": "#ffffff", "stop-opacity": .9 }),
      svgElement("stop", { offset: 1, "stop-color": tint, "stop-opacity": .83 }),
    );
    defs.append(gradient);
    gauges.append(svgElement("path", {
      d: arc, fill: "none", stroke: "#e9fffc", "stroke-opacity": .24,
      "stroke-width": 1.4, "stroke-linecap": "round",
    }));
    if (value > 0) {
      gauges.append(svgElement("path", {
        d: arc, fill: "none", stroke: "url(#" + gradientId + ")", "stroke-width": 1.9,
        "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": value + " 100",
        "data-stat": key, "data-value": value,
      }));
      const cx = 195 + radius * Math.cos(markerAngle);
      const cy = 266 + radius * Math.sin(markerAngle);
      gauges.append(
        svgElement("circle", { cx, cy, r: 3.7, fill: tint, opacity: .18 }),
        svgElement("circle", { cx, cy, r: 2.25, fill: tint, opacity: .93 }),
        svgElement("circle", { cx: cx - .45, cy: cy - .55, r: .7, fill: "#fff", opacity: .92 }),
      );
    }

    const card = element("div", "stat");
    card.style.setProperty("--stat-color", ink);
    const title = element("p", "stat-label");
    const dot = element("img");
    dot.src = "assets/" + key + "-dot.svg";
    dot.width = 7;
    dot.height = 7;
    dot.alt = "";
    title.append(dot, document.createTextNode(label));
    card.append(title, element("strong", "stat-value", value + " / 100"));
    statCards.append(card);
  });
}

function cannotCare(text) {
  notice = text;
  render();
  document.querySelector("#notice")?.focus();
}

function feed() {
  if (cloudEnabled) return visitCloud("feed", "feed");
  if (pet.sleepUntil) return;
  if (pet.food === 100) {
    cannotCare("Спасибо, я уже сыт!");
    return;
  }
  const gained = addStat("food", 30);
  pet.lastFeed = gained;
  if (!Array.isArray(pet.remainingFoods) || !pet.remainingFoods.length ||
      !pet.remainingFoods.every(id => otherFoods.includes(id))) {
    pet.remainingFoods = [...otherFoods];
    pet.lastFood = "apple";
  } else {
    const index = Math.floor(Math.random() * pet.remainingFoods.length);
    pet.lastFood = pet.remainingFoods.splice(index, 1)[0];
  }
  log("Съел " + foodNames[pet.lastFood], "Сытость +" + gained);
  save();
  navigate("feed");
}

function play() {
  if (cloudEnabled) return visitCloud("play", "play");
  if (pet.sleepUntil) return;
  if (pet.energy < 15) {
    cannotCare("Я устал. Давай сначала вздремну.");
    return;
  }
  const moodGained = addStat("mood", 25);
  addStat("energy", -15);
  addStat("food", -10);
  pet.games += 1;
  log(currentToy().event, "Настроение +" + moodGained);
  save();
  navigate("play");
}

function sleep() {
  if (cloudEnabled) return visitCloud("sleep", "sleep");
  if (pet.sleepUntil) return;
  pet.sleepUntil = Date.now() + 10_000;
  save();
  navigate("sleep");
}

function tick() {
  if (!pet?.sleepUntil) return;
  const seconds = Math.max(0, Math.ceil((pet.sleepUntil - Date.now()) / 1000));
  if (seconds) {
    if (view === "sleep") status.textContent = "Проснётся через " + seconds + " с";
    return;
  }
  if (cloudEnabled) {
    if (!syncFailed) visitCloud("open", view === "journal" ? "journal" : "home");
    return;
  }
  pet.sleepUntil = 0;
  const gained = addStat("energy", 40);
  log("Проснулся", "Энергия +" + gained);
  save();
  if (view === "sleep") {
    view = "home";
    notice = pet.name + " проснулся. Энергия +" + gained + ".";
    const hadFocus = phone.contains(document.activeElement);
    render();
    if (hadFocus) title.focus({ preventScroll: true });
  } else if (view === "journal") {
    backFromJournal = "home";
    stats();
    updateJournal();
  }
}

function openJournal() {
  backFromJournal = view;
  navigate("journal");
}

function renderJournal() {
  status.textContent = "Последние события";
  const intro = element("p", "bubble");
  intro.id = "journal-intro";
  const list = element("ul", "events");
  list.id = "journal-events";
  content.append(intro, list);
  updateJournal();
  action("Вернуться в чат", () => navigate(backFromJournal));
}

function updateJournal() {
  const intro = document.querySelector("#journal-intro");
  intro.textContent = pet.events.length ? "Смотри, сколько всего мы успели!" :
    "Пока тихо. Здесь появятся наши приключения.";
  const list = document.querySelector("#journal-events");
  list.replaceChildren();
  const clock = new Intl.DateTimeFormat("ru", { hour: "2-digit", minute: "2-digit" });
  for (const event of pet.events) {
    const item = element("li", "event");
    const time = element("time", "", clock.format(event.at));
    time.dateTime = new Date(event.at).toISOString();
    const copy = element("div");
    copy.append(element("strong", "", event.label), element("p", "note", event.detail));
    item.append(time, copy);
    list.append(item);
  }
}

function adoptionLabel(name) {
  const value = name.trim();
  if (!value) return "Поселить";
  return value === "Искра" ? "Поселить Искру" : "Поселить питомца";
}

function renderAdoption() {
  status.textContent = "Выбираем имя";
  if (cloudEnabled) {
    const select = element("select");
    select.setAttribute("aria-label", "Выбери питомца");
    for (const hero of catalog) {
      const option = element("option", "", hero.icon + " " + hero.label);
      option.value = hero.id;
      select.append(option);
    }
    select.value = chosenSpecies;
    select.onchange = () => { chosenSpecies = select.value; render(); };
    content.append(select);
  }
  bubble("Как ты будешь меня звать?");
  const form = element("form", "bubble reply");
  form.id = "adoption";
  const input = element("input");
  input.name = "name";
  input.setAttribute("aria-label", "Имя питомца");
  input.placeholder = "Имя питомца";
  input.value = nameDraft;
  input.maxLength = 24;
  input.required = true;
  form.append(input);
  content.append(form);
  const adopt = action(adoptionLabel(nameDraft), () => form.requestSubmit());
  input.addEventListener("input", () => {
    nameDraft = input.value;
    adopt.textContent = adoptionLabel(nameDraft);
    adopt.disabled = !nameDraft.trim();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    if (cloudEnabled) return visitCloud("adopt", "home", {p_name: name, p_species: chosenSpecies});
    pet = { name, ...initialStats, games: 0, events: [], sleepUntil: 0 };
    save();
    navigate("home");
  });
}

function render() {
  content.replaceChildren();
  actions.replaceChildren();
  title.textContent = titles[view];
  journal.hidden = !pet || ["journal", "sleep", "trick", "flip"].includes(view);
  phone.dataset.view = view;
  portrait.replaceChildren();
  art();
  stats();

  const hero = cloudEnabled && activeSpecies();
  document.querySelector(".chat-identity strong").textContent = hero?.label || "Пикачу";
  switch (view) {
    case "login":
      status.textContent = "Твой виртуальный питомец";
      if (cloudEnabled) {
        if (loginPending || (miniData && !account && !loginError)) {
          bubble("Входим через Telegram…");
        } else if (account) {
          bubble("Загружаем твоего питомца…");
        } else {
          bubble(loginError || "Войди, чтобы поселить питомца или продолжить игру.");
          action("Войти через Telegram", cloudLogin);
        }
        break;
      }
      bubble("Пика-пика! Как насчёт того, чтобы жить вместе? Придумай мне имя!");
      content.append(element("p", "note", storageAvailable ?
        "Твой питомец и его дневник сохраняются в этом браузере." :
        "Прогресс доступен до закрытия страницы."));
      action("Создать питомца", () => navigate("adopt"));
      break;
    case "adopt":
      renderAdoption();
      break;
    case "home":
      status.textContent = pet.name + " · дома";
      bubble(notice || (pet.energy < 15 ? "Я устал. Давай вздремну?" :
        pet.food >= 100 ? "Я сыт. Может, поиграем?" : "У тебя найдётся яблоко?"));
      action("Покормить", feed);
      action("Поиграть", play);
      action("Спать", sleep);
      if (pet.games >= 3) action("Трюк", () => navigate("trick"));
      break;
    case "feed":
      status.textContent = "Сытость +" + pet.lastFeed;
      bubble(hero && hero.id !== "pikachu" ? "Держи угощение!" : "Держи " + foodNames[pet.lastFood] + "!", true);
      bubble(hero && hero.id !== "pikachu" ? hero.feed_line : "Хрум! Спасибо за " + foodNames[pet.lastFood] + ". Теперь можно поиграть!");
      action("Покормить ещё", feed);
      action("Поиграть", play);
      action("Спать", sleep);
      action("Домой", () => navigate("home"));
      break;
    case "play":
      status.textContent = "Игры для трюка · " + Math.min(pet.games, 3) + " из 3";
      bubble("Сегодня у нас " + currentToy().name + "!", true);
      bubble(currentToy().event + "!" + (pet.games === 3 ? " Я выучил новый трюк!" : ""));
      if (pet.games === 3) {
        const showTrick = element("button", "action", "Посмотреть новый трюк");
        showTrick.addEventListener("click", () => navigate("trick"));
        content.append(showTrick);
      }
      action("Играть ещё", play);
      action("Покормить", feed);
      action("Спать", sleep);
      action("Домой", () => navigate("home"));
      break;
    case "sleep":
      status.textContent = "Проснётся через " + Math.max(0, Math.ceil((pet.sleepUntil - Date.now()) / 1000)) + " с";
      bubble("Спокойной ночи!", true);
      bubble("Пика… Я немного вздремну.");
      const recoveredEnergy = Math.min(40, 100 - pet.energy);
      content.append(element("p", "note", recoveredEnergy ?
        "После сна энергия +" + recoveredEnergy + "." : "Энергия уже полная."));
      action("Открыть дневник", openJournal);
      break;
    case "journal":
      renderJournal();
      break;
    case "trick":
      status.textContent = "Игры для трюка · 3 из 3";
      bubble(hero && hero.id !== "pikachu" ? "Мой трюк: " + hero.trick + ". Показать?" : "Три игры! Теперь я умею пускать искры из щёк и делать сальто. Показать?");
      action("Показать трюк", () => cloudEnabled ? visitCloud("trick", "flip") : navigate("flip"));
      action("Дневник", openJournal);
      action("Домой", () => navigate("home"));
      break;
    case "flip":
      status.textContent = "Игры для трюка · 3 из 3";
      bubble(hero && hero.id !== "pikachu" ? hero.trick : "Пика-пика! Сальто получилось!");
      action("К трюку", () => navigate("trick"));
      action("Дневник", openJournal);
      break;
  }

  if (cloudEnabled && account && (view === "home" || syncFailed || view === "adopt")) {
    const controls = element("div", "account-controls");
    for (const [label, handler] of [["Обновить", () => visitCloud("open","home")], ["Выйти", cloudLogout]]) {
      const button = element("button", "", label);
      button.onclick = handler;
      controls.append(button);
    }
    content.append(controls);
  }
  if (syncFailed) actions.querySelectorAll("button").forEach(button => { button.disabled = true; });
  if (!storageAvailable && view !== "login") {
    const warning = element("p", "note", "Браузер не сохраняет прогресс. Он доступен до закрытия страницы.");
    warning.setAttribute("role", "status");
    content.append(warning);
  }

  if (notice) {
    const note = view === "home" ? content.firstElementChild : element("p", "note", notice);
    note.id = "notice";
    note.tabIndex = -1;
    note.setAttribute("role", "status");
    if (view !== "home") content.append(note);
  }
}

journal.addEventListener("click", openJournal);
render();
if (cloudEnabled) startCloud();
tick();
setInterval(tick, 250);
