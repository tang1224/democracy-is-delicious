import { cleanName, nameProblem } from './names';
// Bilingual game content. All user-visible names come from these banks (Devvit Rules: no free text).
// Tone: all-ages dark humor (food chain politics), no gore.
export type L10n = { en: string; zh: string };
export type Lang = 'en' | 'zh';

export type TierId = 'alien' | 'human' | 'predator' | 'livestock' | 'small';
/** Food chain, top to bottom. */
export const TIERS: { id: TierId; icon: string; name: L10n }[] = [
  { id: 'alien', icon: '🛸', name: { en: 'Alien', zh: '外星人' } },
  { id: 'human', icon: '🏙️', name: { en: 'Human', zh: '人類' } },
  { id: 'predator', icon: '🦷', name: { en: 'Predator', zh: '猛禽猛獸' } },
  { id: 'livestock', icon: '🌾', name: { en: 'Livestock', zh: '家畜' } },
  { id: 'small', icon: '🌱', name: { en: 'Small Critter', zh: '小動物' } },
];
export const TIER_RANK: Record<TierId, number> = { alien: 5, human: 4, predator: 3, livestock: 2, small: 1 };

export type Policy = { id: string; text: L10n; effects: Record<string, number> };
export type Species = { id: string; emoji: string; color: string; tier: TierId; name: L10n; policies: Policy[] };

const p = (id: string, en: string, zh: string, effects: Record<string, number>): Policy => ({ id, text: { en, zh }, effects });

