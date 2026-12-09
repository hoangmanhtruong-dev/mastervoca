#!/usr/bin/env node
/**
 * tools/build-enrichment.mjs
 *
 * Sinh 3 file JSON chuẩn hóa trong public/data/ từ dữ liệu từ vựng thật 2 Band (0–3.0 & 3.5–4.5):
 *   - public/data/enrichment-band-0.json
 *   - public/data/enrichment-band-35.json
 *   - public/data/roots-index.json
 *
 * Chạy: node tools/build-enrichment.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const Module = require('node:module');

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// ============================================================================
// 1. Nạp module TypeScript từ src/data/* (đúng 100% dữ liệu runtime của app)
// ============================================================================

const tsModuleCache = new Map();

function loadTsModule(filePath) {
  const abs = path.resolve(filePath);
  if (tsModuleCache.has(abs)) return tsModuleCache.get(abs);

  const src = fs.readFileSync(abs, 'utf8');
  const transpiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: abs,
  }).outputText;

  const mod = new Module(abs, null);
  mod.filename = abs;
  mod.paths = Module._nodeModulePaths(path.dirname(abs));
  tsModuleCache.set(abs, mod.exports);

  const origRequire = mod.require.bind(mod);
  mod.require = (id) => {
    let target = id;
    if (id.startsWith('@/')) {
      target = path.resolve(ROOT_DIR, 'src', id.slice(2));
    } else if (id.startsWith('.')) {
      target = path.resolve(path.dirname(abs), id);
    } else {
      return origRequire(id);
    }

    if (fs.existsSync(`${target}.ts`)) return loadTsModule(`${target}.ts`);
    if (fs.existsSync(path.join(target, 'index.ts'))) return loadTsModule(path.join(target, 'index.ts'));
    if (fs.existsSync(target) && target.endsWith('.ts')) return loadTsModule(target);
    return origRequire(id);
  };

  mod._compile(transpiled, abs);
  tsModuleCache.set(abs, mod.exports);
  return mod.exports;
}

// ============================================================================
// 2. Bảng từ điển Emoji, Palette theo chủ đề & từ vựng
// ============================================================================

const TOPIC_PALETTE = {
  'band-0-greetings': 'amber',
  'band-0-colors': 'rose',
  'band-0-pets': 'orange',
  'band-0-numbers': 'indigo',
  'band-0-wild': 'emerald',
  'band-0-fruits': 'rose',
  'band-0-basic-food': 'amber',
  'band-0-body': 'orange',
  'band-0-family-basic': 'rose',
  'band-0-feelings': 'amber',
  'band-0-basic-clothes': 'violet',
  'band-0-home': 'teal',
  'band-0-school-things': 'sky',
  'band-0-time': 'indigo',
  'band-0-quantity': 'indigo',
  'band-0-shapes': 'violet',
  'band-0-transport': 'sky',
  'band-0-basic-places': 'teal',
  'band-0-verbs-daily': 'emerald',
  'band-0-verbs-move': 'orange',
  'band-0-verbs-school': 'sky',
  'band-0-verbs-social': 'rose',
  'band-0-verbs-hands': 'amber',
  'band-0-verbs-state': 'violet',
  'band-0-adj-opposites': 'indigo',
  'band-0-adj-describe': 'amber',
  'band-0-adverbs-frequency': 'teal',
  'band-0-adverbs-place': 'sky',
  'band-0-prepositions': 'indigo',
  'band-0-family': 'rose',
  'band-0-daily': 'teal',
  'band-0-food': 'amber',
  'band-0-clothes': 'violet',
  'band-0-health': 'rose',
  'band-0-school': 'sky',
  'band-0-jobs': 'indigo',
  'band-0-places': 'teal',
  'band-0-weather': 'sky',
  'band-0-actions': 'emerald',
  'band-35-travel': 'sky',
  'band-35-education': 'indigo',
  'band-35-health': 'rose',
  'band-35-nature': 'emerald',
  'band-35-tech': 'sky',
  'band-35-arts': 'violet',
  'band-35-shopping': 'amber',
  'band-35-society': 'teal',
  'band-35-work': 'indigo',
  'band-35-opinion': 'amber',
  'band-35-housing': 'teal',
  'band-35-business': 'indigo',
  'band-35-media': 'sky',
  'band-35-transport-adv': 'sky',
  'band-35-sports': 'orange',
  'band-35-culinary': 'amber',
  'band-35-psychology': 'violet',
  'band-35-law-basic': 'indigo',
  'band-35-hobbies': 'rose',
  'band-35-geography': 'emerald',
  'band-35-relationships': 'rose',
  'band-35-fashion': 'violet',
  'band-35-banking': 'amber',
  'band-35-entertainment': 'violet',
  'band-35-health-lifestyle': 'emerald',
  'band-35-weather-climate': 'sky',
  'band-35-emergency': 'rose',
  'band-35-workplace': 'indigo',
  'band-35-inventions': 'amber',
  'band-35-cultures': 'rose',
  'band-35-verbs-communication': 'sky',
  'band-35-verbs-change': 'emerald',
  'band-35-verbs-mind': 'violet',
  'band-35-verbs-practical': 'teal',
  'band-35-adverbs': 'indigo',
  // SGK Lớp 1–2 & Cambridge Starters (Band 0-3.0)
  'sgk1-classroom-commands': 'sky',
  'sgk1-toys-games': 'amber',
  'sgk1-zoo-farm': 'emerald',
  'sgk2-playground-park': 'teal',
  'sgk2-birthday-party': 'rose',
  'sgk2-days-calendar': 'indigo',
  'starters-body-actions': 'orange',
  'starters-home-furniture': 'teal',
  'starters-food-snacks': 'amber',
  'starters-phonics-cvc': 'violet',
  // SGK Lớp 3–5 (Band 3.5-5.0)
  'sgk3-school-subjects': 'indigo',
  'sgk3-daily-routines': 'teal',
  'sgk4-seasons-festivals': 'rose',
  'sgk4-hobbies-outdoor': 'emerald',
  'sgk4-hometown-countryside': 'emerald',
  'sgk5-health-safety': 'rose',
  'sgk5-future-jobs': 'indigo',
  'sgk5-folktales-stories': 'violet',
  'sgk5-travel-directions': 'sky',
  'sgk5-environment-earth': 'emerald',
  // Cambridge Movers & Flyers (Band 3.5-5.0)
  'movers-weather-nature': 'sky',
  'movers-sports-equipment': 'orange',
  'movers-town-places': 'teal',
  'flyers-space-planets': 'indigo',
  'flyers-materials-shapes': 'violet',
  'flyers-camping-adventure': 'emerald',
  'flyers-cooking-kitchen': 'amber',
  'flyers-art-music-stage': 'rose',
};

const TOPIC_EMOJI = {
  'band-0-greetings': '👋',
  'band-0-colors': '🎨',
  'band-0-pets': '🐾',
  'band-0-numbers': '🔢',
  'band-0-wild': '🦁',
  'band-0-fruits': '🍎',
  'band-0-basic-food': '🍽️',
  'band-0-body': '🧍',
  'band-0-family-basic': '👨‍👩‍👧‍👦',
  'band-0-feelings': '😊',
  'band-0-basic-clothes': '👕',
  'band-0-home': '🏠',
  'band-0-school-things': '🎒',
  'band-0-time': '⏰',
  'band-0-quantity': '⚖️',
  'band-0-shapes': '🔷',
  'band-0-transport': '🚗',
  'band-0-basic-places': '🗺️',
  'band-0-verbs-daily': '☀️',
  'band-0-verbs-move': '🏃',
  'band-0-verbs-school': '📚',
  'band-0-verbs-social': '💬',
  'band-0-verbs-hands': '✋',
  'band-0-verbs-state': '💛',
  'band-0-adj-opposites': '⚖️',
  'band-0-adj-describe': '✨',
  'band-0-adverbs-frequency': '🔁',
  'band-0-adverbs-place': '🧭',
  'band-0-prepositions': '📍',
  'band-0-family': '👨‍👩‍👧',
  'band-0-daily': '🏡',
  'band-0-food': '🍱',
  'band-0-clothes': '🧥',
  'band-0-health': '🩺',
  'band-0-school': '🏫',
  'band-0-jobs': '💼',
  'band-0-places': '🏙️',
  'band-0-weather': '⛅',
  'band-0-actions': '🤸',
  'band-35-travel': '✈️',
  'band-35-education': '🎓',
  'band-35-health': '💊',
  'band-35-nature': '🌿',
  'band-35-tech': '💻',
  'band-35-arts': '🎭',
  'band-35-shopping': '🛍️',
  'band-35-society': '🤝',
  'band-35-work': '💼',
  'band-35-opinion': '💡',
  'band-35-housing': '🏘️',
  'band-35-business': '📈',
  'band-35-media': '📰',
  'band-35-transport-adv': '🚄',
  'band-35-sports': '🏆',
  'band-35-culinary': '🍳',
  'band-35-psychology': '🧠',
  'band-35-law-basic': '⚖️',
  'band-35-hobbies': '🎨',
  'band-35-geography': '🌍',
  'band-35-relationships': '💞',
  'band-35-fashion': '👗',
  'band-35-banking': '🏦',
  'band-35-entertainment': '🎬',
  'band-35-health-lifestyle': '🧘',
  'band-35-weather-climate': '🌦️',
  'band-35-emergency': '🚨',
  'band-35-workplace': '🏢',
  'band-35-inventions': '🔬',
  'band-35-cultures': '🏮',
  'band-35-verbs-communication': '🗣️',
  'band-35-verbs-change': '🔄',
  'band-35-verbs-mind': '💭',
  'band-35-verbs-practical': '🛠️',
  'band-35-adverbs': '⚡',
  // SGK Lớp 1–2 & Cambridge Starters (Band 0-3.0)
  'sgk1-classroom-commands': '🏫',
  'sgk1-toys-games': '🧸',
  'sgk1-zoo-farm': '🦒',
  'sgk2-playground-park': '🛝',
  'sgk2-birthday-party': '🎂',
  'sgk2-days-calendar': '📅',
  'starters-body-actions': '🤸',
  'starters-home-furniture': '🛋️',
  'starters-food-snacks': '🥪',
  'starters-phonics-cvc': '🔤',
  // SGK Lớp 3–5 (Band 3.5-5.0)
  'sgk3-school-subjects': '📚',
  'sgk3-daily-routines': '⏰',
  'sgk4-seasons-festivals': '🏮',
  'sgk4-hobbies-outdoor': '🪁',
  'sgk4-hometown-countryside': '🌾',
  'sgk5-health-safety': '🩺',
  'sgk5-future-jobs': '👩‍🚀',
  'sgk5-folktales-stories': '📖',
  'sgk5-travel-directions': '🧭',
  'sgk5-environment-earth': '🌍',
  // Cambridge Movers & Flyers (Band 3.5-5.0)
  'movers-weather-nature': '🌦️',
  'movers-sports-equipment': '⚽',
  'movers-town-places': '🏙️',
  'flyers-space-planets': '🪐',
  'flyers-materials-shapes': '🔷',
  'flyers-camping-adventure': '⛺',
  'flyers-cooking-kitchen': '🍳',
  'flyers-art-music-stage': '🎭',
};

const WORD_EMOJI = {
  // Band 0 extras not in kidsData
  hello: '👋', goodbye: '👋', please: '🙏', 'thank you': '🙏', sorry: '😔', yes: '✅', no: '❌',
  'good morning': '🌅', 'good night': '🌙', welcome: '🤗',
  morning: '🌅', afternoon: '☀️', evening: '🌆', today: '📅', tomorrow: '📆', yesterday: '⏪', week: '🗓️', month: '🗓️', year: '🎆',
  always: '♾️', usually: '🔄', often: '🔁', sometimes: '🌤️', never: '🚫', soon: '⏳', already: '✅', again: '🔂',
  here: '📍', there: '👉', everywhere: '🌍', inside: '🏠', outside: '🌳', upstairs: '⬆️', downstairs: '⬇️', nearby: '📌', far: '🔭', away: '🛫',
  in: '📥', on: '🔝', under: '⬇️', behind: '🔙', beside: '↔️', between: '↔️', near: '📍', above: '⬆️', into: '➡️', with: '🤝',
  'a lot': '📦', many: '🔢', few: '🤏', some: '🧺', all: '🌐', none: '0️⃣', half: '🌗', full: '🌕', empty: '🫙', enough: '👍',
  new: '✨', old: '🕰️', clean: '🧼', dirty: '🟤', easy: '👌', hard: '🪨', loud: '🔊', quiet: '🤫', light: '🪶', heavy: '🏋️',
  good: '👍', bad: '👎', nice: '😊', cute: '🥰', funny: '😂', kind: '💖', brave: '🦁', smart: '🧠', strong: '💪', soft: '☁️',
  // Band 3.5+ specific emojis
  destination: '📍', itinerary: '🗺️', passenger: '🧳', souvenir: '🎁', departure: '🛫', commute: '🚆', excursion: '🚌',
  luggage: '🧳', accommodation: '🏨', sightseeing: '📸', reservation: '🎟️', 'boarding pass': '🎫', delay: '⏱️',
  'tourist attraction': '🗼', 'round trip': '🔄',
  curriculum: '📚', assignment: '📝', qualification: '🎓', deadline: '⏰', graduate: '🎓', scholarship: '🏅',
  evaluation: '📊', internship: '💼', tuition: '💰', certificate: '📜', lecture: '🎤', semester: '📅', enrol: '✍️', major: '📘', campus: '🏫',
  infection: '🦠', treatment: '🩺', stamina: '🏃', meditation: '🧘', recovery: '💚', nutritionist: '🥗', symptom: '🤒',
  therapy: '💆', wellness: '🌿', endurance: '💪', prescription: '💊', diet: '🥗', injury: '🩹', vaccine: '💉', 'check-up': '🩺',
  habitat: '🌲', wildlife: '🦊', pollution: '🏭', recycle: '♻️', climate: '🌍', ecosystem: '🌱', disaster: '🌪️',
  extinction: '🦕', conservation: '🌳', organic: '🥬', endangered: '🐼', species: '🦋', rainforest: '🌴', wildfire: '🔥', litter: '🗑️',
  smartphone: '📱', platform: '🖥️', algorithm: '🧮', connection: '📶', download: '⬇️', cybersecurity: '🛡️',
  device: '📱', wireless: '📡', streaming: '📺', application: '📲', virtual: '🥽', password: '🔐', update: '🔄', touchscreen: '👆', charger: '🔌',
  instrument: '🎸', performance: '🎭', festival: '🎉', exhibition: '🖼️', creativity: '🎨', audience: '👏',
  masterpiece: '🖼️', recreation: '🪁', composer: '🎼', cinema: '🎬', celebrity: '⭐', gallery: '🏛️', sculptor: '🗿', portrait: '🖼️', talented: '🌟',
  discount: '🏷️', customer: '🛒', bargain: '💸', receipt: '🧾', purchase: '🛍️', budget: '💰', currency: '💵',
  guarantee: '✅', refund: '↩️', expensive: '💎', investment: '📈', checkout: '🛒', 'loyalty card': '💳', afford: '💵', 'second-hand': '♻️',
  tradition: '🏮', celebrate: '🎉', ceremony: '🎊', heritage: '🏛️', community: '🏘️', volunteer: '🤝', generation: '👨‍👩‍👧‍👦',
  custom: '🎎', hospitality: '🍵', relationship: '💞', diversity: '🌈', crowded: '👥', equality: '⚖️', population: '🌍', local: '📍',
  colleague: '🤝', interview: '🎙️', contract: '📄', promotion: '📈', workplace: '🏢', profession: '👔', overtime: '🌙',
  management: '📋', applicant: '🧑', teamwork: '🤝', experience: '⭐', salary: '💵', employer: '🧑‍💼', resume: '📄', 'part-time': '⏱️',
  confident: '😎', disappointed: '😞', enthusiastic: '🤩', positive: '➕', argument: '💬', perspective: '👁️',
  recommend: '👍', persuade: '🗣️', consider: '🤔', advantage: '⬆️', preference: '❤️', agree: '🤝', disadvantage: '⬇️',
  'in my opinion': '💭', convince: '💡',
  landlord: '🔑', tenant: '🏠', mortgage: '🏦', suburb: '🏡', renovate: '🔨', apartment: '🏢', furnished: '🛋️',
  lease: '📄', property: '🏘️', deposit: '💰', neighborhood: '🏘️', utilities: '💡', roommate: '🧑‍🤝‍🧑', spacious: '📐', 'utility bill': '🧾',
  entrepreneur: '🚀', strategy: '♟️', advertising: '📢', consumer: '🛒', wholesale: '📦', profit: '💹', revenue: '💰',
  commercial: '📺', competitor: '🏁', retail: '🏪', enterprise: '🏢', startup: '🚀', invest: '📈', brand: '🏷️', loss: '📉',
  broadcast: '📡', journalist: '📰', headline: '🗞️', censorship: '🚫', coverage: '📹', magazine: '📖', tabloid: '📰',
  editorial: '✍️', reporter: '🎤', circulation: '🔄', podcast: '🎧', viewer: '👀', publish: '📚', 'fake news': '⚠️',
  congestion: '🚗', turbulence: '✈️', navigation: '🧭', expressway: '🛣️', infrastructure: '🌉', pedestrian: '🚶',
  commuter: '🚆', terminal: '🛫', overpass: '🌉', tollway: '🛣️', shuttle: '🚐', timetable: '🕒', carriage: '🚃', fare: '🎫', 'public transport': '🚌',
  tournament: '🏆', referee: '🟨', championship: '🥇', opponent: '🤺', athletics: '🏃', spectator: '👀', trophy: '🏆',
  marathon: '🏃', qualify: '✅', stadium: '🏟️', victory: '✌️', coach: '📣', score: '🔢', medal: '🏅', draw: '🤝',
  delicacy: '🍱', flavour: '😋', appetizer: '🥗', vegetarian: '🥦', seasoning: '🧂', speciality: '👨‍🍳', cuisine: '🍜',
  recipe: '📖', ingredient: '🥕', nutrition: '🥗', bake: '🥐', spicy: '🌶️', grill: '🍖', portion: '🍽️',
  optimistic: '🌞', sympathy: '🤗', frustrated: '😤', ambitious: '🎯', patience: '⏳', attitude: '🧠', generous: '🎁',
  jealous: '😒', sensitive: '💗', motivate: '🔥', personality: '🌟', stressful: '😰', calm: '😌', confidence: '💪', lonely: '🌧️',
  regulation: '📜', citizen: '🧑', penalty: '🟨', witness: '👁️', investigate: '🔍', illegal: '🚫', courtroom: '🏛️',
  permission: '✅', authority: '🛡️', justice: '⚖️', security: '🔒', arrest: '🚓', fine: '💸', lawyer: '⚖️', right: '✊',
  photography: '📷', craftsmanship: '🛠️', gardening: '🌻', collection: '🗂️', pottery: '🏺', sculpture: '🗿',
  woodwork: '🪵', passion: '❤️', origami: '🦢', carpentry: '🔨', handicraft: '🧶', knitting: '🧶', scrapbook: '📒', amateur: '🌱', 'take up': '🎯',
  continent: '🌍', peninsula: '🏝️', equator: '🌐', hemisphere: '🌐', volcano: '🌋', waterfall: '🌊', landscape: '🏞️',
  canyon: '🏜️', boundary: '🚧', coastline: '🏖️', glacier: '🧊', desert: '🏜️', plateau: '⛰️', delta: '🌊', island: '🏝️',
  acquaintance: '👋', companion: '🤝', conflict: '⚡', empathy: '💞', negotiate: '🤝', compromise: '⚖️', reconcile: '🕊️',
  misunderstand: '❓', trustworthy: '🛡️', collaborate: '🤝', trust: '💛', 'get along with': '😊', argue: '🗣️', loyal: '🐕',
  garment: '👔', wardrobe: '🚪', tailor: '🧵', accessory: '👜', synthetic: '🧪', sustainable: '♻️', vintage: '🕰️',
  trendsetter: '✨', fabric: '🧵', pattern: '🔷', elegant: '👗', sleeve: '👕', fit: '👌', designer: '✏️', casual: '👟',
  transaction: '💳', overdraft: '📉', interest: '💹', budgeting: '📊', balance: '⚖️', bankruptcy: '📉', savings: '🐷',
  expenditure: '💸', account: '🏦', withdraw: '🏧', loan: '💵', debt: '📉',
  rehearsal: '🎭', premiere: '🌟', soundtrack: '🎵', documentary: '🎥', director: '🎬', applaud: '👏',
  boxoffice: '🎟️', sequel: '2️⃣', plot: '📖', cast: '🎭', subtitles: '💬',
  mindfulness: '🧘', insomnia: '🦉', sedentary: '🪑', hydration: '💧', workout: '🏋️', exhaustion: '😫',
  metabolism: '🔥', wellbeing: '💚', calorie: '🔥', posture: '🧍', stretch: '🤸', jogging: '🏃',
  drought: '☀️', blizzard: '❄️', hurricane: '🌀', monsoon: '🌧️', forecast: '🌤️', humidity: '💧', avalanche: '🏔️',
  downpour: '🌧️', heatwave: '🥵', thunderstorm: '⛈️', mild: '🌤️', flood: '🌊', temperature: '🌡️', breeze: '🍃', freezing: '🥶',
  paramedic: '🚑', evacuate: '🏃', bandage: '🩹', ambulance: '🚑', casualty: '🏥', firstaid: '⛑️', urgency: '🚨',
  rescue: '🛟', precaution: '⚠️', collision: '💥', survivor: '💪', injured: '🩹', 'emergency exit': '🚪', 'fire extinguisher': '🧯', 'call for help': '📞',
  supervise: '👁️', punctual: '⏰', initiative: '💡', workload: '📚', appraisal: '⭐', mentorship: '🧭',
  resignation: '✉️', qualified: '✅', meeting: '🤝', feedback: '💬', responsible: '🛡️', 'remote work': '💻',
  discovery: '🔭', patent: '📜', prototype: '⚙️', automate: '🤖', revolutionize: '⚡', mechanism: '⚙️',
  efficient: '⚡', breakthrough: '💡', artificial: '🤖', laboratory: '🔬', pioneer: '🧭', inventor: '💡', experiment: '🧪', robot: '🤖', gadget: '📱',
  celebration: '🎉', customary: '🎎', ancestor: '🌳', folklore: '📖', parade: '🎺', costume: '🎭', ritual: '🕯️',
  symbolic: '🕊️', festivity: '🎊', lantern: '🏮', firework: '🎆', temple: '⛩️', 'traditional dress': '👘',
  explain: '💬', describe: '🖼️', suggest: '💡', complain: '😠', apologize: '🙏', announce: '📢', mention: '💭',
  admit: '✅', deny: '❌', promise: '🤙', reply: '↩️', discuss: '🗣️', warn: '⚠️', remind: '🔔', whisper: '🤫',
  develop: '🌱', increase: '📈', reduce: '📉', achieve: '🏆', attempt: '🎯', manage: '🧭', avoid: '🚧',
  prepare: '📋', arrange: '🗂️', gather: '🧺', 'improve on': '⬆️', expand: '↔️', recover: '💚', adapt: '🦎', transform: '🦋',
  imagine: '🌈', suppose: '🤔', doubt: '❓', expect: '👀', realize: '💡', prefer: '❤️', wonder: '✨',
  regret: '😔', hesitate: '⏸️', notice: '👁️', forgive: '🕊️', believe: '💛', assume: '💭', recognize: '🔍', appreciate: '🙏',
  borrow: '🤝', lend: '🤲', deliver: '📦', install: '🔧', repair: '🛠️', replace: '🔄', collect: '🧺',
  damage: '💥', measure: '📏', provide: '🎁', fix: '🔧', pack: '🧳', 'clean up': '🧹', order: '📋', refill: '💧',
  actually: '☝️', fortunately: '🍀', unfortunately: '🌧️', probably: '🎲', definitely: '💯', recently: '🕒',
  suddenly: '⚡', eventually: '🏁', nearly: '🤏', hardly: '🔍', immediately: '⚡', especially: '⭐', gradually: '📈', rarely: '💎', almost: '🤏',
};

// ============================================================================
// 3. Bảng 50+ Gốc từ Hy Lạp / Latinh / Old English / French (Etymology)
// ============================================================================

const ROOTS_CATALOG = [
  {
    id: 'tele',
    root: 'tele',
    origin: 'Greek',
    meaningVi: 'xa, từ xa',
    description: 'Gốc Hy Lạp "tele" (xa) tạo ra các từ chỉ thiết bị hoặc hoạt động truyền tải qua khoảng cách xa.',
    test: (w) => /\btele[a-z]+/.test(w),
    explain: (w) => `tele (xa) + phần gốc → "${w}" liên quan đến truyền/nhìn từ xa`,
  },
  {
    id: 'auto',
    root: 'auto',
    origin: 'Greek',
    meaningVi: 'tự động, chính mình',
    description: 'Gốc Hy Lạp "autos" (tự mình) dùng cho máy móc hoặc hành động tự vận hành không cần điều khiển tay.',
    test: (w) => /\bauto[a-z]+/.test(w),
    explain: (w) => `auto (tự động) → "${w}" nói về sự tự vận hành`,
  },
  {
    id: 'bio-viv',
    root: 'bio / viv',
    origin: 'Greek',
    meaningVi: 'sự sống, tồn tại',
    description: 'Gốc Hy Lạp "bio" và Latinh "viv/vit" đều mang nghĩa sự sống, sinh vật và khả năng sinh tồn.',
    test: (w) => /\b(bio[a-z]+|surviv[a-z]+|vital[a-z]*|vitamin|antibiotic)/.test(w),
    explain: (w) => `bio/viv (sự sống) → "${w}" gắn với sự sống hoặc sinh tồn`,
  },
  {
    id: 'hydro-aqua',
    root: 'hydro / aqua',
    origin: 'Greek',
    meaningVi: 'nước, chất lỏng',
    description: 'Gốc Hy Lạp "hydro" và Latinh "aqua" đều có nghĩa là nước, xuất hiện nhiều trong khoa học và sức khỏe.',
    test: (w) => /\b(hydr[a-z]+|aqu[a-z]+)/.test(w),
    explain: (w) => `hydro/aqua (nước) → "${w}" liên quan đến nước hoặc bổ sung nước`,
  },
  {
    id: 'geo',
    root: 'geo',
    origin: 'Greek',
    meaningVi: 'Trái Đất, địa lý',
    description: 'Gốc Hy Lạp "ge/geo" (đất, Trái Đất) tạo nên các từ về địa lý, bản đồ và cấu trúc bề mặt Trái Đất.',
    test: (w) => /\bgeo[a-z]+/.test(w),
    explain: (w) => `geo (Trái Đất) → "${w}" nghiên cứu về Trái Đất`,
  },
  {
    id: 'photo',
    root: 'photo',
    origin: 'Greek',
    meaningVi: 'ánh sáng',
    description: 'Gốc Hy Lạp "phos/photo" (ánh sáng) dùng trong nhiếp ảnh và khoa học về ánh sáng.',
    test: (w) => /\bphoto[a-z]*/.test(w),
    explain: (w) => `photo (ánh sáng) + graph (vẽ/ghi) → "${w}" ghi lại hình ảnh bằng ánh sáng`,
  },
  {
    id: 'graph',
    root: 'graph',
    origin: 'Greek',
    meaningVi: 'viết, vẽ, ghi chép',
    description: 'Gốc Hy Lạp "graphein" (viết, vẽ) nằm trong nhiều từ về ghi chép, bản đồ và hình ảnh.',
    test: (w) => /graph/.test(w),
    explain: (w) => `graph (viết/vẽ) → "${w}" liên quan đến ghi chép hoặc mô tả bằng hình ảnh`,
  },
  {
    id: 'phon',
    root: 'phon',
    origin: 'Greek',
    meaningVi: 'âm thanh, giọng nói',
    description: 'Gốc Hy Lạp "phone" (âm thanh) tạo ra nhóm từ về điện thoại, tai nghe và nhạc cụ.',
    test: (w) => /phon/.test(w),
    explain: (w) => `phon (âm thanh) → "${w}" liên quan đến truyền hoặc nghe âm thanh`,
  },
  {
    id: 'cycle',
    root: 'cycle',
    origin: 'Greek',
    meaningVi: 'vòng tròn, chu kỳ',
    description: 'Gốc Hy Lạp "kyklos" (bánh xe, vòng tròn) xuất hiện trong các từ về vòng tuần hoàn và xe đạp.',
    test: (w) => /cycl/.test(w),
    explain: (w) => `cycle (vòng tròn) → "${w}" mang ý nghĩa quay vòng hoặc tái sử dụng`,
  },
  {
    id: 'path',
    root: 'path',
    origin: 'Greek',
    meaningVi: 'cảm xúc, cảm nhận',
    description: 'Gốc Hy Lạp "pathos" (cảm xúc, nỗi niềm) tạo ra các từ về sự đồng cảm và thấu hiểu người khác.',
    test: (w) => /(sym|em|a)path/.test(w),
    explain: (w) => `path (cảm xúc) → "${w}" diễn tả sự chia sẻ và thấu hiểu cảm xúc`,
  },
  {
    id: 'meter-meas',
    root: 'meter / meas',
    origin: 'Greek',
    meaningVi: 'đo lường',
    description: 'Gốc Hy Lạp "metron" / Latinh "mensura" (đo đạc) dùng cho việc đo kích thước, thời gian và nhiệt độ.',
    test: (w) => /(meter|metre|measur)/.test(w),
    explain: (w) => `meter/meas (đo lường) → "${w}" chỉ hành động hoặc dụng cụ đo đạc`,
  },
  {
    id: 'hemi-semi',
    root: 'hemi / semi',
    origin: 'Greek',
    meaningVi: 'một nửa',
    description: 'Tiền tố Hy Lạp "hemi-" và Latinh "semi-" đều có nghĩa là một nửa (nửa hình cầu, nửa năm...).',
    test: (w) => /\b(hemi|semi)[a-z]+/.test(w),
    explain: (w) => `hemi/semi (một nửa) → "${w}" chỉ một nửa của tổng thể`,
  },
  {
    id: 'eco',
    root: 'eco',
    origin: 'Greek',
    meaningVi: 'ngôi nhà, môi trường sống',
    description: 'Gốc Hy Lạp "oikos" (ngôi nhà) mở rộng thành môi trường thiên nhiên và hệ sinh thái.',
    test: (w) => /\beco[a-z]+/.test(w),
    explain: (w) => `eco (môi trường sống) → "${w}" nói về hệ sinh thái tự nhiên`,
  },
  {
    id: 'psych-mind',
    root: 'mind / psych',
    origin: 'Old English',
    meaningVi: 'tâm trí, suy nghĩ',
    description: 'Nhóm gốc về tâm trí giúp trẻ liên kết các từ nói về sự tỉnh thức, ghi nhớ và suy ngẫm.',
    test: (w) => /\b(mind[a-z]*|remind|psych[a-z]*)/.test(w),
    explain: (w) => `mind/psych (tâm trí) → "${w}" liên quan đến nhận thức và ghi nhớ`,
  },
  {
    id: 'port',
    root: 'port',
    origin: 'Latin',
    meaningVi: 'mang, chuyên chở',
    description: 'Gốc Latinh "portare" (mang, chở) xuất hiện trong các từ về giao thông, sân bay và đưa tin.',
    test: (w) => /\b(airport|passport|report|reporter|transport|public transport|important|support|export|import|portion)\b/.test(w),
    explain: (w) => `port (mang/chở) → "${w}" gắn với việc vận chuyển hoặc mang tin tức`,
  },
  {
    id: 'vis-vid',
    root: 'vis / vid',
    origin: 'Latin',
    meaningVi: 'nhìn, quan sát',
    description: 'Gốc Latinh "videre" (nhìn thấy) tạo nên gia đình từ về tầm nhìn, giám sát và chuẩn bị trước.',
    test: (w) => /\b(supervis|provid|television|video|visit|vision|visual|advice|advise|revise|evident)/.test(w),
    explain: (w) => `vis/vid (nhìn) → "${w}" liên quan đến quan sát, trông coi hoặc nhìn trước`,
  },
  {
    id: 'aud',
    root: 'aud',
    origin: 'Latin',
    meaningVi: 'nghe, lắng nghe',
    description: 'Gốc Latinh "audire" (nghe) dùng cho khán giả lắng nghe buổi diễn và các thiết bị âm thanh.',
    test: (w) => /\b(audien|audio|auditor|applaud)/.test(w),
    explain: (w) => `aud (nghe) → "${w}" liên quan đến người nghe hoặc âm thanh vỗ tay`,
  },
  {
    id: 'spect',
    root: 'spect',
    origin: 'Latin',
    meaningVi: 'nhìn, xem xét',
    description: 'Gốc Latinh "specere" (nhìn kỹ) tạo ra các từ về góc nhìn, khán giả và sự mong đợi.',
    test: (w) => /(spect|expect|respect|inspect)/.test(w),
    explain: (w) => `spect (nhìn xem) → "${w}" mang nghĩa nhìn nhận hoặc chờ đợi`,
  },
  {
    id: 'scrib-script',
    root: 'scrib / script',
    origin: 'Latin',
    meaningVi: 'viết, kê đơn, mô tả',
    description: 'Gốc Latinh "scribere" (viết) tạo ra từ mô tả bằng lời và đơn thuốc bác sĩ viết.',
    test: (w) => /(scrib|script)/.test(w),
    explain: (w) => `scrib/script (viết) → "${w}" chỉ việc viết ra hoặc mô tả chi tiết`,
  },
  {
    id: 'struct',
    root: 'struct',
    origin: 'Latin',
    meaningVi: 'xây dựng, cấu trúc',
    description: 'Gốc Latinh "struere" (xây dựng) xuất hiện trong các từ về hạ tầng, kiến trúc và hướng dẫn.',
    test: (w) => /struct/.test(w),
    explain: (w) => `struct (xây dựng) → "${w}" chỉ hệ thống hoặc công trình được xây nên`,
  },
  {
    id: 'tract',
    root: 'tract',
    origin: 'Latin',
    meaningVi: 'kéo, thu hút',
    description: 'Gốc Latinh "trahere" (kéo lại) tạo ra từ điểm thu hút khách và hợp đồng kéo hai bên lại với nhau.',
    test: (w) => /(attract|contract|tractor|distract|extract)/.test(w),
    explain: (w) => `tract (kéo/thu hút) → "${w}" mang nghĩa kéo lại gần hoặc thu hút`,
  },
  {
    id: 'form',
    root: 'form',
    origin: 'Latin',
    meaningVi: 'hình dạng, khuôn mẫu',
    description: 'Gốc Latinh "forma" (hình dáng) giúp hiểu nhanh các từ về nền tảng, biểu diễn và biến đổi hình dạng.',
    test: (w) => /(platform|perform|transform|uniform|inform|formal)/.test(w),
    explain: (w) => `form (hình dạng) → "${w}" liên quan đến hình thức hoặc sự biến đổi`,
  },
  {
    id: 'pos-pon',
    root: 'pos / pon',
    origin: 'Latin',
    meaningVi: 'đặt, để vào vị trí',
    description: 'Gốc Latinh "ponere" (đặt, xếp) xuất hiện trong sáng tác nhạc, đặt cọc, tư thế và đối thủ.',
    test: (w) => /\b(compos|deposit|opponent|posture|suppos|positiv|position|propos|expos)/.test(w),
    explain: (w) => `pos/pon (đặt/xếp) → "${w}" bắt nguồn từ hành động đặt vào một vị trí`,
  },
  {
    id: 'duc-duct',
    root: 'duc / duct',
    origin: 'Latin',
    meaningVi: 'dẫn dắt, đưa đi',
    description: 'Gốc Latinh "ducere" (dẫn dắt) nằm trong giáo dục (dẫn mở trí tuệ) và cắt giảm (đưa xuống).',
    test: (w) => /\b(educat|reduc|produc|introduc|conduct)/.test(w),
    explain: (w) => `duc/duct (dẫn dắt) → "${w}" liên quan đến dẫn dắt hoặc điều chỉnh mức độ`,
  },
  {
    id: 'fac-fic',
    root: 'fac / fic',
    origin: 'Latin',
    meaningVi: 'làm ra, tạo nên',
    description: 'Gốc Latinh "facere" (làm, chế tạo) tạo nên các từ về nhân tạo, hiệu quả và bằng cấp chuyên môn.',
    test: (w) => /\b(artific|efficien|qualif|certif|benefic|manufact|satisf)/.test(w),
    explain: (w) => `fac/fic (làm/tạo) → "${w}" nói về việc tạo ra hoặc đạt chuẩn`,
  },
  {
    id: 'fer',
    root: 'fer',
    origin: 'Latin',
    meaningVi: 'mang, đưa tới',
    description: 'Gốc Latinh "ferre" (mang theo) tạo ra từ yêu thích hơn (đưa lên trước) và trọng tài.',
    test: (w) => /\b(prefer|referee|differ|offer|transfer|suffer)/.test(w),
    explain: (w) => `fer (mang/đưa) → "${w}" mang nghĩa đặt lên trước hoặc chuyển trao`,
  },
  {
    id: 'gen',
    root: 'gen',
    origin: 'Latin',
    meaningVi: 'sinh ra, thế hệ, giống loài',
    description: 'Gốc Latinh/Hy Lạp "gen" (sinh ra, nguồn gốc) tạo nên từ thế hệ và lòng hào phóng.',
    test: (w) => /\b(generat|generous|general|gentle|oxygen)/.test(w),
    explain: (w) => `gen (sinh ra/giống loài) → "${w}" gắn với thế hệ hoặc bản chất cao quý`,
  },
  {
    id: 'grad',
    root: 'grad',
    origin: 'Latin',
    meaningVi: 'bước đi, cấp bậc',
    description: 'Gốc Latinh "gradus" (bước, bậc thang) dùng cho tốt nghiệp (lên bậc mới) và tiến triển từng bước.',
    test: (w) => /\b(graduat|gradual|grade|upgrade)/.test(w),
    explain: (w) => `grad (bước/bậc) → "${w}" diễn tả sự đi lên từng bước hoặc hoàn thành bậc học`,
  },
  {
    id: 'jur-jus',
    root: 'jur / jus',
    origin: 'Latin',
    meaningVi: 'luật pháp, công bằng',
    description: 'Gốc Latinh "jus/juris" (luật lệ, lẽ phải) tạo nên từ công lý và sự tổn thương (trái lẽ).',
    test: (w) => /\b(justic|injur|jury|adjust)/.test(w),
    explain: (w) => `jur/jus (luật/công bằng) → "${w}" liên quan đến công lý hoặc tổn hại`,
  },
  {
    id: 'man-manu',
    root: 'man',
    origin: 'Latin',
    meaningVi: 'bàn tay, điều khiển',
    description: 'Gốc Latinh "manus" (bàn tay) mở rộng sang hành động quản lý, điều hành công việc.',
    test: (w) => /\b(manag|manual|manuscript|command|demand)/.test(w),
    explain: (w) => `man (bàn tay) → "${w}" chỉ việc khéo léo điều khiển và quản lý`,
  },
  {
    id: 'mov-mot',
    root: 'mov / mot',
    origin: 'Latin',
    meaningVi: 'di chuyển, thúc đẩy',
    description: 'Gốc Latinh "movere" (chuyển động) tạo nên các từ về động lực, thăng tiến và làm việc từ xa.',
    test: (w) => /\b(mov|motivat|promot|remot|emotion|motor)/.test(w),
    explain: (w) => `mov/mot (di chuyển) → "${w}" mang nghĩa chuyển động hoặc thúc đẩy tiến lên`,
  },
  {
    id: 'serv',
    root: 'serv',
    origin: 'Latin',
    meaningVi: 'giữ gìn, bảo vệ',
    description: 'Gốc Latinh "servare" (giữ lại, bảo vệ) dùng trong bảo tồn thiên nhiên và đặt giữ chỗ trước.',
    test: (w) => /\b(conserv|reserv|observ|preserv|deserv|servic)/.test(w),
    explain: (w) => `serv (giữ gìn) → "${w}" chỉ việc bảo vệ hoặc giữ chỗ trước`,
  },
  {
    id: 'sign',
    root: 'sign',
    origin: 'Latin',
    meaningVi: 'dấu hiệu, ký tên',
    description: 'Gốc Latinh "signum" (dấu hiệu) tạo ra bài tập được giao, nhà thiết kế và đơn xin nghỉ.',
    test: (w) => /(assign|design|resign|signal|signatur)/.test(w),
    explain: (w) => `sign (dấu hiệu/ký) → "${w}" gắn với việc đánh dấu, phác thảo hoặc ký nhận`,
  },
  {
    id: 'sta-st',
    root: 'sta / st',
    origin: 'Latin',
    meaningVi: 'đứng vững, bền bỉ',
    description: 'Gốc Latinh "stare" (đứng) tạo ra nhóm từ về sức bền, sân vận động, trạm dừng và điểm đến.',
    test: (w) => /\b(stamina|stadium|station|destinat|install|startup|sustain|establish|constant|distance)/.test(w),
    explain: (w) => `sta (đứng vững) → "${w}" liên quan đến vị trí cố định hoặc sức bền vững`,
  },
  {
    id: 'ten-tain',
    root: 'ten / tain',
    origin: 'Latin',
    meaningVi: 'nắm giữ, duy trì',
    description: 'Gốc Latinh "tenere" (giữ lấy) tạo ra người thuê nhà, giải trí và sự phát triển bền vững.',
    test: (w) => /\b(tenant|entertain|sustain|contain|maintain|obtain|attention)/.test(w),
    explain: (w) => `ten/tain (giữ lấy) → "${w}" mang nghĩa nắm giữ hoặc duy trì lâu dài`,
  },
  {
    id: 'ven-vent',
    root: 'ven / vent',
    origin: 'Latin',
    meaningVi: 'đi đến, tìm ra',
    description: 'Gốc Latinh "venire" (đến) tạo ra nhà phát minh (người tìm đến cái mới) và kết quả cuối cùng.',
    test: (w) => /\b(invent|eventual|event|prevent|adventur|convenien|revenu)/.test(w),
    explain: (w) => `ven/vent (đi đến) → "${w}" chỉ sự xuất hiện, phát minh hoặc nguồn thu đến`,
  },
  {
    id: 'vers-vert',
    root: 'vers / vert',
    origin: 'Latin',
    meaningVi: 'xoay chuyển, đa dạng',
    description: 'Gốc Latinh "vertere" (xoay hướng) tạo nên sự đa dạng và quảng cáo (hướng sự chú ý tới).',
    test: (w) => /(divers|advertis|convers|univers|annivers|revers)/.test(w),
    explain: (w) => `vers/vert (xoay/hướng) → "${w}" diễn tả sự chuyển hướng hoặc nhiều sắc thái`,
  },
  {
    id: 'ped',
    root: 'ped',
    origin: 'Latin',
    meaningVi: 'bàn chân, đi bộ',
    description: 'Gốc Latinh "pes/pedis" (bàn chân) giúp nhận ra ngay từ người đi bộ trên đường.',
    test: (w) => /\b(pedestrian|pedal|expedition)/.test(w),
    explain: (w) => `ped (bàn chân) → "${w}" chỉ người hoặc hành động di chuyển bằng chân`,
  },
  {
    id: 'rupt',
    root: 'rupt',
    origin: 'Latin',
    meaningVi: 'vỡ, đứt gãy',
    description: 'Gốc Latinh "rumpere" (làm vỡ) xuất hiện trong phá sản (bàn ngân hàng bị vỡ) và gián đoạn.',
    test: (w) => /rupt/.test(w),
    explain: (w) => `rupt (vỡ/đứt) → "${w}" diễn tả sự đổ vỡ hoặc gián đoạn`,
  },
  {
    id: 'nov',
    root: 'nov',
    origin: 'Latin',
    meaningVi: 'mới mẻ',
    description: 'Gốc Latinh "novus" (mới) tạo ra động từ cải tạo làm mới ngôi nhà hoặc đổi mới sáng tạo.',
    test: (w) => /\b(renovat|innovat|novel)/.test(w),
    explain: (w) => `nov (mới) → "${w}" mang nghĩa làm mới lại hoặc sáng tạo cái mới`,
  },
  {
    id: 'loc',
    root: 'loc',
    origin: 'Latin',
    meaningVi: 'nơi chốn, địa điểm',
    description: 'Gốc Latinh "locus" (vị trí) tạo ra từ thuộc về địa phương và vị trí địa lý.',
    test: (w) => /\b(local|locat|relocat)/.test(w),
    explain: (w) => `loc (nơi chốn) → "${w}" chỉ địa điểm hoặc thuộc về vùng địa phương`,
  },
  {
    id: 're-',
    root: 're-',
    origin: 'Latin',
    meaningVi: 'lại, quay lại',
    description: 'Tiền tố Latinh "re-" rất phổ biến, nghĩa là làm lại một lần nữa hoặc quay trở về trạng thái ban đầu.',
    test: (w) => /\b(recycl|recover|repair|replac|refill|reply|reconcil|rehears|recreat|refund|review|return|remember|repeat|reuse)\b|^(recycle|recovery|recover|repair|replace|refill|reply|reconcile|rehearsal|recreation|refund|recreation)/.test(w),
    explain: (w) => `re- (lại/quay về) → "${w}" mang ý nghĩa làm lại hoặc khôi phục`,
  },
  {
    id: 'pre-',
    root: 'pre-',
    origin: 'Latin',
    meaningVi: 'trước, sẵn trước',
    description: 'Tiền tố Latinh "pre-" (trước) giúp nhận biết các hành động chuẩn bị, phòng ngừa hoặc ưu tiên trước.',
    test: (w) => /\b(prepar|precaut|premier|prescript|prefer|predict|prevent)/.test(w),
    explain: (w) => `pre- (trước) → "${w}" chỉ việc làm trước hoặc chuẩn bị sớm`,
  },
  {
    id: 'inter-',
    root: 'inter-',
    origin: 'Latin',
    meaningVi: 'giữa, lẫn nhau',
    description: 'Tiền tố Latinh "inter-" (ở giữa) dùng cho sự tương tác hai chiều như phỏng vấn, thực tập, kết nối.',
    test: (w) => /\binter[a-z]+/.test(w),
    explain: (w) => `inter- (giữa/lẫn nhau) → "${w}" diễn tả sự trao đổi hoặc ở giữa các bên`,
  },
  {
    id: 'trans-',
    root: 'trans-',
    origin: 'Latin',
    meaningVi: 'xuyên qua, chuyển đổi',
    description: 'Tiền tố Latinh "trans-" (vượt qua) tạo ra các từ về giao dịch, biến hóa và vận tải.',
    test: (w) => /\btrans[a-z]+|\bpublic transport\b/.test(w),
    explain: (w) => `trans- (chuyển qua) → "${w}" chỉ sự dịch chuyển từ bên này sang bên kia`,
  },
  {
    id: 'sub-',
    root: 'sub-',
    origin: 'Latin',
    meaningVi: 'dưới, phụ, ngoại ô',
    description: 'Tiền tố Latinh "sub-" (bên dưới, gần kề) xuất hiện trong phụ đề phim và vùng ngoại ô.',
    test: (w) => /\b(suburb|subtitl|subway|submarin|subject|submit)/.test(w),
    explain: (w) => `sub- (bên dưới/phụ) → "${w}" chỉ phần nằm dưới hoặc vùng ven ngoài`,
  },
  {
    id: 'co-com-con',
    root: 'co / com / con',
    origin: 'Latin',
    meaningVi: 'cùng nhau, kết hợp',
    description: 'Tiền tố Latinh "co-/com-/con-" (cùng nhau) xuất hiện dày đặc trong các từ về cộng đồng, hợp tác và kết nối.',
    test: (w) => /\b(collaborat|colleagu|communit|companion|compromis|commut|connect|collect|competit|conflict|collis|complain|consider|convinc|confiden|congest|commerc|consumer)/.test(w),
    explain: (w) => `co/com/con (cùng nhau) → "${w}" nhấn mạnh sự gắn kết hoặc tương tác giữa nhiều người/vật`,
  },
  {
    id: 'ex-',
    root: 'ex-',
    origin: 'Latin',
    meaningVi: 'ra ngoài, vượt khỏi',
    description: 'Tiền tố Latinh "ex-" (ra ngoài) giúp trẻ hiểu nhanh lối thoát hiểm, chuyến đi chơi xa, triển lãm và mở rộng.',
    test: (w) => /\b(excurs|exhibit|expand|experien|experim|explain|exhaust|evacuat|expressway|expenditur|extinct|emergency exit|fire extinguisher)/.test(w),
    explain: (w) => `ex- (ra ngoài) → "${w}" diễn tả hướng mở ra, thoát ra hoặc bộc lộ ra ngoài`,
  },
  {
    id: 'dis-',
    root: 'dis-',
    origin: 'Latin',
    meaningVi: 'không, tách rời, ngược lại',
    description: 'Tiền tố Latinh "dis-" thường đảo ngược nghĩa hoặc diễn tả sự tách mở, khám phá điều ẩn giấu.',
    test: (w) => /\b(disadvantag|disappoint|discount|discover|discuss|disaster|disease|disagree)/.test(w),
    explain: (w) => `dis- (ngược/tách mở) → "${w}" đảo chiều nghĩa hoặc mở ra điều mới`,
  },
  {
    id: 'un-in-im',
    root: 'un / in / im / il',
    origin: 'Old English',
    meaningVi: 'không, phủ định',
    description: 'Các tiền tố phủ định phổ biến trong tiếng Anh giúp tạo từ trái nghĩa chỉ trong tích tắc.',
    test: (w) => /\b(unfortunat|unhappy|illegal|insomnia|impossibl|impatient|incorrect|informal)/.test(w),
    explain: (w) => `tiền tố phủ định (un/il/in) → "${w}" mang nghĩa trái ngược với gốc từ`,
  },
  {
    id: 'mis-',
    root: 'mis-',
    origin: 'Old English',
    meaningVi: 'sai, nhầm lẫn',
    description: 'Tiền tố Old English "mis-" (sai lệch) đặt trước động từ để chỉ hành động làm nhầm hoặc hiểu lầm.',
    test: (w) => /\b(misunderstand|mistake|misplace|mislead)/.test(w),
    explain: (w) => `mis- (sai/nhầm) → "${w}" chỉ sự nhầm lẫn`,
  },
  {
    id: 'ful',
    root: '-ful',
    origin: 'Old English',
    meaningVi: 'đầy, tràn ngập',
    description: 'Hậu tố Old English "-ful" (đầy ắp) biến danh từ thành tính từ miêu tả tính chất nổi bật.',
    test: (w) => /[a-z]{3,}ful(ness)?\b/.test(w),
    explain: (w) => `-ful (đầy ắp) → "${w}" mô tả trạng thái tràn đầy tính chất đó`,
  },
  {
    id: 'less',
    root: '-less',
    origin: 'Old English',
    meaningVi: 'không có, thiếu',
    description: 'Hậu tố Old English "-less" (không có) trái nghĩa trực tiếp với "-ful" (ví dụ: wireless = không dây).',
    test: (w) => /[a-z]{3,}less\b/.test(w),
    explain: (w) => `-less (không có) → "${w}" chỉ trạng thái không có thứ đó`,
  },
  {
    id: 'chron-temp',
    root: 'temp / time',
    origin: 'Latin',
    meaningVi: 'thời gian, nhịp độ',
    description: 'Gốc Latinh "tempus" (thời gian/thời tiết) liên kết nhiệt độ, thời khóa biểu và các từ về thời gian.',
    test: (w) => /\b(temperatur|timetable|overtime|part-time|temporary|contemporary)/.test(w),
    explain: (w) => `temp/time (thời gian/trạng thái) → "${w}" gắn với thời gian hoặc mức nhiệt`,
  },
];

