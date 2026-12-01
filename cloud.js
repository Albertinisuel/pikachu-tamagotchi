"use strict";

// Empty configuration keeps the existing offline pet on this device.
const cloudEnabled = Boolean(window.petConfig?.url || window.petConfig?.publishableKey);
let client, account, sessionVersion = 0, busy = false, syncFailed = false;
let catalog = [], chosenSpecies = "pikachu";
const activeSpecies = () => catalog.find(hero => hero.id === (pet?.species || chosenSpecies));

function cloudLogin() {
  if (!client) return cannotCare("Проверь URL и publishable key в config.js.");
  client.auth.signInWithOAuth({provider: "custom:telegram", options: {
    redirectTo: location.origin + location.pathname
  }}).then(({error}) => { if (error) cannotCare("Не удалось начать вход через Telegram."); })
    .catch(() => cannotCare("Нет связи с сервером входа."));
}

async function cloudLogout() {
  const {error} = await client.auth.signOut({scope: "local"});
  if (error) cannotCare("Не удалось выйти. Попробуй ещё раз.");
}

function cloudPet(row) {
  if (!row) return null;
  const hero = catalog.find(item => item.id === row.species);
  const eventLabel = event => {
    if (event.type === "feed") return hero?.id === "pikachu" ? "Съел " + (foodNames[event.food] || "яблоко") : "Кормление";
    if (event.type === "play") return toys[(Math.max(1,event.games || 1)-1) % toys.length].event;
    return event.type === "wake" ? "Проснулся" : "Показал трюк";
  };
  return {...row, mood: row.joy, sleepUntil: Date.parse(row.sleep_until) || 0,
    lastFood: row.last_food || "apple", lastFeed: row.last_feed || 0,
    events: row.events.map(event => ({at: Date.parse(event.at), label: eventLabel(event), detail: ""}))};
}

async function visitCloud(command, next, extra = {}) {
  if (!account || busy) return;
  const version = sessionVersion;
  busy = true;
  phone.inert = true;
  try {
    if (!catalog.length) {
      const result = await client.from("pet_species").select("id,label,icon,feed_line,trick").order("sort");
      if (version !== sessionVersion) return;
      if (result.error) throw result.error;
      catalog = result.data;
    }
    const args = {p_action: command, ...extra};
    if (command !== "open" && command !== "adopt") {
      args.p_rev = pet.rev;
      args.p_request = crypto.randomUUID();
    }
    const {data,error} = await client.rpc("pet_visit",args);
    if (version !== sessionVersion) return;
    if (error) throw error;
    pet = cloudPet(data);
    syncFailed = false;
    if (view === "journal" && !pet?.sleepUntil && backFromJournal === "sleep") backFromJournal = "home";
    navigate(!pet ? "adopt" : next === "journal" ? next : pet.sleepUntil ? "sleep" : next);
  } catch (error) {
    if (version !== sessionVersion) return;
    const reasons = {full:"Спасибо, я уже сыт!", tired:"Сначала нужен сон.", rested:"Я уже выспался!", locked:"Сначала поиграй три раза."};
    syncFailed = !reasons[error.message];
    cannotCare(reasons[error.message] || "Обнови данные питомца перед следующим действием.");
  } finally {
    if (version === sessionVersion) { busy = false; phone.inert = false; }
  }
}

function startCloud() {
  try {
    if (!window.petConfig.publishableKey.startsWith("sb_publishable_")) throw Error();
    client = window.supabase.createClient(window.petConfig.url, window.petConfig.publishableKey, {auth:{flowType:"pkce"}});
    client.auth.onAuthStateChange((event,session) => {
      const id = session?.user?.id || null;
      if (account === id) return;
      account = id;
      const version = ++sessionVersion;
      busy = false; phone.inert = false; syncFailed = false;
      pet = null; catalog = []; chosenSpecies = "pikachu"; nameDraft = "Искра";
      navigate("login");
      if (id) setTimeout(() => { if (sessionVersion === version) visitCloud("open","home"); },0);
    });
  } catch { cannotCare("Проверь URL и publishable key в config.js."); }
}