const RAW_SPECIES: Species[] = [
  // ---- 🛸 Alien (top of the food chain) ----
  { id: 'alien', emoji: '👽', color: '#9be3c4', tier: 'alien', name: { en: 'Alien', zh: '外星人' }, policies: [
    p('alien1', 'Humans make great pets. Adopt one today!', '人類是很棒的寵物，今天就領養一隻！', { alien: 3, human: -3, cat: 1, chicken: 1, cow: 1 }),
    p('alien2', 'Switch to the alien calendar (every week has 11 Tuesdays)', '全國改用外星曆法（每週有 11 個星期二）', { alien: 3, snail: 1, human: -2, bee: -1, cat: -1 }),
    p('alien3', "Cow abductions are now called 'free sightseeing tours'", '綁架乳牛正式改名為「免費觀光行程」', { alien: 3, cow: -3, human: -1, chicken: 1, octopus: 1 }),
  ] },
  // ---- 🏙️ Human ----
  { id: 'human', emoji: '🧑', color: '#f0c7a0', tier: 'human', name: { en: 'Human', zh: '人類' }, policies: [
    p('human1', 'Egg subsidy: two eggs on every plate', '雞蛋補貼：每個盤子都要有兩顆蛋', { human: 3, raccoon: 1, chicken: -3 }),
    p('human2', "Zoos rebranded as 'wildlife hotels' (checkout not available)", '動物園改名「野生動物飯店」（不提供退房）', { human: 3, tiger: -3, eagle: -2, penguin: -1, alien: 1 }),
    p('human3', 'Pave every swamp into a parking lot', '把所有沼澤鋪成停車場', { human: 3, pigeon: 1, frog: -3, snail: -2, mushroom: -2 }),
  ] },
  // ---- 🦷 Predators ----
  { id: 'tiger', emoji: '🐯', color: '#f2a04a', tier: 'predator', name: { en: 'Tiger', zh: '老虎' }, policies: [
    p('tiger1', 'Every farm must offer a free all-you-can-eat buffet', '每座農場都要提供免費吃到飽', { tiger: 3, eagle: 1, cow: -3, chicken: -2, human: -1 }),
    p('tiger2', 'Plant one billion trees. Nobody asks why it’s so quiet.', '種十億棵樹，別問森林為什麼這麼安靜', { tiger: 3, sloth: 2, eagle: 1, human: -2, capybara: -2 }),
    p('tiger3', 'Stripes are now the national dress code', '條紋正式成為國民服裝', { tiger: 3, bee: 1, cat: 1, penguin: -1 }),
  ] },
  { id: 'eagle', emoji: '🦅', color: '#b38b5d', tier: 'predator', name: { en: 'Eagle', zh: '老鷹' }, policies: [
    p('eagle1', 'Anything under 2 kg is legally a snack', '兩公斤以下的一律依法認定為「點心」', { eagle: 3, tiger: 1, pigeon: -3, goldfish: -2, frog: -2, snail: -1 }),
    p('eagle2', 'Drones and UFOs banned from my airspace', '禁止無人機和飛碟進入我的領空', { eagle: 3, pigeon: 1, human: -2, alien: -2 }),
    p('eagle3', 'Skyscrapers replaced with very tall trees', '摩天大樓全部改成超高的樹', { eagle: 3, sloth: 1, bee: 1, human: -2, pigeon: -2 }),
  ] },
  // ---- 🌾 Livestock ----
  { id: 'chicken', emoji: '🐔', color: '#f7e3b2', tier: 'livestock', name: { en: 'Chicken', zh: '雞' }, policies: [
    p('chicken1', 'Eggs are private property. Hands off.', '雞蛋是私有財產，不准碰', { chicken: 3, snail: 1, human: -2, raccoon: -1 }),
    p('chicken2', 'Poultry Workers’ Union: 4-day laying week', '家禽工會：每週只下四天蛋', { chicken: 3, cow: 2, human: -2 }),
    p('chicken3', "The word 'nugget' is banned forever", '永久禁止使用「雞塊」這個詞', { chicken: 3, cow: 1, human: -1, tiger: -1 }),
  ] },
  { id: 'cow', emoji: '🐄', color: '#e8e2d6', tier: 'livestock', name: { en: 'Cow', zh: '乳牛' }, policies: [
    p('cow1', 'Milk now sold by subscription. Royalties go to the cow.', '牛奶改成訂閱制，版稅直接付給牛', { cow: 3, chicken: 1, human: -2, cat: -1 }),
    p('cow2', 'Every burger must come with a handwritten apology', '每個漢堡都要附一封手寫道歉信', { cow: 3, chicken: 2, human: -2, tiger: -1 }),
    p('cow3', 'Grass declared a free public utility', '青草列為免費公共設施', { cow: 3, capybara: 2, snail: 1, human: -1 }),
  ] },
  // ---- 🌱 Small critters ----
  { id: 'cat', emoji: '🐱', color: '#f2b880', tier: 'small', name: { en: 'Cat', zh: '貓' }, policies: [
    p('cat1', 'Mandatory 18-hour nap breaks for all workers', '全民每日強制午睡 18 小時', { cat: 3, sloth: 2, capybara: 1, bee: -2, human: -1 }),
    p('cat2', 'Every cardboard box is now public housing', '所有紙箱一律改為社會住宅', { cat: 3, raccoon: 1, snail: 1, human: -1 }),
    p('cat3', 'Humans demoted to “staff”. Tips expected.', '人類降級為「員工」，記得給小費', { cat: 3, alien: 1, raccoon: 1, human: -2, goldfish: -1 }),
  ] },
  { id: 'pigeon', emoji: '🐦', color: '#a9b4c2', tier: 'small', name: { en: 'Pigeon', zh: '鴿子' }, policies: [
    p('pigeon1', 'Two statues per block, minimum', '每條街至少要立兩座雕像', { pigeon: 3, snail: 1, human: -1 }),
    p('pigeon2', 'Breadcrumbs declared a basic bird right', '麵包屑列為基本鳥權', { pigeon: 3, raccoon: 1, chicken: 1, human: -1 }),
    p('pigeon3', 'Eagles must wear bells at all times', '老鷹必須隨時掛鈴鐺', { pigeon: 3, frog: 1, goldfish: 1, eagle: -3 }),
  ] },
  { id: 'goldfish', emoji: '🐟', color: '#f39a5b', tier: 'small', name: { en: 'Goldfish', zh: '金魚' }, policies: [
    p('goldfish1', 'Free memory refills every three seconds', '每三秒免費補充一次記憶', { goldfish: 3, sloth: 1, snail: 1, octopus: -1 }),
    p('goldfish2', 'Fishing rods must be traded in for bubble wands', '釣竿全部換成泡泡棒', { goldfish: 3, octopus: 2, human: -2, eagle: -1 }),
    p('goldfish3', 'Cats must stay 3 meters from any aquarium', '貓咪必須遠離魚缸三公尺', { goldfish: 3, frog: 1, octopus: 1, cat: -3 }),
  ] },
  { id: 'sloth', emoji: '🦥', color: '#b9a27f', tier: 'small', name: { en: 'Sloth', zh: '樹懶' }, policies: [
    p('sloth1', 'Elections held once every ten years, probably', '選舉改成十年辦一次（大概）', { sloth: 3, snail: 2, bee: -2, human: -1 }),
    p('sloth2', 'National speed limit lowered to 0.2 km/h', '全國速限降到時速 0.2 公里', { sloth: 3, snail: 3, chicken: 1, tiger: -2, eagle: -1, human: -1 }),
    p('sloth3', 'A hammock in every tree', '每棵樹都要掛一張吊床', { sloth: 3, cat: 1, raccoon: 1, bee: -1 }),
  ] },
  { id: 'raccoon', emoji: '🦝', color: '#8d8f99', tier: 'small', name: { en: 'Raccoon', zh: '浣熊' }, policies: [
    p('raccoon1', 'Trash cans stay unlocked after 10 p.m.', '晚上十點後垃圾桶不准上鎖', { raccoon: 3, pigeon: 1, mushroom: 1, human: -2 }),
    p('raccoon2', 'Small Critters’ Union: nobody under 2 kg gets eaten', '小動物工會：兩公斤以下禁止被吃', { raccoon: 3, pigeon: 1, goldfish: 1, frog: 1, snail: 1, eagle: -3, tiger: -1 }),
    p('raccoon3', 'Leftovers are community property', '剩菜一律屬於全民財產', { raccoon: 3, pigeon: 2, human: -1, cat: -1 }),
  ] },
  { id: 'bee', emoji: '🐝', color: '#f5cf3d', tier: 'small', name: { en: 'Honeybee', zh: '蜜蜂' }, policies: [
    p('bee1', 'Every rooftop becomes a flower garden', '每個屋頂都改成花園', { bee: 3, frog: 1, snail: 1, human: -1, mushroom: -1 }),
    p('bee2', 'Honey is now sold by bees, at bee prices', '蜂蜜改由蜜蜂自己賣，蜜蜂說了算', { bee: 3, human: -2, raccoon: -1 }),
    p('bee3', 'Mandatory dance breaks to share directions', '上班時間強制跳舞報路', { bee: 3, chicken: 1, cat: -1, sloth: -2 }),
  ] },
  { id: 'octopus', emoji: '🐙', color: '#e0749b', tier: 'small', name: { en: 'Octopus', zh: '章魚' }, policies: [
    p('octopus1', 'Eight arms, eight votes', '八隻手，八張票', { octopus: 3, goldfish: -1, human: -1, frog: -1, pigeon: -1 }),
    p('octopus2', 'All jars must come with easy-open lids', '所有罐子都要附易開蓋', { octopus: 3, raccoon: 2, sloth: 1 }),
    p('octopus3', 'Takoyaki officially declared “extremely rude”', '章魚燒正式列為「非常沒禮貌的食物」', { octopus: 3, goldfish: 1, chicken: 1, human: -2 }),
  ] },
  { id: 'frog', emoji: '🐸', color: '#7fc46a', tier: 'small', name: { en: 'Frog', zh: '青蛙' }, policies: [
    p('frog1', 'A puddle quota for every city', '每座城市都要有水坑配額', { frog: 3, snail: 2, goldfish: 1, mushroom: 1, human: -1 }),
    p('frog2', 'All-you-can-eat bug buffet every evening', '每晚昆蟲吃到飽', { frog: 3, pigeon: 1, bee: -3 }),
    p('frog3', 'Science-class dissections replaced by frog-led TED talks', '生物課解剖改成青蛙主講的 TED 演講', { frog: 3, snail: 1, human: -1 }),
  ] },
  { id: 'capybara', emoji: '🦫', color: '#c79a6b', tier: 'small', name: { en: 'Capybara', zh: '水豚' }, policies: [
    p('capybara1', 'Hot springs free for everyone, forever', '溫泉全民永久免費', { capybara: 3, frog: 1, sloth: 1, human: 1, penguin: -2 }),
    p('capybara2', 'Everyone must sit next to someone today. Yes, even the tiger.', '今天每個人都要坐在別人旁邊。對，老虎也是。', { capybara: 3, pigeon: 1, chicken: 1, tiger: -1, cat: -2 }),
    p('capybara3', 'Mandatory chill: no rushing within 5 meters', '強制冷靜：五公尺內禁止趕時間', { capybara: 3, sloth: 2, snail: 1, bee: -2, eagle: -1 }),
  ] },
  { id: 'penguin', emoji: '🐧', color: '#5f7d9c', tier: 'small', name: { en: 'Penguin', zh: '企鵝' }, policies: [
    p('penguin1', 'Air conditioning set to −20°C nationwide', '全國冷氣統一調到零下 20 度', { penguin: 3, capybara: -2, frog: -2, human: -1 }),
    p('penguin2', 'Formal wear required at all times', '隨時都要穿正式禮服', { penguin: 3, raccoon: -1, cat: -1 }),
    p('penguin3', 'Belly-sliding now counts as public transit', '肚子滑行列為大眾運輸', { penguin: 3, snail: 1, sloth: 1 }),
  ] },
  { id: 'snail', emoji: '🐌', color: '#c6a5d8', tier: 'small', name: { en: 'Snail', zh: '蝸牛' }, policies: [
    p('snail1', 'Deadlines abolished', '廢除所有截止日', { snail: 3, sloth: 2, cat: 1, bee: -1, human: -1 }),
    p('snail2', 'Salt banned within city limits', '市區全面禁鹽', { snail: 3, frog: 1, human: -2, raccoon: -1 }),
    p('snail3', 'Snails are guests, not appetizers', '蝸牛是客人，不是前菜', { snail: 3, frog: 1, chicken: 1, human: -2 }),
  ] },
  { id: 'mushroom', emoji: '🍄', color: '#d9625b', tier: 'small', name: { en: 'Mushroom', zh: '蘑菇' }, policies: [
    p('mushroom1', 'Sunlight rationed to one hour a day', '陽光每天限量一小時', { mushroom: 3, frog: 1, snail: 1, bee: -2, human: -1 }),
    p('mushroom2', 'Reminder: everyone ends up as compost. Vote accordingly.', '提醒您：大家最後都會變堆肥，投票請三思', { mushroom: 3, snail: 1, raccoon: 1, human: -1, tiger: -1, alien: -1 }),
    p('mushroom3', 'Rainy days are national holidays', '雨天一律放國定假日', { mushroom: 3, frog: 2, snail: 1, cat: -1, bee: -1 }),
  ] },
];