// ============================================================================
// 4. Bảng Đồng nghĩa (Synonyms) & Trái nghĩa (Antonyms) chuẩn hóa
// ============================================================================

const ANTONYM_PAIRS = [
  ['big', 'small'], ['tall', 'short'], ['long', 'short'], ['hot', 'cold'], ['fast', 'slow'],
  ['happy', 'sad'], ['good', 'bad'], ['new', 'old'], ['clean', 'dirty'], ['easy', 'hard'],
  ['loud', 'quiet'], ['light', 'heavy'], ['open', 'closed'], ['up', 'down'], ['day', 'night'],
  ['morning', 'evening'], ['always', 'never'], ['inside', 'outside'], ['upstairs', 'downstairs'],
  ['here', 'there'], ['near', 'far'], ['full', 'empty'], ['many', 'few'], ['all', 'none'],
  ['yes', 'no'], ['hello', 'goodbye'], ['win', 'lose'], ['buy', 'sell'], ['give', 'take'],
  ['push', 'pull'], ['start', 'stop'], ['come', 'go'], ['sit', 'stand'], ['wake', 'sleep'],
  ['laugh', 'cry'], ['love', 'hate'], ['friend', 'enemy'], ['rich', 'poor'], ['strong', 'weak'],
  ['early', 'late'], ['right', 'wrong'], ['safe', 'dangerous'], ['expensive', 'cheap'],
  ['advantage', 'disadvantage'], ['agree', 'disagree'], ['positive', 'negative'],
  ['optimistic', 'pessimistic'], ['increase', 'reduce'], ['admit', 'deny'],
  ['borrow', 'lend'], ['employer', 'employee'], ['landlord', 'tenant'],
  ['wholesale', 'retail'], ['profit', 'loss'], ['victory', 'defeat'],
  ['legal', 'illegal'], ['calm', 'stressful'], ['confident', 'shy'],
  ['generous', 'selfish'], ['loyal', 'disloyal'], ['casual', 'formal'],
  ['freezing', 'boiling'], ['mild', 'harsh'], ['rural', 'urban'],
  ['amateur', 'professional'], ['artificial', 'natural'], ['synthetic', 'natural'],
  ['fortunately', 'unfortunately'], ['gradually', 'suddenly'], ['rarely', 'often'],
  ['ancient', 'modern'], ['crowded', 'empty'], ['spacious', 'cramped'],
  ['remember', 'forget'], ['accept', 'refuse'], ['expand', 'shrink'],
  ['appear', 'disappear'], ['encourage', 'discourage'], ['deposit', 'withdraw'],
  ['departure', 'arrival'], ['public', 'private'], ['local', 'international'],
];

const SYNONYM_GROUPS = [
  ['happy', 'glad', 'cheerful', 'joyful'],
  ['sad', 'unhappy', 'upset'],
  ['big', 'large', 'huge', 'spacious'],
  ['small', 'little', 'tiny'],
  ['fast', 'quick', 'rapid'],
  ['smart', 'clever', 'intelligent', 'bright'],
  ['nice', 'kind', 'friendly', 'pleasant'],
  ['angry', 'mad', 'furious'],
  ['scared', 'afraid', 'frightened'],
  ['tired', 'exhausted', 'sleepy'],
  ['delicious', 'tasty', 'yummy'],
  ['beautiful', 'pretty', 'lovely', 'elegant'],
  ['start', 'begin', 'launch'],
  ['finish', 'complete', 'end'],
  ['buy', 'purchase'],
  ['fix', 'repair', 'mend'],
  ['help', 'assist', 'support'],
  ['look', 'see', 'watch', 'observe', 'notice'],
  ['speak', 'talk', 'chat', 'discuss'],
  ['answer', 'reply', 'respond'],
  ['choose', 'pick', 'select', 'prefer'],
  ['make', 'create', 'build', 'produce'],
  ['get', 'receive', 'obtain'],
  ['keep', 'save', 'preserve', 'conserve'],
  ['change', 'transform', 'adapt', 'renovate'],
  ['grow', 'develop', 'increase', 'expand'],
  ['cut', 'reduce', 'decrease'],
  ['try', 'attempt'],
  ['think', 'consider', 'suppose', 'believe', 'assume'],
  ['guess', 'estimate', 'predict', 'forecast'],
  ['trip', 'journey', 'excursion', 'tour'],
  ['bag', 'luggage', 'suitcase', 'backpack'],
  ['job', 'work', 'profession', 'career'],
  ['coworker', 'colleague', 'teammate'],
  ['friend', 'companion', 'buddy'],
  ['home', 'house', 'apartment', 'accommodation'],
  ['shop', 'store', 'market'],
  ['gift', 'present', 'souvenir'],
  ['prize', 'trophy', 'medal', 'award'],
  ['rule', 'regulation', 'law'],
  ['storm', 'hurricane', 'blizzard', 'thunderstorm'],
  ['rain', 'downpour', 'monsoon'],
  ['wind', 'breeze'],
  ['hurt', 'injured', 'damage'],
  ['rescue', 'save'],
  ['explain', 'describe', 'clarify'],
  ['suggest', 'recommend', 'propose'],
  ['persuade', 'convince'],
  ['collaborate', 'cooperate', 'teamwork'],
  ['nearly', 'almost'],
  ['immediately', 'instantly', 'right away'],
  ['definitely', 'certainly', 'surely'],
  ['probably', 'likely', 'perhaps'],
  ['actually', 'really', 'in fact'],
  ['eventually', 'finally', 'at last'],
  ['suddenly', 'all of a sudden', 'unexpectedly'],
  ['fortunately', 'luckily'],
  ['unfortunately', 'sadly', 'unluckily'],
  ['hardly', 'barely', 'scarcely'],
  ['especially', 'particularly'],
  ['rarely', 'seldom'],
  ['gradually', 'slowly', 'step by step'],
  ['wellness', 'wellbeing', 'health'],
  ['stamina', 'endurance'],
  ['flavour', 'taste'],
  ['garment', 'clothing', 'outfit'],
  ['celebrate', 'commemorate'],
  ['tradition', 'custom', 'heritage'],
  ['inventor', 'creator', 'pioneer'],
  ['device', 'gadget', 'appliance'],
  ['viewer', 'spectator', 'audience'],
  ['journalist', 'reporter'],
  ['budget', 'plan', 'finance'],
  ['discount', 'bargain', 'sale'],
  ['promise', 'vow', 'guarantee'],
  ['apologize', 'say sorry'],
  ['trustworthy', 'reliable', 'loyal'],
  ['ambitious', 'driven', 'determined'],
  ['enthusiastic', 'excited', 'eager', 'passionate'],
  ['frustrated', 'annoyed', 'upset'],
  ['lonely', 'alone', 'isolated'],
  ['sympathy', 'empathy', 'compassion'],
];