/** Muted tier colours, sampled from the hand-drawn art (portrait_alien blue-teal, queue_human blue, eagle/podium brown,
 *  queue_tiger/cow tan, raccoon olive). One calm set replaces the old per-species rainbow. */
export const TIER_COLOR: Record<TierId, string> = {
  alien: '#b9cdd3', human: '#bcc5dc', predator: '#c9a894', livestock: '#dccb9b', small: '#c5c4a8',
};
export const SPECIES: Species[] = RAW_SPECIES.map((s) => ({ ...s, color: TIER_COLOR[s.tier] }));

/** The eight species that have hand-drawn portrait_<id>.png + queue_<id>.png. */
export const DRAWN_SPECIES = ['alien', 'human', 'tiger', 'eagle', 'chicken', 'cow', 'cat', 'raccoon'] as const;
export type DrawnSpecies = (typeof DRAWN_SPECIES)[number];

/** SINGLE SOURCE OF TRUTH: species -> which drawn species supplies its portrait AND queue image.
 *  Only the picture is shared; names, tiers, policies and identity stay per species.
 *  `kind` is the art category (禽類 birds, 哺乳類 mammals, 人類, 外星, 水生/兩棲/其他).
 *  Where a kind has no drawn member (fish, frog, octopus, bee, snail, mushroom) the closest drawn small critter is used. */
export const ART_MAP: Record<string, { kind: string; art: DrawnSpecies }> = {
  alien:    { kind: '外星', art: 'alien' },
  human:    { kind: '人類', art: 'human' },
  tiger:    { kind: '哺乳·猛獸', art: 'tiger' },
  eagle:    { kind: '禽類·猛禽', art: 'eagle' },
  chicken:  { kind: '禽類', art: 'chicken' },
  cow:      { kind: '哺乳·家畜', art: 'cow' },
  cat:      { kind: '哺乳', art: 'cat' },
  raccoon:  { kind: '哺乳', art: 'raccoon' },
  pigeon:   { kind: '禽類', art: 'chicken' },
  penguin:  { kind: '禽類', art: 'chicken' },
  sloth:    { kind: '哺乳', art: 'raccoon' },
  capybara: { kind: '哺乳', art: 'cow' },
  goldfish: { kind: '水生（無同類）', art: 'cat' },
  octopus:  { kind: '水生（無同類）', art: 'raccoon' },
  frog:     { kind: '兩棲（無同類）', art: 'raccoon' },
  bee:      { kind: '昆蟲（無同類）', art: 'eagle' },
  snail:    { kind: '軟體（無同類）', art: 'cow' },
  mushroom: { kind: '真菌（無同類）', art: 'raccoon' },
};
/** Which drawn species' image to show for a species. */
export const artOf = (id: string): DrawnSpecies => ART_MAP[id]?.art ?? 'raccoon';