const ANTONYM_MAP = new Map();
for (const [a, b] of ANTONYM_PAIRS) {
  if (!ANTONYM_MAP.has(a)) ANTONYM_MAP.set(a, new Set());
  if (!ANTONYM_MAP.has(b)) ANTONYM_MAP.set(b, new Set());
  ANTONYM_MAP.get(a).add(b);
  ANTONYM_MAP.get(b).add(a);
}

const SYNONYM_MAP = new Map();
for (const group of SYNONYM_GROUPS) {
  for (const w of group) {
    if (!SYNONYM_MAP.has(w)) SYNONYM_MAP.set(w, new Set());
    for (const other of group) {
      if (other !== w) SYNONYM_MAP.get(w).add(other);
    }
  }
}

// ============================================================================
// 5. Gia đình từ (Word Family) curated cho các nhóm từ phổ biến
// ============================================================================

const CURATED_WORD_FAMILIES = [
  [
    { word: 'educate', pos: 'verb', vi: 'giáo dục' },
    { word: 'education', pos: 'noun', vi: 'nền giáo dục' },
    { word: 'educational', pos: 'adjective', vi: 'mang tính giáo dục' },
  ],
  [
    { word: 'create', pos: 'verb', vi: 'sáng tạo' },
    { word: 'creativity', pos: 'noun', vi: 'sự sáng tạo' },
    { word: 'creative', pos: 'adjective', vi: 'sáng tạo' },
  ],
  [
    { word: 'perform', pos: 'verb', vi: 'biểu diễn' },
    { word: 'performance', pos: 'noun', vi: 'buổi biểu diễn' },
    { word: 'performer', pos: 'noun', vi: 'nghệ sĩ biểu diễn' },
  ],
  [
    { word: 'celebrate', pos: 'verb', vi: 'ăn mừng, kỷ niệm' },
    { word: 'celebration', pos: 'noun', vi: 'lễ kỷ niệm' },
    { word: 'celebrity', pos: 'noun', vi: 'người nổi tiếng' },
  ],
  [
    { word: 'connect', pos: 'verb', vi: 'kết nối' },
    { word: 'connection', pos: 'noun', vi: 'sự kết nối' },
    { word: 'connected', pos: 'adjective', vi: 'được kết nối' },
  ],
  [
    { word: 'pollute', pos: 'verb', vi: 'gây ô nhiễm' },
    { word: 'pollution', pos: 'noun', vi: 'sự ô nhiễm' },
    { word: 'polluted', pos: 'adjective', vi: 'bị ô nhiễm' },
  ],
  [
    { word: 'conserve', pos: 'verb', vi: 'bảo tồn' },
    { word: 'conservation', pos: 'noun', vi: 'sự bảo tồn' },
    { word: 'conservative', pos: 'adjective', vi: 'bảo thủ / giữ gìn' },
  ],
  [
    { word: 'protect', pos: 'verb', vi: 'bảo vệ' },
    { word: 'protection', pos: 'noun', vi: 'sự bảo vệ' },
    { word: 'protective', pos: 'adjective', vi: 'có tính bảo vệ' },
  ],
  [
    { word: 'manage', pos: 'verb', vi: 'quản lý' },
    { word: 'management', pos: 'noun', vi: 'sự quản lý' },
    { word: 'manager', pos: 'noun', vi: 'người quản lý' },
  ],
  [
    { word: 'employ', pos: 'verb', vi: 'tuyển dụng' },
    { word: 'employer', pos: 'noun', vi: 'nhà tuyển dụng' },
    { word: 'employee', pos: 'noun', vi: 'nhân viên' },
    { word: 'employment', pos: 'noun', vi: 'việc làm' },
  ],
  [
    { word: 'confident', pos: 'adjective', vi: 'tự tin' },
    { word: 'confidence', pos: 'noun', vi: 'sự tự tin' },
    { word: 'confidently', pos: 'adverb', vi: 'một cách tự tin' },
  ],
  [
    { word: 'prefer', pos: 'verb', vi: 'thích hơn' },
    { word: 'preference', pos: 'noun', vi: 'sở thích ưu tiên' },
    { word: 'preferable', pos: 'adjective', vi: 'đáng chọn hơn' },
  ],
  [
    { word: 'invest', pos: 'verb', vi: 'đầu tư' },
    { word: 'investment', pos: 'noun', vi: 'khoản đầu tư' },
    { word: 'investor', pos: 'noun', vi: 'nhà đầu tư' },
  ],
  [
    { word: 'compete', pos: 'verb', vi: 'cạnh tranh' },
    { word: 'competitor', pos: 'noun', vi: 'đối thủ cạnh tranh' },
    { word: 'competition', pos: 'noun', vi: 'cuộc thi, sự cạnh tranh' },
  ],
  [
    { word: 'advertise', pos: 'verb', vi: 'quảng cáo' },
    { word: 'advertising', pos: 'noun', vi: 'ngành quảng cáo' },
    { word: 'advertisement', pos: 'noun', vi: 'mẩu quảng cáo' },
  ],
  [
    { word: 'invent', pos: 'verb', vi: 'phát minh' },
    { word: 'inventor', pos: 'noun', vi: 'nhà phát minh' },
    { word: 'invention', pos: 'noun', vi: 'sự phát minh' },
  ],
  [
    { word: 'discover', pos: 'verb', vi: 'khám phá' },
    { word: 'discovery', pos: 'noun', vi: 'sự khám phá' },
  ],
  [
    { word: 'recover', pos: 'verb', vi: 'hồi phục' },
    { word: 'recovery', pos: 'noun', vi: 'sự hồi phục' },
  ],
  [
    { word: 'reserve', pos: 'verb', vi: 'đặt trước' },
    { word: 'reservation', pos: 'noun', vi: 'việc đặt chỗ trước' },
  ],
  [
    { word: 'qualify', pos: 'verb', vi: 'đủ điều kiện' },
    { word: 'qualified', pos: 'adjective', vi: 'đủ trình độ' },
    { word: 'qualification', pos: 'noun', vi: 'bằng cấp, năng lực' },
  ],
  [
    { word: 'promote', pos: 'verb', vi: 'thăng chức, quảng bá' },
    { word: 'promotion', pos: 'noun', vi: 'sự thăng chức' },
  ],
  [
    { word: 'injure', pos: 'verb', vi: 'làm bị thương' },
    { word: 'injured', pos: 'adjective', vi: 'bị thương' },
    { word: 'injury', pos: 'noun', vi: 'vết thương' },
  ],
  [
    { word: 'tradition', pos: 'noun', vi: 'truyền thống' },
    { word: 'traditional', pos: 'adjective', vi: 'thuộc truyền thống' },
    { word: 'traditionally', pos: 'adverb', vi: 'theo truyền thống' },
  ],
  [
    { word: 'custom', pos: 'noun', vi: 'phong tục' },
    { word: 'customary', pos: 'adjective', vi: 'theo thông lệ' },
  ],
  [
    { word: 'nutrition', pos: 'noun', vi: 'dinh dưỡng' },
    { word: 'nutritionist', pos: 'noun', vi: 'chuyên gia dinh dưỡng' },
    { word: 'nutritious', pos: 'adjective', vi: 'bổ dưỡng' },
  ],
  [
    { word: 'meditate', pos: 'verb', vi: 'thiền định' },
    { word: 'meditation', pos: 'noun', vi: 'sự thiền định' },
  ],
  [
    { word: 'endure', pos: 'verb', vi: 'chịu đựng, bền bỉ' },
    { word: 'endurance', pos: 'noun', vi: 'sức bền bỉ' },
  ],
  [
    { word: 'argue', pos: 'verb', vi: 'tranh luận' },
    { word: 'argument', pos: 'noun', vi: 'cuộc tranh luận' },
  ],
  [
    { word: 'agree', pos: 'verb', vi: 'đồng ý' },
    { word: 'agreement', pos: 'noun', vi: 'sự đồng ý, thỏa thuận' },
    { word: 'disagree', pos: 'verb', vi: 'không đồng ý' },
  ],
  [
    { word: 'trust', pos: 'verb', vi: 'tin tưởng' },
    { word: 'trustworthy', pos: 'adjective', vi: 'đáng tin cậy' },
  ],
  [
    { word: 'commute', pos: 'verb', vi: 'đi lại hằng ngày' },
    { word: 'commuter', pos: 'noun', vi: 'người đi làm xa mỗi ngày' },
  ],
  [
    { word: 'report', pos: 'verb', vi: 'báo cáo, đưa tin' },
    { word: 'reporter', pos: 'noun', vi: 'phóng viên' },
  ],
  [
    { word: 'photograph', pos: 'noun', vi: 'bức ảnh' },
    { word: 'photography', pos: 'noun', vi: 'nhiếp ảnh' },
    { word: 'photographer', pos: 'noun', vi: 'nhiếp ảnh gia' },
  ],
  [
    { word: 'sculpt', pos: 'verb', vi: 'điêu khắc' },
    { word: 'sculptor', pos: 'noun', vi: 'nhà điêu khắc' },
    { word: 'sculpture', pos: 'noun', vi: 'tác phẩm điêu khắc' },
  ],
  [
    { word: 'compose', pos: 'verb', vi: 'sáng tác' },
    { word: 'composer', pos: 'noun', vi: 'nhà soạn nhạc' },
  ],
  [
    { word: 'happy', pos: 'adjective', vi: 'vui vẻ' },
    { word: 'happiness', pos: 'noun', vi: 'hạnh phúc' },
    { word: 'happily', pos: 'adverb', vi: 'một cách vui vẻ' },
  ],
  [
    { word: 'health', pos: 'noun', vi: 'sức khỏe' },
    { word: 'healthy', pos: 'adjective', vi: 'khỏe mạnh' },
  ],
  [
    { word: 'sun', pos: 'noun', vi: 'mặt trời' },
    { word: 'sunny', pos: 'adjective', vi: 'có nắng' },
  ],
  [
    { word: 'rain', pos: 'noun', vi: 'cơn mưa' },
    { word: 'rainy', pos: 'adjective', vi: 'có mưa' },
  ],
  [
    { word: 'cloud', pos: 'noun', vi: 'đám mây' },
    { word: 'cloudy', pos: 'adjective', vi: 'nhiều mây' },
  ],
  [
    { word: 'wind', pos: 'noun', vi: 'cơn gió' },
    { word: 'windy', pos: 'adjective', vi: 'có gió' },
  ],
  [
    { word: 'snow', pos: 'noun', vi: 'tuyết' },
    { word: 'snowy', pos: 'adjective', vi: 'có tuyết' },
  ],
  [
    { word: 'fortunate', pos: 'adjective', vi: 'may mắn' },
    { word: 'fortunately', pos: 'adverb', vi: 'may mắn thay' },
    { word: 'unfortunately', pos: 'adverb', vi: 'không may thay' },
  ],
  [
    { word: 'explain', pos: 'verb', vi: 'giải thích' },
    { word: 'explanation', pos: 'noun', vi: 'lời giải thích' },
  ],
  [
    { word: 'describe', pos: 'verb', vi: 'miêu tả' },
    { word: 'description', pos: 'noun', vi: 'sự miêu tả' },
  ],
  [
    { word: 'suggest', pos: 'verb', vi: 'gợi ý' },
    { word: 'suggestion', pos: 'noun', vi: 'lời gợi ý' },
  ],
  [
    { word: 'apologize', pos: 'verb', vi: 'xin lỗi' },
    { word: 'apology', pos: 'noun', vi: 'lời xin lỗi' },
  ],
  [
    { word: 'announce', pos: 'verb', vi: 'thông báo' },
    { word: 'announcement', pos: 'noun', vi: 'bản thông báo' },
  ],
  [
    { word: 'develop', pos: 'verb', vi: 'phát triển' },
    { word: 'development', pos: 'noun', vi: 'sự phát triển' },
  ],
  [
    { word: 'achieve', pos: 'verb', vi: 'đạt được' },
    { word: 'achievement', pos: 'noun', vi: 'thành tựu' },
  ],
  [
    { word: 'prepare', pos: 'verb', vi: 'chuẩn bị' },
    { word: 'preparation', pos: 'noun', vi: 'sự chuẩn bị' },
  ],
  [
    { word: 'imagine', pos: 'verb', vi: 'tưởng tượng' },
    { word: 'imagination', pos: 'noun', vi: 'trí tưởng tượng' },
    { word: 'imaginative', pos: 'adjective', vi: 'giàu trí tưởng tượng' },
  ],
  [
    { word: 'appreciate', pos: 'verb', vi: 'trân trọng' },
    { word: 'appreciation', pos: 'noun', vi: 'sự trân trọng' },
  ],
  [
    { word: 'responsible', pos: 'adjective', vi: 'có trách nhiệm' },
    { word: 'responsibility', pos: 'noun', vi: 'trách nhiệm' },
  ],
  [
    { word: 'patient', pos: 'adjective', vi: 'kiên nhẫn' },
    { word: 'patience', pos: 'noun', vi: 'sự kiên nhẫn' },
  ],
  [
    { word: 'stress', pos: 'noun', vi: 'căng thẳng' },
    { word: 'stressful', pos: 'adjective', vi: 'gây căng thẳng' },
  ],
  [
    { word: 'motivate', pos: 'verb', vi: 'tạo động lực' },
    { word: 'motivation', pos: 'noun', vi: 'động lực' },
  ],
  [
    { word: 'friend', pos: 'noun', vi: 'bạn bè' },
    { word: 'friendly', pos: 'adjective', vi: 'thân thiện' },
    { word: 'friendship', pos: 'noun', vi: 'tình bạn' },
  ],
  [
    { word: 'teach', pos: 'verb', vi: 'dạy học' },
    { word: 'teacher', pos: 'noun', vi: 'giáo viên' },
  ],
  [
    { word: 'learn', pos: 'verb', vi: 'học tập' },
    { word: 'learner', pos: 'noun', vi: 'người học' },
  ],
  [
    { word: 'design', pos: 'verb', vi: 'thiết kế' },
    { word: 'designer', pos: 'noun', vi: 'nhà thiết kế' },
  ],
  [
    { word: 'budget', pos: 'noun', vi: 'ngân sách' },
    { word: 'budgeting', pos: 'noun', vi: 'việc lập ngân sách' },
  ],
  [
    { word: 'automate', pos: 'verb', vi: 'tự động hóa' },
    { word: 'automatic', pos: 'adjective', vi: 'tự động' },
    { word: 'automation', pos: 'noun', vi: 'sự tự động hóa' },
  ],
  [
    { word: 'efficient', pos: 'adjective', vi: 'hiệu quả' },
    { word: 'efficiency', pos: 'noun', vi: 'hiệu suất' },
    { word: 'efficiently', pos: 'adverb', vi: 'một cách hiệu quả' },
  ],
  [
    { word: 'sustain', pos: 'verb', vi: 'duy trì' },
    { word: 'sustainable', pos: 'adjective', vi: 'bền vững' },
    { word: 'sustainability', pos: 'noun', vi: 'tính bền vững' },
  ],
  [
    { word: 'hydrate', pos: 'verb', vi: 'cấp nước' },
    { word: 'hydration', pos: 'noun', vi: 'sự cấp đủ nước' },
  ],
  [
    { word: 'exhaust', pos: 'verb', vi: 'làm kiệt sức' },
    { word: 'exhaustion', pos: 'noun', vi: 'sự kiệt sức' },
    { word: 'exhausted', pos: 'adjective', vi: 'kiệt sức' },
  ],
  [
    { word: 'survive', pos: 'verb', vi: 'sống sót' },
    { word: 'survivor', pos: 'noun', vi: 'người sống sót' },
    { word: 'survival', pos: 'noun', vi: 'sự sinh tồn' },
  ],
  [
    { word: 'symbol', pos: 'noun', vi: 'biểu tượng' },
    { word: 'symbolic', pos: 'adjective', vi: 'mang tính biểu tượng' },
  ],
  [
    { word: 'festival', pos: 'noun', vi: 'lễ hội' },
    { word: 'festivity', pos: 'noun', vi: 'không khí lễ hội' },
  ],
];