/** Species that actually appear in elections. Restrict to the species that have finished art (MVP),
 *  e.g. ['alien','human','tiger','chicken','cow','cat','raccoon','frog']. null = all species. */
// All 18 species are a random pool each round (user decision 12/2); species without art fall back to emoji.
// Set to a list of ids to limit play to those species.
export const ENABLED_SPECIES = null as string[] | null;
const enabled = ENABLED_SPECIES;
export const ACTIVE_SPECIES: Species[] = enabled ? SPECIES.filter((s) => enabled.includes(s.id)) : SPECIES;
export const TIER_BY_ID: Record<string, (typeof TIERS)[number]> = Object.fromEntries(TIERS.map((t) => [t.id, t]));

export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries(SPECIES.map((s) => [s.id, s]));
export const POLICY_BY_ID: Record<string, Policy & { species: string }> = Object.fromEntries(
  SPECIES.flatMap((s) => s.policies.map((pol) => [pol.id, { ...pol, species: s.id }]))
);

// ---- player-written policies (web version) ----
/** Max custom policies a player can keep, and the length cap of each text (characters). */
export const MAX_CUSTOM_POLICIES = 9;
export const MAX_POLICY_LEN = 80;
export const CUSTOM_POLICY_PREFIX = 'cp:';
export const isCustomPolicy = (id: string) => id.startsWith(CUSTOM_POLICY_PREFIX);
const seedOf = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};
/** Custom policies have no author-designed effects, so each id gets a fixed pseudo-random set (+3, +1, -1, -3 on four species).
 *  Derived from the id only, so editing the text never changes how voters react. */
const customEffects = (id: string): Record<string, number> => {
  let seed = seedOf('custom-policy:' + id);
  const r = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pool = SPECIES.map((x) => x.id);
  const out: Record<string, number> = {};
  for (const v of [3, 1, -1, -3]) out[pool.splice(Math.floor(r() * pool.length), 1)[0]!] = v;
  return out;
};
/** Make a player policy resolvable through POLICY_BY_ID (election, ballot, law and hall entries only store ids). */
export const registerCustomPolicy = (id: string, text: string) => {
  POLICY_BY_ID[id] = { id, text: { en: text, zh: text }, effects: customEffects(id), species: '' };
};

// ---- word banks (each entry bilingual) ----
export const FIRST_NAMES: L10n[] = [
  { en: 'Mochi', zh: '麻糬' }, { en: 'Biscuit', zh: '餅乾' }, { en: 'Noodle', zh: '麵條' }, { en: 'Pebble', zh: '小石' },
  { en: 'Bubbles', zh: '泡泡' }, { en: 'Tofu', zh: '豆腐' }, { en: 'Clover', zh: '幸運草' }, { en: 'Nibbles', zh: '啃啃' },
  { en: 'Waffle', zh: '鬆餅' }, { en: 'Dumpling', zh: '小籠包' }, { en: 'Pudding', zh: '布丁' }, { en: 'Sprout', zh: '豆芽' },
];
export const EPITHETS: L10n[] = [
  { en: 'the Bold', zh: '勇敢的' }, { en: 'the Damp', zh: '潮濕的' }, { en: 'the Unbothered', zh: '淡定的' },
  { en: 'the Hungry', zh: '肚子餓的' }, { en: 'the Honest-ish', zh: '大概誠實的' }, { en: 'the Magnificent', zh: '華麗的' },
  { en: 'the Sleepy', zh: '愛睏的' }, { en: 'the Punctual', zh: '準時的' }, { en: 'the Fluffy', zh: '蓬鬆的' }, { en: 'the Loud', zh: '大聲的' },
];
export const PARTY_ADJ: L10n[] = [
  { en: 'Sleepy', zh: '愛睏' }, { en: 'Glorious', zh: '光榮' }, { en: 'Damp', zh: '潮濕' }, { en: 'Crunchy', zh: '酥脆' },
  { en: 'Midnight', zh: '午夜' }, { en: 'Fluffy', zh: '蓬鬆' }, { en: 'Very Serious', zh: '非常認真' }, { en: 'Snack-Based', zh: '零食本位' },
];
export const PARTY_THING: L10n[] = [
  { en: 'Puddle', zh: '水坑' }, { en: 'Nap', zh: '午睡' }, { en: 'Crumb', zh: '麵包屑' }, { en: 'Box', zh: '紙箱' },
  { en: 'Leaf', zh: '葉子' }, { en: 'Moonlight', zh: '月光' }, { en: 'Pebble', zh: '石頭' }, { en: 'Blanket', zh: '毛毯' },
];
export const PARTY_ORG: L10n[] = [
  { en: 'Alliance', zh: '聯盟' }, { en: 'Party', zh: '黨' }, { en: 'Front', zh: '陣線' }, { en: 'League', zh: '同盟' },
  { en: 'Club', zh: '俱樂部' }, { en: 'Coalition', zh: '聯合會' }, { en: 'Collective', zh: '公社' },
];
export const DISTRICTS: L10n[] = [
  { en: 'Puddle Ward', zh: '水坑選區' }, { en: 'Old Oak Borough', zh: '老橡樹區' }, { en: 'Harbor Rocks', zh: '港邊礁石區' },
  { en: 'Mossy Hollow', zh: '青苔谷' }, { en: 'Rooftop Heights', zh: '屋頂高地' }, { en: 'Lantern Market', zh: '燈籠市集' },
  { en: 'Sunny Windowsill', zh: '陽光窗台區' }, { en: 'Lily Pad Bay', zh: '荷葉灣' }, { en: 'Compost Corner', zh: '堆肥角' },
];