const WORD_FAMILY_MAP = new Map();
for (const family of CURATED_WORD_FAMILIES) {
  for (const item of family) {
    WORD_FAMILY_MAP.set(item.word.toLowerCase(), family);
  }
}

// ============================================================================
// 6. Bảng Mẹo nhớ Keyword Method tiếng Việt vui nhộn, trong sáng (6–10 tuổi)
// ============================================================================

const CURATED_MNEMONICS = {
  ambulance: {
    soundBridge: '"Em biểu lăn" (ambulance)',
    visualStory: 'Bé tưởng tượng chiếc xe cứu thương bật còi hú chạy bon bon, "em biểu lăn" bánh thật nhanh đưa người đến bệnh viện!',
  },
  destination: {
    soundBridge: '"Đét-ti-nây-sần" → Đến tận nơi sân',
    visualStory: 'Chuyến du lịch đi mãi rồi cũng đến tận nơi sân ga — đó chính là điểm đến (destination) của cả nhà.',
  },
  itinerary: {
    soundBridge: '"Ai tin nơi đi" (itinerary)',
    visualStory: 'Cầm tờ lịch trình chuyến đi trên tay, ai cũng tin nơi đi chơi hôm nay rất vui và đúng giờ!',
  },
  souvenir: {
    soundBridge: '"Su-vơ-nia" → Quà su-shi về nhà',
    visualStory: 'Đi du lịch xa nhớ mua món quà lưu niệm nhỏ xinh (souvenir) mang về tặng ông bà và bạn thân.',
  },
  passenger: {
    soundBridge: '"Pát-xen-giơ" → Qua sân ga chờ',
    visualStory: 'Hành khách (passenger) kéo vali qua sân ga đứng chờ tàu đến.',
  },
  departure: {
    soundBridge: '"Đi-pát-chơ" → Đi phát chưa?',
    visualStory: 'Loa sân bay gọi "đi phát chưa?" báo hiệu đã đến giờ khởi hành (departure) rồi!',
  },
  commute: {
    soundBridge: '"Cơm mút" → Ăn cơm sáng rồi đi làm',
    visualStory: 'Mỗi sáng bố mẹ ăn cơm xong là đi tàu xe đều đặn giữa nhà và công ty (commute).',
  },
  luggage: {
    soundBridge: '"Lắc-gịt" → Vali nặng lắc kịt',
    visualStory: 'Kéo chiếc vali hành lý (luggage) nặng trĩu cứ lắc kịt trên sân bay.',
  },
  accommodation: {
    soundBridge: '"Ơ-cơm-mơ-đây-sần" → Có cơm, có chỗ ở đây sẵn',
    visualStory: 'Đến khách sạn hay homestay là có cơm ngon, có giường ấm sẵn sàng — đó là chỗ ở (accommodation).',
  },
  reservation: {
    soundBridge: '"Rê-dơ-vây-sần" → Giữ chỗ sẵn',
    visualStory: 'Gọi điện đặt bàn trước để quán giữ chỗ sẵn (reservation) cho cả gia đình.',
  },
  curriculum: {
    soundBridge: '"Cơ-ri-kiu-lầm" → Cứ ghi quyển sách học',
    visualStory: 'Thầy cô mở cuốn sổ ghi đầy đủ các môn học trong năm — đó là chương trình học (curriculum).',
  },
  scholarship: {
    soundBridge: '"Xơ-co-lơ-xíp" → Con tàu chở học trò giỏi',
    visualStory: 'Tưởng tượng một chiếc tàu (ship) chở phần thưởng học bổng (scholarship) trao cho bạn học chăm chỉ!',
  },
  deadline: {
    soundBridge: '"Đét-lai" → Vạch đích cuối cùng',
    visualStory: 'Một vạch kẻ (line) sáng rực ở cuối đường đua nhắc bé nộp bài tập trước hạn chót (deadline).',
  },
  graduate: {
    soundBridge: '"Gờ-ra-đu-ết" → Ra trường đội mũ',
    visualStory: 'Ngày tốt nghiệp (graduate), các anh chị đội mũ vuông tung lên trời thật cao!',
  },
  stamina: {
    soundBridge: '"Xì-ta-mi-na" → Ngôi sao bền bỉ',
    visualStory: 'Chạy bền như một ngôi sao thể thao mà không thở dốc — đó chính là sức bền (stamina).',
  },
  meditation: {
    soundBridge: '"Me-đi-tây-sần" → Mẹ đi thiền tĩnh tâm',
    visualStory: 'Ngồi khoanh chân hít thở thật sâu, nghe tiếng chim hót để tâm trí êm dịu (meditation).',
  },
  prescription: {
    soundBridge: '"Pờ-ri-xơ-críp-sần" → Bác sĩ viết trước đơn thuốc',
    visualStory: 'Tiền tố "pre" (trước) + "script" (viết): bác sĩ viết sẵn đơn thuốc (prescription) trước khi ra hiệu thuốc.',
  },
  vaccine: {
    soundBridge: '"Vắc-xin" → Chiếc khiên tí hon',
    visualStory: 'Mũi tiêm vắc-xin giống như đội quân siêu nhân tí hon giúp cơ thể đánh đuổi vi khuẩn.',
  },
  habitat: {
    soundBridge: '"Ha-bi-tát" → Nhà của bạn thú',
    visualStory: 'Rừng xanh là ngôi nhà (habitat) quen thuộc của gấu trúc, hươu cao cổ và chim muông.',
  },
  recycle: {
    soundBridge: '"Ri-xai-cồ" → Quay vòng xe đạp tái chế',
    visualStory: '"Re" (lại) + "cycle" (vòng tròn): chai nhựa được quay vòng tái chế (recycle) thành món đồ mới tinh!',
  },
  ecosystem: {
    soundBridge: '"I-cô-xít-tầm" → Ngôi nhà chung của thiên nhiên',
    visualStory: 'Cây cối, dòng suối, cá và chim sống gắn kết trong cùng một hệ sinh thái (ecosystem).',
  },
  extinction: {
    soundBridge: '"Ích-tinh-sần" → Tắt lịm như khủng long',
    visualStory: 'Những chú khủng long biến mất hoàn toàn khỏi Trái Đất — đó là sự tuyệt chủng (extinction).',
  },
  conservation: {
    soundBridge: '"Con-sơ-vây-sần" → Cùng giữ rừng xanh',
    visualStory: '"Con" (cùng nhau) + "serv" (giữ gìn): mọi người chung tay bảo tồn (conservation) thiên nhiên.',
  },
  algorithm: {
    soundBridge: '"An-go-ri-đầm" → Công thức từng bước của rô-bốt',
    visualStory: 'Giống như công thức nấu ăn bước 1–2–3 để chú rô-bốt giải bài toán siêu nhanh (algorithm).',
  },
  cybersecurity: {
    soundBridge: '"Xai-bơ-sơ-kiu-rơ-ti" → Khiên bảo vệ trên mạng',
    visualStory: 'Một chiếc khiên ánh sáng bảo vệ máy tính và mật khẩu an toàn trên Internet (cybersecurity).',
  },
  masterpiece: {
    soundBridge: '"Mát-tơ-pít" → Mảnh ghép bậc thầy',
    visualStory: 'Bức tranh đẹp đến mức ai đi qua bảo tàng cũng trầm trồ — đúng là một kiệt tác (masterpiece)!',
  },
  audience: {
    soundBridge: '"O-đi-ần" → Ai đang ngồi nghe',
    visualStory: 'Gốc "aud" (nghe): hàng trăm khán giả (audience) đang chăm chú lắng nghe buổi hòa nhạc.',
  },
  composer: {
    soundBridge: '"Cơm-pâu-dơ" → Người xếp nốt nhạc',
    visualStory: 'Nhà soạn nhạc (composer) ngồi bên đàn piano ghép từng nốt nhạc thành bản giao hưởng vui tai.',
  },
  bargain: {
    soundBridge: '"Ba-gìn" → Món hời ba nghìn',
    visualStory: 'Mua được chiếc áo đẹp với giá siêu rẻ như chỉ ba nghìn — đúng là món hời (bargain)!',
  },
  receipt: {
    soundBridge: '"Ri-xít" → Tờ giấy biên lai giữ kỹ',
    visualStory: 'Thanh toán xong ở quầy thu ngân, nhớ cất tờ hóa đơn (receipt) vào túi kẻo quên.',
  },
  heritage: {
    soundBridge: '"He-ri-tịt" → Kho báu ông cha để lại',
    visualStory: 'Phố cổ Hội An và Vịnh Hạ Long là di sản quý giá (heritage) được truyền qua nhiều thế hệ.',
  },
  volunteer: {
    soundBridge: '"Vo-lân-tia" → Vui lòng giơ tay giúp đỡ',
    visualStory: 'Các bạn tình nguyện viên (volunteer) vui vẻ giơ tay nhặt rác làm sạch công viên cuối tuần.',
  },
  colleague: {
    soundBridge: '"Co-líc" → Cùng làm một đội',
    visualStory: '"Co" (cùng nhau): những người đồng nghiệp (colleague) vui vẻ làm việc chung một văn phòng.',
  },
  interview: {
    soundBridge: '"In-tơ-viu" → Nhìn nhau trò chuyện',
    visualStory: '"Inter" (giữa) + "view" (nhìn): hai người ngồi đối diện hỏi đáp trong buổi phỏng vấn (interview).',
  },
  enthusiastic: {
    soundBridge: '"In-thiu-di-át-tíc" → Hào hứng tích cực hết cỡ',
    visualStory: 'Đôi mắt sáng rỡ, giơ tay xung phong đầy nhiệt huyết (enthusiastic) trong giờ học!',
  },
  perspective: {
    soundBridge: '"Pơ-xơ-péc-típ" → Nhìn xuyên qua lăng kính',
    visualStory: 'Đứng ở hai phía khác nhau của một quả núi sẽ thấy hai góc nhìn (perspective) khác nhau.',
  },
  persuade: {
    soundBridge: '"Pơ-xuây" → Nói ngọt cho bạn xuôi lòng',
    visualStory: 'Dùng lý lẽ nhẹ nhàng thuyết phục (persuade) mẹ cho đi công viên chơi chiều Chủ nhật.',
  },
  renovate: {
    soundBridge: '"Re-nơ-vết" → Làm mới lại ngôi nhà',
    visualStory: '"Re" (lại) + "nov" (mới): sơn tường màu sáng và sửa lại mái nhà thật khang trang (renovate).',
  },
  entrepreneur: {
    soundBridge: '"On-trơ-prơ-nơ" → Người mở cửa hàng mới',
    visualStory: 'Một bạn trẻ đầy ý tưởng tự mở tiệm bánh nhỏ của riêng mình — đó là doanh nhân khởi nghiệp (entrepreneur).',
  },
  journalist: {
    soundBridge: '"Giơ-nơ-lít" → Người ghi nhật ký tin tức',
    visualStory: 'Nhà báo (journalist) cầm cuốn sổ tay và chiếc micro đi khắp nơi ghi lại tin hay cho mọi người.',
  },
  pedestrian: {
    soundBridge: '"Pơ-đét-tri-ần" → Bước chân đi bộ',
    visualStory: 'Gốc "ped" (bàn chân): người đi bộ (pedestrian) đi ngay ngắn trên vạch kẻ trắng qua đường.',
  },
  congestion: {
    soundBridge: '"Cơn-giét-chần" → Xe cộ dồn cứng',
    visualStory: 'Giờ tan tầm hàng dài ô tô và xe máy nối đuôi nhau nhích từng chút vì tắc đường (congestion).',
  },
  tournament: {
    soundBridge: '"Tua-nơ-mần" → Vòng đấu tranh cúp',
    visualStory: 'Các đội bóng đá tranh tài qua nhiều vòng để giành chiếc cúp vô địch giải đấu (tournament).',
  },
  spectator: {
    soundBridge: '"Xơ-péc-tây-tơ" → Người ngồi xem trên khán đài',
    visualStory: 'Gốc "spect" (nhìn): hàng nghìn khán giả (spectator) hò reo cổ vũ trận chung kết.',
  },
  optimistic: {
    soundBridge: '"Óp-ti-mít-tíc" → Luôn nhìn thấy tia nắng',
    visualStory: 'Dù trời đang mưa, bạn lạc quan (optimistic) vẫn mỉm cười vì sắp có cầu vồng hiện ra!',
  },
  sympathy: {
    soundBridge: '"Xim-pơ-thi" → Tim cùng đập một nhịp',
    visualStory: '"Sym" (cùng) + "path" (cảm xúc): vỗ vai an ủi khi bạn buồn là thể hiện sự cảm thông (sympathy).',
  },
  empathy: {
    soundBridge: '"Em-pơ-thi" → Đặt mình vào đôi giày của bạn',
    visualStory: 'Thử đứng vào vị trí của bạn để hiểu cảm giác của bạn — đó là sự thấu cảm (empathy).',
  },
  investigate: {
    soundBridge: '"In-vét-ti-gết" → Cầm kính lúp tìm dấu vết',
    visualStory: 'Thám tử nhí soi kính lúp lần theo từng dấu chân để điều tra (investigate) bí ẩn.',
  },
  origami: {
    soundBridge: '"Ô-ri-ga-mi" → Gấp giấy thành hạc',
    visualStory: 'Từ một tờ giấy vuông màu hồng, đôi tay khéo léo gấp thành chú hạc giấy Nhật Bản (origami).',
  },
  hemisphere: {
    soundBridge: '"He-mi-xơ-phia" → Một nửa quả địa cầu',
    visualStory: '"Hemi" (một nửa) + "sphere" (hình cầu): cắt đôi quả địa cầu ta được Bắc bán cầu và Nam bán cầu (hemisphere).',
  },
  volcano: {
    soundBridge: '"Vôn-cây-nô" → Ngọn núi phun lửa ầm ầm',
    visualStory: 'Ngọn núi lửa (volcano) trông như chiếc nón khổng lồ tỏa khói trắng trên đỉnh.',
  },
  glacier: {
    soundBridge: '"Gờ-lây-sơ" → Dòng sông băng lấp lánh',
    visualStory: 'Cả một dòng sông băng khổng lồ (glacier) trôi chậm rãi giữa núi tuyết trắng xóa.',
  },
  collaborate: {
    soundBridge: '"Cơ-la-bơ-rết" → Cùng nhau làm việc nhóm',
    visualStory: '"Co" (cùng) + "labor" (làm việc): cả tổ chung sức vẽ bức tranh tường thật đẹp (collaborate).',
  },
  compromise: {
    soundBridge: '"Com-prơ-mai" → Cùng hứa nhường nhau một bước',
    visualStory: 'Hai bạn muốn chơi hai trò khác nhau nên thỏa hiệp (compromise): chơi trò A trước, trò B sau!',
  },
  sustainable: {
    soundBridge: '"Xơ-tây-nơ-bồ" → Giữ bền vững dài lâu',
    visualStory: 'Trồng thêm cây và tiết kiệm điện giúp Trái Đất luôn xanh mát bền vững (sustainable).',
  },
  hydration: {
    soundBridge: '"Hai-đrây-sần" → Uống đủ nước mỗi ngày',
    visualStory: 'Gốc "hydro" (nước): sau khi chạy nhảy, uống một cốc nước mát để cơ thể đủ nước (hydration).',
  },
  mindfulness: {
    soundBridge: '"Mai-phun-nịt" → Tâm trí đầy tỉnh thức',
    visualStory: 'Chú tâm cảm nhận từng hơi thở và món ăn ngon ngay lúc này — đó là chánh niệm (mindfulness).',
  },
  avalanche: {
    soundBridge: '"A-vơ-lan-chờ" → Tuyết ào ào lăn xuống núi',
    visualStory: 'Một khối tuyết trắng lớn đột ngột trượt ào xuống sườn núi — đó là trận tuyết lở (avalanche).',
  },
  evacuate: {
    soundBridge: '"I-va-kiu-ết" → Đi ra khỏi nơi nguy hiểm',
    visualStory: 'Khi chuông báo cháy vang lên, mọi người đi trật tự ra sân trường an toàn (evacuate).',
  },
  precaution: {
    soundBridge: '"Pờ-ri-co-sần" → Cẩn thận trước khi đi',
    visualStory: '"Pre" (trước) + "caution" (cẩn thận): đội mũ bảo hiểm trước khi đạp xe là biện pháp phòng ngừa (precaution).',
  },
  punctual: {
    soundBridge: '"Păng-chu-ồ" → Đúng giờ tích tắc',
    visualStory: 'Đồng hồ vừa điểm 7 giờ đúng là bạn đã có mặt ở lớp — thật đúng giờ (punctual)!',
  },
  prototype: {
    soundBridge: '"Prô-tơ-tai" → Mẫu thử đầu tiên',
    visualStory: 'Trước khi sản xuất hàng loạt, nhà phát minh lắp ráp chiếc mô hình mẫu đầu tiên (prototype).',
  },
  breakthrough: {
    soundBridge: '"Brếch-thru" → Phá vỡ bức tường tìm ra cách mới',
    visualStory: 'Sau bao ngày thử nghiệm, ý tưởng bừng sáng xuyên qua mọi trở ngại — một bước đột phá (breakthrough)!',
  },
  laboratory: {
    soundBridge: '"La-bo-rơ-tri" → Phòng thí nghiệm khoa học',
    visualStory: 'Trong phòng thí nghiệm (laboratory) có kính hiển vi, ống nghiệm đủ màu sắc lung linh.',
  },
  folklore: {
    soundBridge: '"Phốc-lo" → Chuyện cổ tích dân gian',
    visualStory: 'Tối rằm nghe bà kể chuyện Tấm Cám, Thánh Gióng — đó là kho tàng văn hóa dân gian (folklore).',
  },
  apologize: {
    soundBridge: '"Ơ-po-lơ-dai" → Nói lời xin lỗi chân thành',
    visualStory: 'Lỡ làm rơi bút của bạn, mình mỉm cười nhặt lên và nói lời xin lỗi (apologize) ngay.',
  },
  hesitate: {
    soundBridge: '"He-di-tết" → Ngập ngừng chưa bước',
    visualStory: 'Đứng trước vũng nước nhỏ, chú mèo con ngập ngừng (hesitate) một giây rồi mới nhảy qua.',
  },
  appreciate: {
    soundBridge: '"Ơ-pri-si-ết" → Trân quý món quà',
    visualStory: 'Ôm tấm thiệp bạn tự vẽ vào lòng và nói lời cảm ơn — đó là sự trân trọng (appreciate).',
  },
  fortunately: {
    soundBridge: '"Pho-chơ-nịt-li" → May mắn sao!',
    visualStory: 'Trời đổ mưa đúng lúc vừa bước vào hiên nhà — thật may mắn thay (fortunately)!',
  },
  gradually: {
    soundBridge: '"Gờ-ra-đu-ơ-li" → Từng bước chậm rãi',
    visualStory: 'Hạt mầm nhỏ lớn dần từng ngày (gradually) thành một cây hoa hướng dương rực rỡ.',
  },
  elephant: {
    soundBridge: '"E-lơ-phần" → Chú voi có vòi dài',
    visualStory: 'Chú voi to lớn (elephant) vẫy hai chiếc tai như chiếc quạt và dùng vòi phun nước mát.',
  },
  butterfly: {
    soundBridge: '"Bắt-tơ-phlai" → Bơ bay trên cánh đồng hoa',
    visualStory: 'Tưởng tượng một chú bướm (butterfly) có đôi cánh vàng óng như miếng bơ đang bay lượn!',
  },
  strawberry: {
    soundBridge: '"Xơ-tro-be-ri" → Quả dâu đỏ mọng',
    visualStory: 'Quả dâu tây đỏ tươi (strawberry) lấm tấm hạt vàng như những ngôi sao nhỏ.',
  },
  watermelon: {
    soundBridge: '"Goa-tơ-me-lần" → Quả dưa đầy nước mát',
    visualStory: '"Water" (nước) + "melon" (dưa): bổ quả dưa hấu (watermelon) mùa hè mát lịm ngọt lành!',
  },
  breakfast: {
    soundBridge: '"Brếch-phát" → Bữa ăn nạp năng lượng sáng',
    visualStory: 'Sáng thức dậy ăn bữa sáng (breakfast) nóng hổi để có năng lượng học thật tốt.',
  },
  umbrella: {
    soundBridge: '"Ăm-bre-la" → Cây dù bung tròn',
    visualStory: 'Bấm nút một cái, chiếc ô (umbrella) sắc cầu vồng bung tròn che mưa cho cả hai bạn.',
  },
  hospital: {
    soundBridge: '"Hót-pi-tồ" → Nơi bác sĩ chăm sóc',
    visualStory: 'Ngôi nhà trắng có dấu chữ thập đỏ nổi bật — đó là bệnh viện (hospital) nơi bác sĩ chữa lành bệnh.',
  },
  library: {
    soundBridge: '"Lai-brơ-ri" → Ngôi nhà chứa đầy sách hay',
    visualStory: 'Bước vào thư viện (library) yên tĩnh, xung quanh là hàng ngàn cuốn truyện tranh và sách khoa học.',
  },
  rainbow: {
    soundBridge: '"Rên-bâu" → Chiếc cung 7 sắc sau mưa',
    visualStory: '"Rain" (mưa) + "bow" (cây cung): sau cơn mưa rào, chiếc cung 7 màu rực rỡ (rainbow) vắt ngang bầu trời!',
  },
  backpack: {
    soundBridge: '"Bách-pách" → Túi đeo sau lưng',
    visualStory: '"Back" (lưng) + "pack" (gói đồ): chiếc ba lô (backpack) gọn gàng nằm trên vai theo bé tới trường.',
  },
};