/** Word-bank pick or player free text ({ custom }). Free text is shown as typed in both languages. */
export type NameRef = { first: number; epithet: number } | { custom: string };
export type PartyRef = { adj: number; thing: number; org: number } | { custom: string };

export const candidateName = (n: NameRef, lang: Lang): string => {
  if ('custom' in n) return n.custom;
  const f = FIRST_NAMES[n.first] ?? FIRST_NAMES[0]!;
  const e = EPITHETS[n.epithet] ?? EPITHETS[0]!;
  return lang === 'zh' ? `${e.zh}${f.zh}` : `${f.en} ${e.en}`;
};
export const partyName = (pr: PartyRef, lang: Lang): string => {
  if ('custom' in pr) return pr.custom;
  const a = PARTY_ADJ[pr.adj] ?? PARTY_ADJ[0]!;
  const t = PARTY_THING[pr.thing] ?? PARTY_THING[0]!;
  const o = PARTY_ORG[pr.org] ?? PARTY_ORG[0]!;
  return lang === 'zh' ? `${a.zh}${t.zh}${o.zh}` : `The ${a.en} ${t.en} ${o.en}`;
};
/** Free text must already be cleaned (cleanName) and pass nameProblem. */
const validCustom = (x: unknown) => typeof x === 'string' && x === cleanName(x) && nameProblem(x) === null;
export const validName = (n: NameRef) => ('custom' in n ? validCustom(n.custom) :
  Number.isInteger(n.first) && Number.isInteger(n.epithet) && n.first >= 0 && n.first < FIRST_NAMES.length && n.epithet >= 0 && n.epithet < EPITHETS.length);
export const validParty = (pr: PartyRef) => ('custom' in pr ? validCustom(pr.custom) :
  [[pr.adj, PARTY_ADJ.length], [pr.thing, PARTY_THING.length], [pr.org, PARTY_ORG.length]].every(
    ([v, max]) => Number.isInteger(v) && v! >= 0 && v! < max!
  ));

// ---- recount (驗票) flavor text ----
export const BALLOT_NOTES_VALID: L10n[] = [
  { en: 'Signed with a paw print. Valid.', zh: '用肉球蓋章。有效。' },
  { en: 'Slightly chewed, still valid.', zh: '被咬了一口，但有效。' },
  { en: 'Smells faintly of fish. Valid.', zh: '有淡淡的魚腥味。有效。' },
  { en: 'Dated in the alien calendar (Tuesday #9). Valid.', zh: '日期用外星曆法寫（第 9 個星期二）。有效。' },
  { en: 'Folded into a tiny paper boat. Valid.', zh: '折成了一艘小紙船。有效。' },
  { en: 'Covered in glitter. Nobody knows why. Valid.', zh: '沾滿亮粉，沒人知道為什麼。有效。' },
  { en: 'Written very, very slowly. Valid.', zh: '字寫得非常、非常慢。有效。' },
  { en: 'Delivered by pigeon. Slightly damp. Valid.', zh: '由鴿子送達，有點濕。有效。' },
];
export const BALLOT_NOTES_FORGED: L10n[] = [
  { en: '1,000 identical signatures. Forged!', zh: '一千個一模一樣的簽名。偽造！' },
  { en: "Voter listed as 'Definitely Not The Candidate'. Forged!", zh: '投票人署名「絕對不是候選人本人」。偽造！' },
  { en: 'Ink still wet. Polls closed minutes ago. Forged!', zh: '墨水還沒乾，但投票早就結束了。偽造！' },
  { en: "Found inside the candidate's lunchbox. Forged!", zh: '在候選人的便當盒裡找到。偽造！' },
  { en: "Signed by a goldfish who can't remember voting. Forged!", zh: '簽名的金魚完全不記得自己投過票。偽造！' },
];
/** Policy suffix for candidates with a criminal record (前科), by number of arrests. */
export const recordSuffix = (n: number): L10n | null =>
  n <= 0 ? null
  : n === 1 ? { en: '(pending appeal)', zh: '（上訴中）' }
  : n === 2 ? { en: '(says the repeat offender)', zh: '（累犯如是說）' }
  : { en: '(sent from jail by carrier pigeon)', zh: '（從牢裡用信鴿寄出）' };

// ---- 唱票 counting ceremony: why a ballot is invalid (all-ages, per voting species) ----
export const INVALID_NOTES_BY_SPECIES: Record<string, L10n[]> = {
  alien: [{ en: 'Marked in alien glyphs. The translator says "probably".', zh: '用外星文圈選，翻譯機說：「大概吧」。' }],
  human: [{ en: 'No stamp, just a 3-page essay about potholes.', zh: '沒蓋章，寫了三頁坑洞心得。' }],
  tiger: [{ en: 'Clawed into confetti.', zh: '被爪子抓成彩帶。' }],
  eagle: [{ en: 'Air-dropped from 300 m. Landed in a pond.', zh: '從三百公尺高空投下，掉進池塘。' }],
  chicken: [{ en: 'Pecked a hole through every candidate.', zh: '每位候選人都被啄了一個洞。' }],
  cow: [{ en: 'Chewed. Re-chewed. Unreadable.', zh: '嚼過，反芻再嚼過，看不清楚。' }],
  cat: [{ en: 'Paw print stamped outside the box.', zh: '肉球蓋在格子外面。' }, { en: 'Slept on it. Now it is a cat bed.', zh: '在上面睡著了，現在是貓窩。' }],
  pigeon: [{ en: 'Delivered to the wrong ballot box (the bakery).', zh: '投錯票匭（投到麵包店）。' }],
  goldfish: [{ en: 'Soggy, and voted twice after forgetting the first time.', zh: '濕透了，忘記投過又圈了第二個。' }],
  sloth: [{ en: 'Still stamping. Expected to finish next week.', zh: '還在蓋章，預計下週蓋完。' }],
  raccoon: [{ en: 'Washed in the creek first. The ink is gone.', zh: '先拿去溪邊洗過，墨水全沒了。' }],
  bee: [{ en: 'Stamped in honey, stuck to three other ballots.', zh: '用蜂蜜蓋章，黏住另外三張票。' }],
  octopus: [{ en: 'Eight arms, eight stamps, eight candidates.', zh: '八隻腳蓋了八個章。' }],
  frog: [{ en: 'Licked, swallowed, returned. Slightly damp.', zh: '被舌頭捲走又吐回來，有點濕。' }],
  capybara: [{ en: 'Fell asleep on it in the hot spring.', zh: '泡溫泉時睡在選票上。' }],
  penguin: [{ en: 'Frozen solid. Cannot be unfolded.', zh: '結冰了，攤不開。' }],
  snail: [{ en: 'A slime trail runs through every box.', zh: '黏液拖過每一格。' }],
  mushroom: [{ en: 'Spores grew over the stamp.', zh: '印章上長出孢子了。' }],
};
export const INVALID_NOTES_GENERIC: L10n[] = [
  { en: 'Stamped two candidates "to be fair".', zh: '為了公平，蓋了兩個候選人。' },
  { en: 'Completely blank. Very mysterious.', zh: '空白票，非常神秘。' },
];
export const INVALID_NOTES_FORGED: L10n[] = [
  { en: 'Too perfect. Ink still wet. Signed "definitely a real voter".', zh: '太完美了，墨水未乾，簽名寫「我是真選民」。' },
  { en: 'Printed on the back of the candidate’s own flyer.', zh: '印在候選人自己的傳單背面。' },
];
export const INVALID_NOTE_DQ: L10n = { en: 'Lovely stamp, but the candidate is in handcuffs.', zh: '章蓋得很漂亮，但候選人戴著手銬。' };