// ============================================================================
// 7. Các hàm xử lý thông minh: VisualCue, SentenceBuilder, WordWeb, Mnemonic, Etymology
// ============================================================================

function toSlug(word) {
  return word.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function buildVisualCue(w, kidsEmojiMap, kidsImagesMap, publicKidsFiles) {
  const lower = w.word.toLowerCase().trim();
  const slug = toSlug(w.word);

  // Tìm ảnh thật trong kidsImages.ts hoặc public/kids/
  let imageUrl;
  if (kidsImagesMap[slug]) {
    imageUrl = kidsImagesMap[slug];
  } else if (kidsImagesMap[lower]) {
    imageUrl = kidsImagesMap[lower];
  } else if (publicKidsFiles.has(`${slug}.png`)) {
    imageUrl = `/kids/${slug}.png`;
  } else if (publicKidsFiles.has(`${slug}.svg`)) {
    imageUrl = `/kids/${slug}.svg`;
  }

  // Tìm emoji rõ nghĩa nhất
  let emoji = kidsEmojiMap.get(lower) || WORD_EMOJI[lower];
  if (!emoji) {
    // Thử khớp từ đầu tiên cho cụm từ
    const firstWord = lower.split(/\s+/)[0];
    emoji = kidsEmojiMap.get(firstWord) || WORD_EMOJI[firstWord];
  }
  if (!emoji) {
    emoji = TOPIC_EMOJI[w.topicId] || '📘';
  }

  const palette = TOPIC_PALETTE[w.topicId] || 'sky';

  const cue = { emoji, palette };
  if (imageUrl) cue.imageUrl = imageUrl;
  return cue;
}

const SHORT_JOINERS = new Set([
  'a', 'an', 'the', 'to', 'in', 'on', 'at', 'of', 'for', 'by', 'with', 'from',
  'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that', 'these', 'those',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'will', 'would', 'can', 'could', 'must', 'should',
  'do', 'does', 'did', 'has', 'have', 'had', 'not', 'very', 'so', 'too', 'more', 'most',
  'and', 'or', 'but', 'if', 'as', 'into', 'over', 'after', 'before', 'about',
]);

function splitSentenceToChunks(sentence) {
  const trimmed = sentence.trim();
  // Bỏ dấu câu cuối (. ! ?) để ghép chunks khớp chính xác câu gốc khi bỏ dấu câu cuối
  const core = trimmed.replace(/[.!?]+$/, '').trim();
  const tokens = core.split(/\s+/).filter(Boolean);

  if (tokens.length <= 9) {
    return tokens;
  }

  // Gộp dần các cặp tự nhiên cho đến khi còn 6..9 chunks
  const chunks = [...tokens];
  let safety = 0;
  while (chunks.length > 9 && safety < 50) {
    safety++;
    let bestIdx = -1;
    let bestScore = -1;

    for (let i = 0; i < chunks.length - 1; i++) {
      const a = chunks[i];
      const b = chunks[i + 1];
      const aWords = a.split(' ').length;
      const bWords = b.split(' ').length;
      if (aWords + bWords > 3) continue;

      // Tránh gộp qua dấu phẩy / chấm phẩy nếu có lựa chọn khác
      const endsPunct = /[,;:]$/.test(a);
      const aLower = a.toLowerCase().replace(/[^a-z']/g, '');
      const bLower = b.toLowerCase().replace(/[^a-z']/g, '');

      let score = 10 - (aWords + bWords) * 2;
      if (SHORT_JOINERS.has(aLower)) score += 6;
      if (SHORT_JOINERS.has(bLower) && aWords === 1) score += 3;
      if (endsPunct) score -= 8;
      // Ưu tiên gộp 2 từ ngắn
      if (a.length + b.length <= 12) score += 2;

      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx === -1) {
      // Fallback: gộp cặp ngắn nhất
      let minLen = Infinity;
      for (let i = 0; i < chunks.length - 1; i++) {
        const len = chunks[i].length + chunks[i + 1].length;
        if (len < minLen) {
          minLen = len;
          bestIdx = i;
        }
      }
    }

    chunks.splice(bestIdx, 2, `${chunks[bestIdx]} ${chunks[bestIdx + 1]}`);
  }

  return chunks;
}

function buildSentenceBuilder(w, topicWords) {
  const sentence = w.example.trim();
  const vi = w.exampleVi.trim();
  const chunks = splitSentenceToChunks(sentence);

  // Chọn 2 mảnh nhiễu cùng chủ đề không xuất hiện trong câu gốc
  const lowerSentenceTokens = new Set(
    sentence
      .toLowerCase()
      .replace(/[^a-z0-9'\s-]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
  );

  const distractors = [];
  for (const peer of topicWords) {
    if (peer.id === w.id) continue;
    const candidate = peer.word.trim();
    const candLower = candidate.toLowerCase();
    if (!lowerSentenceTokens.has(candLower) && !distractors.includes(candidate)) {
      distractors.push(candidate);
      if (distractors.length >= 2) break;
    }
  }

  return {
    sentence,
    vi,
    chunks,
    distractorChunks: distractors,
  };
}

function buildWordWeb(w, topicWords, allWordsByLower, curatedB35WordWeb) {
  const lower = w.word.toLowerCase().trim();
  const curated = curatedB35WordWeb?.[w.id];

  const synList = [];
  const pushUnique = (arr, val, limit) => {
    const cleaned = typeof val === 'string' ? val.trim() : '';
    if (!cleaned || cleaned.toLowerCase() === lower) return;
    if (!arr.some((x) => x.toLowerCase() === cleaned.toLowerCase()) && arr.length < limit) {
      arr.push(cleaned);
    }
  };

  if (Array.isArray(curated?.synonyms)) {
    for (const s of curated.synonyms) pushUnique(synList, s, 4);
  }
  if (SYNONYM_MAP.has(lower)) {
    for (const s of SYNONYM_MAP.get(lower)) pushUnique(synList, s, 4);
  }
  const synonyms = synList;

  const antList = [];
  if (Array.isArray(curated?.antonyms)) {
    for (const a of curated.antonyms) pushUnique(antList, a, 3);
  }
  if (ANTONYM_MAP.has(lower)) {
    for (const a of ANTONYM_MAP.get(lower)) pushUnique(antList, a, 3);
  }
  const antonyms = antList;

  // Word Family: ưu tiên file curated Band 3.5, rồi bảng curated, rồi suy luận từ gốc
  let wordFamily = [];
  if (Array.isArray(curated?.wordFamily) && curated.wordFamily.length > 0) {
    wordFamily = curated.wordFamily
      .filter((item) => item && item.word && item.word.toLowerCase().trim() !== lower)
      .slice(0, 4);
  } else if (WORD_FAMILY_MAP.has(lower)) {
    wordFamily = WORD_FAMILY_MAP.get(lower).filter((item) => item.word.toLowerCase() !== lower);
  } else {
    // Tìm các từ cùng gốc đơn giản có trong kho từ vựng
    const stem = lower.length >= 5 ? lower.slice(0, lower.length - 2) : null;
    if (stem && !lower.includes(' ')) {
      for (const [otherLower, otherWord] of allWordsByLower.entries()) {
        if (otherLower !== lower && !otherLower.includes(' ') && otherLower.startsWith(stem) && Math.abs(otherLower.length - lower.length) <= 5) {
          wordFamily.push({
            word: otherWord.word,
            pos: otherWord.partOfSpeech,
            vi: otherWord.vietnamese,
          });
          if (wordFamily.length >= 3) break;
        }
      }
    }
  }

  // Collocations: ưu tiên curated + tách từ w.collocation
  const collocations = [];
  if (Array.isArray(curated?.collocations)) {
    for (const c of curated.collocations) {
      const cleaned = typeof c === 'string' ? c.trim() : '';
      if (cleaned && !collocations.some((x) => x.toLowerCase() === cleaned.toLowerCase()) && collocations.length < 4) {
        collocations.push(cleaned);
      }
    }
  }
  if (w.collocation) {
    for (const part of w.collocation.split(/[/,;]+/)) {
      const cleaned = part.trim();
      if (cleaned && !collocations.some((x) => x.toLowerCase() === cleaned.toLowerCase()) && collocations.length < 4) {
        collocations.push(cleaned);
      }
    }
  }

  // RelatedIds: ưu tiên liên kết chéo tới từ thật trong 2 Band từ synonyms/antonyms/wordFamily, bổ sung từ cùng chủ đề
  const relatedIds = [];
  const tryLinkWord = (candidate) => {
    if (!candidate || relatedIds.length >= 5) return;
    const match = allWordsByLower.get(candidate.toLowerCase().trim());
    if (match && match.id !== w.id && !relatedIds.includes(match.id)) {
      relatedIds.push(match.id);
    }
  };
  for (const s of synonyms) tryLinkWord(s);
  for (const a of antonyms) tryLinkWord(a);
  for (const wf of wordFamily) tryLinkWord(wf.word);

  const idx = topicWords.findIndex((item) => item.id === w.id);
  for (let offset = 1; offset <= topicWords.length && relatedIds.length < 4; offset++) {
    const right = topicWords[(idx + offset) % topicWords.length];
    if (right && right.id !== w.id && !relatedIds.includes(right.id)) {
      relatedIds.push(right.id);
    }
    if (relatedIds.length < 4) {
      const left = topicWords[(idx - offset + topicWords.length) % topicWords.length];
      if (left && left.id !== w.id && !relatedIds.includes(left.id)) {
        relatedIds.push(left.id);
      }
    }
  }

  const web = { relatedIds };
  if (synonyms.length) web.synonyms = synonyms;
  if (antonyms.length) web.antonyms = antonyms;
  if (wordFamily.length) web.wordFamily = wordFamily;
  if (collocations.length) web.collocations = collocations;
  return web;
}

function buildMnemonic(w, visualCue, etymology, curatedB35Mnemonics) {
  const curatedById = curatedB35Mnemonics?.[w.id];
  if (curatedById && curatedById.soundBridge?.trim() && curatedById.visualStory?.trim()) {
    return {
      soundBridge: curatedById.soundBridge.trim(),
      visualStory: curatedById.visualStory.trim(),
      curated: true,
    };
  }

  const lower = w.word.toLowerCase().trim();
  if (CURATED_MNEMONICS[lower]) {
    return { ...CURATED_MNEMONICS[lower], curated: true };
  }

  const ipaClean = (w.ipa || '').replace(/^\/|\/$/g, '').trim();
  const soundPart = ipaClean ? `Đọc "${w.word}" (${ipaClean})` : `Đọc to "${w.word}"`;

  if (etymology) {
    return {
      soundBridge: `${soundPart} — nhớ gốc "${etymology.root}" (${etymology.rootMeaning})`,
      visualStory: `${visualCue.emoji} Tưởng tượng hình ảnh gắn với "${w.vietnamese}" và ghép cùng gốc "${etymology.root}" để bật nghĩa ngay trong 3 giây!`,
    };
  }

  const posHint =
    w.partOfSpeech === 'verb'
      ? 'Hãy vừa làm động tác vừa đọc to'
      : w.partOfSpeech === 'adjective'
        ? 'Hãy tưởng tượng một vật mang đặc điểm này'
        : w.partOfSpeech === 'adverb'
          ? 'Hãy gắn từ này vào một hành động hằng ngày'
          : 'Hãy vẽ trong đầu hình ảnh thật rõ';

  return {
    soundBridge: `${soundPart} → liên kết ngay với "${w.vietnamese}"`,
    visualStory: `${visualCue.emoji} ${posHint} để não khóa chặt cặp âm "${w.word}" và nghĩa "${w.vietnamese}".`,
  };
}

function matchEtymology(w) {
  const lower = w.word.toLowerCase().trim();
  for (const entry of ROOTS_CATALOG) {
    if (entry.test(lower)) {
      return {
        rootId: entry.id,
        etymology: {
          root: entry.root,
          origin: entry.origin,
          rootMeaning: entry.meaningVi,
          breakdown: entry.explain(w.word),
        },
      };
    }
  }
  return null;
}

// ============================================================================
// 8. Chạy tiến trình build 3 file JSON
// ============================================================================

function main() {
  const { VOCABULARY_TOPICS } = loadTsModule(path.join(ROOT_DIR, 'src/data/vocabData.ts'));
  const { KIDS_IMAGES } = loadTsModule(path.join(ROOT_DIR, 'src/data/kidsImages.ts'));
  const { KIDS_TOPICS } = loadTsModule(path.join(ROOT_DIR, 'src/data/kidsData.ts'));

  // Nạp kho curated Band 3.5–4.5 nếu có (bao gồm SGK 3-5 & Cambridge YLE)
  const curatedMnemonicsPath = path.join(ROOT_DIR, 'tools/data/curated-band35-mnemonics.json');
  const curatedWordWebPath = path.join(ROOT_DIR, 'tools/data/curated-band35-wordweb.json');
  const curatedB35Mnemonics = fs.existsSync(curatedMnemonicsPath)
    ? JSON.parse(fs.readFileSync(curatedMnemonicsPath, 'utf8'))
    : {};
  const curatedB35WordWeb = fs.existsSync(curatedWordWebPath)
    ? JSON.parse(fs.readFileSync(curatedWordWebPath, 'utf8'))
    : {};

  for (const extraFile of ['curated-sgk35-enrichment.json', 'curated-yle-enrichment.json']) {
    const extraPath = path.join(ROOT_DIR, 'tools/data', extraFile);
    if (!fs.existsSync(extraPath)) continue;
    const extraData = JSON.parse(fs.readFileSync(extraPath, 'utf8'));
    for (const [id, entry] of Object.entries(extraData)) {
      if (entry?.mnemonic) curatedB35Mnemonics[id] = entry.mnemonic;
      if (entry?.wordWeb) curatedB35WordWeb[id] = entry.wordWeb;
    }
  }

  // Quét file ảnh thật trong public/kids/
  const publicKidsDir = path.join(ROOT_DIR, 'public/kids');
  const publicKidsFiles = new Set(
    fs.existsSync(publicKidsDir) ? fs.readdirSync(publicKidsDir).filter((f) => /\.(png|svg|webp|jpg)$/i.test(f)) : []
  );

  // Map emoji từ kidsData
  const kidsEmojiMap = new Map();
  for (const t of KIDS_TOPICS) {
    for (const w of t.words) {
      kidsEmojiMap.set(w.word.toLowerCase().trim(), w.emoji);
    }
  }

  // Index tất cả từ theo mặt chữ
  const allWords = VOCABULARY_TOPICS.flatMap((t) => t.words);
  const allWordsByLower = new Map();
  for (const w of allWords) {
    const k = w.word.toLowerCase().trim();
    if (!allWordsByLower.has(k)) allWordsByLower.set(k, w);
  }

  const band0Map = {};
  const band35Map = {};
  const rootWordIds = new Map();
  for (const entry of ROOTS_CATALOG) {
    rootWordIds.set(entry.id, []);
  }

  let etymologyMatchedCount = 0;
  let imageLinkedCount = 0;
  let curatedMnemonicCount = 0;
  let band35CuratedCount = 0;

  for (const topic of VOCABULARY_TOPICS) {
    for (const w of topic.words) {
      const visualCue = buildVisualCue(w, kidsEmojiMap, KIDS_IMAGES, publicKidsFiles);
      if (visualCue.imageUrl) imageLinkedCount++;

      const sentenceBuilder = buildSentenceBuilder(w, topic.words);
      const wordWeb = buildWordWeb(w, topic.words, allWordsByLower, curatedB35WordWeb);

      const etyMatch = matchEtymology(w);
      if (etyMatch) {
        etymologyMatchedCount++;
        rootWordIds.get(etyMatch.rootId).push(w.id);
      }

      const mnemonic = buildMnemonic(
        w,
        visualCue,
        etyMatch ? etyMatch.etymology : undefined,
        curatedB35Mnemonics
      );
      if (mnemonic.curated) {
        curatedMnemonicCount++;
        if (w.band === '3.5-5.0') band35CuratedCount++;
      }

      const record = {
        wordId: w.id,
        visualCue,
        sentenceBuilder,
        wordWeb,
        mnemonic,
      };
      if (etyMatch) {
        record.etymology = etyMatch.etymology;
      }

      if (w.band === '0-3.0') {
        band0Map[w.id] = record;
      } else {
        band35Map[w.id] = record;
      }
    }
  }

  // Xây dựng roots-index.json (chỉ giữ gốc có >= 1 từ thật trong 2 Band)
  const rootsIndex = ROOTS_CATALOG.map((entry) => ({
    id: entry.id,
    root: entry.root,
    origin: entry.origin,
    meaningVi: entry.meaningVi,
    description: entry.description,
    wordIds: Array.from(new Set(rootWordIds.get(entry.id) || [])),
  }))
    .filter((entry) => entry.wordIds.length > 0)
    .sort((a, b) => b.wordIds.length - a.wordIds.length || a.id.localeCompare(b.id));

  const outDir = path.join(ROOT_DIR, 'public/data');
  fs.mkdirSync(outDir, { recursive: true });

  const band0Path = path.join(outDir, 'enrichment-band-0.json');
  const band35Path = path.join(outDir, 'enrichment-band-35.json');
  const rootsPath = path.join(outDir, 'roots-index.json');

  fs.writeFileSync(band0Path, `${JSON.stringify(band0Map, null, 2)}\n`, 'utf8');
  fs.writeFileSync(band35Path, `${JSON.stringify(band35Map, null, 2)}\n`, 'utf8');
  fs.writeFileSync(rootsPath, `${JSON.stringify(rootsIndex, null, 2)}\n`, 'utf8');

  console.log('✅ Build enrichment JSON hoàn tất:');
  console.log(`   - enrichment-band-0.json : ${Object.keys(band0Map).length} từ (${(fs.statSync(band0Path).size / 1024).toFixed(1)} KB)`);
  console.log(`   - enrichment-band-35.json: ${Object.keys(band35Map).length} từ (${(fs.statSync(band35Path).size / 1024).toFixed(1)} KB)`);
  console.log(`   - roots-index.json       : ${rootsIndex.length} gốc từ hoạt động (khớp ${etymologyMatchedCount} từ)`);
  console.log(`   - Liên kết ảnh /kids/    : ${imageLinkedCount} từ`);
  console.log(`   - Mẹo nhớ curated        : ${curatedMnemonicCount} từ (Band 3.5–4.5: ${band35CuratedCount}/${Object.keys(band35Map).length})`);
}

main();
