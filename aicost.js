// Ceny jazykových modelov (API) a namerané tokeny uvažovania podľa úrovne „effort“.
// VYGENEROVANÉ zo zdrojov stiahnutých 2026-11-12 (oficiálne cenníky + Artificial Analysis). Nič nie je odhadnuté:
// ceny sú z cenníkov, rt/at = priemerný počet tokenov uvažovania / odpovede na jednu úlohu
// v Artificial Analysis Intelligence Index (intelligenceIndexOutputTokensPerTask) pre danú verziu modelu.
// Pri režime bez uvažovania (none) model tokeny uvažovania netvorí (rt = 0).
export const PRICES_DATE = '2026-11-12';
export const FX = { usdPerEur: 1.1081, date: '2026-11-12', url: 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html' };
export const AA_URL = 'https://artificialanalysis.ai/models/';
export const PROVIDERS = {
  anthropic: { name: 'Anthropic', price: 'https://platform.claude.com/docs/en/about-claude/pricing', bill: 'https://platform.claude.com/docs/en/build-with-claude/extended-thinking' },
  openai: { name: 'OpenAI', price: 'https://developers.openai.com/api/docs/pricing', bill: 'https://developers.openai.com/api/docs/guides/reasoning' },
  google: { name: 'Google', price: 'https://aistudio.google.com/docs/pricing', bill: 'https://aistudio.google.com/docs/pricing' },
  xai: { name: 'xAI', price: 'https://docs.x.ai/docs/models', bill: 'https://docs.x.ai/docs/guides/reasoning' },
  mistral: { name: 'Mistral AI', price: 'https://docs.mistral.ai/models/', bill: null },
  deepseek: { name: 'DeepSeek', price: 'https://api-docs.deepseek.com/quick_start/pricing', bill: null },
};
export const ROWS = [{"p":"anthropic","m":"Claude Fable 5.2","api":"claude-fable-5-2","e":"low","in":8,"out":40,"note":null,"aa":"claude-fable-5-2-low","aaName":"Claude Fable 5.2 (Low, Default Fallback)","rt":16503,"at":19357},
  {"p":"anthropic","m":"Claude Fable 5.2","api":"claude-fable-5-2","e":"medium","in":8,"out":40,"note":null,"aa":"claude-fable-5-2-medium","aaName":"Claude Fable 5.2 (Medium, Default Fallback)","rt":20675,"at":22456},
  {"p":"anthropic","m":"Claude Fable 5.2","api":"claude-fable-5-2","e":"high","in":8,"out":40,"note":null,"aa":"claude-fable-5-2-high","aaName":"Claude Fable 5.2 (High, Default Fallback)","rt":58241,"at":39600},
  {"p":"anthropic","m":"Claude Fable 5.2","api":"claude-fable-5-2","e":"xhigh","in":8,"out":40,"note":null,"aa":"claude-fable-5-2-xhigh","aaName":"Claude Fable 5.2 (Xhigh, Default Fallback)","rt":106356,"at":55588},
  {"p":"anthropic","m":"Claude Fable 5.2","api":"claude-fable-5-2","e":"max","in":8,"out":40,"note":null,"aa":"claude-fable-5-2","aaName":"Claude Fable 5.2 (Max, Default Fallback)","rt":192701,"at":81075},
  {"p":"anthropic","m":"Claude Opus 5.5","api":"claude-opus-5-5","e":"low","in":4,"out":20,"note":null,"aa":"claude-opus-5-5-low","aaName":"Claude Opus 5.5 (Low, Default Fallback)","rt":6864,"at":12196},
  {"p":"anthropic","m":"Claude Opus 5.5","api":"claude-opus-5-5","e":"medium","in":4,"out":20,"note":null,"aa":"claude-opus-5-5-medium","aaName":"Claude Opus 5.5 (Medium, Default Fallback)","rt":20676,"at":23140},
  {"p":"anthropic","m":"Claude Opus 5.5","api":"claude-opus-5-5","e":"high","in":4,"out":20,"note":null,"aa":"claude-opus-5-5-high","aaName":"Claude Opus 5.5 (High, Default Fallback)","rt":31561,"at":28510},
  {"p":"anthropic","m":"Claude Opus 5.5","api":"claude-opus-5-5","e":"xhigh","in":4,"out":20,"note":null,"aa":"claude-opus-5-5-xhigh","aaName":"Claude Opus 5.5 (Xhigh, Default Fallback)","rt":63763,"at":39632},
  {"p":"anthropic","m":"Claude Opus 5.5","api":"claude-opus-5-5","e":"max","in":4,"out":20,"note":null,"aa":"claude-opus-5-5","aaName":"Claude Opus 5.5 (Max, Default Fallback)","rt":120460,"at":52853},
  {"p":"anthropic","m":"Claude Sonnet 5.5","api":"claude-sonnet-5-5","e":"low","in":2,"out":10,"note":null,"aa":"claude-sonnet-5-5-low","aaName":"Claude Sonnet 5.5 (Low, Default Fallback)","rt":8559,"at":12298},
  {"p":"anthropic","m":"Claude Sonnet 5.5","api":"claude-sonnet-5-5","e":"medium","in":2,"out":10,"note":null,"aa":"claude-sonnet-5-5-medium","aaName":"Claude Sonnet 5.5 (Medium, Default Fallback)","rt":14369,"at":16377},
  {"p":"anthropic","m":"Claude Sonnet 5.5","api":"claude-sonnet-5-5","e":"high","in":2,"out":10,"note":null,"aa":"claude-sonnet-5-5-high","aaName":"Claude Sonnet 5.5 (High, Default Fallback)","rt":31741,"at":26680},
  {"p":"anthropic","m":"Claude Sonnet 5.5","api":"claude-sonnet-5-5","e":"xhigh","in":2,"out":10,"note":null,"aa":"claude-sonnet-5-5-xhigh","aaName":"Claude Sonnet 5.5 (Xhigh, Default Fallback)","rt":78999,"at":43206},
  {"p":"anthropic","m":"Claude Sonnet 5.5","api":"claude-sonnet-5-5","e":"max","in":2,"out":10,"note":null,"aa":"claude-sonnet-5-5","aaName":"Claude Sonnet 5.5 (Max, Default Fallback)","rt":206362,"at":79025},
  {"p":"anthropic","m":"Claude Haiku 5.5","api":"claude-haiku-5-5","e":"low","in":0.1,"out":0.5,"note":"haiku","aa":"claude-haiku-5-5-low","aaName":"Claude Haiku 5.5 (Low)","rt":15280,"at":12881},
  {"p":"anthropic","m":"Claude Haiku 5.5","api":"claude-haiku-5-5","e":"medium","in":0.1,"out":0.5,"note":"haiku","aa":"claude-haiku-5-5-medium","aaName":"Claude Haiku 5.5 (Medium)","rt":32091,"at":21244},
  {"p":"anthropic","m":"Claude Haiku 5.5","api":"claude-haiku-5-5","e":"high","in":0.1,"out":0.5,"note":"haiku","aa":"claude-haiku-5-5-high","aaName":"Claude Haiku 5.5 (High)","rt":57529,"at":30535},
  {"p":"anthropic","m":"Claude Haiku 5.5","api":"claude-haiku-5-5","e":"xhigh","in":0.1,"out":0.5,"note":"haiku","aa":"claude-haiku-5-5-xhigh","aaName":"Claude Haiku 5.5 (Xhigh)","rt":97261,"at":38916},
  {"p":"anthropic","m":"Claude Haiku 5.5","api":"claude-haiku-5-5","e":"max","in":0.1,"out":0.5,"note":"haiku","aa":"claude-haiku-5-5","aaName":"Claude Haiku 5.5 (Max)","rt":172814,"at":53151},
  {"p":"openai","m":"GPT-6 Astra","api":"gpt-6-astra","e":"low","in":10,"out":50,"note":null,"aa":"gpt-6-astra-low","aaName":"GPT-6 Astra (Low)","rt":3304,"at":5821},
  {"p":"openai","m":"GPT-6 Astra","api":"gpt-6-astra","e":"medium","in":10,"out":50,"note":null,"aa":"gpt-6-astra-medium","aaName":"GPT-6 Astra (Medium)","rt":8581,"at":9471},
  {"p":"openai","m":"GPT-6 Astra","api":"gpt-6-astra","e":"high","in":10,"out":50,"note":null,"aa":"gpt-6-astra-high","aaName":"GPT-6 Astra (High)","rt":12092,"at":11042},
  {"p":"openai","m":"GPT-6 Astra","api":"gpt-6-astra","e":"xhigh","in":10,"out":50,"note":null,"aa":"gpt-6-astra-xhigh","aaName":"GPT-6 Astra (Xhigh)","rt":14693,"at":12031},
  {"p":"openai","m":"GPT-6 Astra","api":"gpt-6-astra","e":"max","in":10,"out":50,"note":null,"aa":"gpt-6-astra","aaName":"GPT-6 Astra (Max)","rt":35760,"at":16214},
  {"p":"openai","m":"GPT-6.1 Sol","api":"gpt-6.1-sol","e":"low","in":2,"out":10,"note":null,"aa":"gpt-6-1-sol-low","aaName":"GPT-6.1 Sol (Low)","rt":1585,"at":4253},
  {"p":"openai","m":"GPT-6.1 Sol","api":"gpt-6.1-sol","e":"medium","in":2,"out":10,"note":null,"aa":"gpt-6-1-sol-medium","aaName":"GPT-6.1 Sol (Medium)","rt":4805,"at":8714},
  {"p":"openai","m":"GPT-6.1 Sol","api":"gpt-6.1-sol","e":"high","in":2,"out":10,"note":null,"aa":"gpt-6-1-sol-high","aaName":"GPT-6.1 Sol (High)","rt":10135,"at":12471},
  {"p":"openai","m":"GPT-6.1 Sol","api":"gpt-6.1-sol","e":"xhigh","in":2,"out":10,"note":null,"aa":"gpt-6-1-sol-xhigh","aaName":"GPT-6.1 Sol (Xhigh)","rt":15527,"at":14715},
  {"p":"openai","m":"GPT-6.1 Sol","api":"gpt-6.1-sol","e":"max","in":2,"out":10,"note":null,"aa":"gpt-6-1-sol","aaName":"GPT-6.1 Sol (Max)","rt":49213,"at":18611},
  {"p":"openai","m":"GPT-6.1 Terra","api":"gpt-6.1-terra","e":"none","in":1,"out":5,"note":null,"aa":"gpt-6-1-terra-non-reasoning","aaName":"GPT-6.1 Terra (Non-reasoning)","rt":0,"at":null},
  {"p":"openai","m":"GPT-6.1 Terra","api":"gpt-6.1-terra","e":"low","in":1,"out":5,"note":null,"aa":"gpt-6-1-terra-low","aaName":"GPT-6.1 Terra (Low)","rt":950,"at":3472},
  {"p":"openai","m":"GPT-6.1 Terra","api":"gpt-6.1-terra","e":"medium","in":1,"out":5,"note":null,"aa":"gpt-6-1-terra-medium","aaName":"GPT-6.1 Terra (Medium)","rt":4055,"at":6821},
  {"p":"openai","m":"GPT-6.1 Terra","api":"gpt-6.1-terra","e":"high","in":1,"out":5,"note":null,"aa":"gpt-6-1-terra-high","aaName":"GPT-6.1 Terra (High)","rt":7618,"at":9129},
  {"p":"openai","m":"GPT-6.1 Terra","api":"gpt-6.1-terra","e":"xhigh","in":1,"out":5,"note":null,"aa":"gpt-6-1-terra-xhigh","aaName":"GPT-6.1 Terra (Xhigh)","rt":14193,"at":12006},
  {"p":"openai","m":"GPT-6.1 Terra","api":"gpt-6.1-terra","e":"max","in":1,"out":5,"note":null,"aa":"gpt-6-1-terra","aaName":"GPT-6.1 Terra (Max)","rt":39362,"at":20521},
  {"p":"openai","m":"GPT-6 Luna","api":"gpt-6-luna","e":"none","in":0.1,"out":0.5,"note":null,"aa":"gpt-6-luna-non-reasoning","aaName":"GPT-6 Luna (Non-reasoning)","rt":0,"at":null},
  {"p":"openai","m":"GPT-6 Luna","api":"gpt-6-luna","e":"low","in":0.1,"out":0.5,"note":null,"aa":"gpt-6-luna-low","aaName":"GPT-6 Luna (Low)","rt":702,"at":2594},
  {"p":"openai","m":"GPT-6 Luna","api":"gpt-6-luna","e":"medium","in":0.1,"out":0.5,"note":null,"aa":"gpt-6-luna-medium","aaName":"GPT-6 Luna (Medium)","rt":11043,"at":8781},
  {"p":"openai","m":"GPT-6 Luna","api":"gpt-6-luna","e":"high","in":0.1,"out":0.5,"note":null,"aa":"gpt-6-luna-high","aaName":"GPT-6 Luna (High)","rt":21618,"at":11221},
  {"p":"openai","m":"GPT-6 Luna","api":"gpt-6-luna","e":"xhigh","in":0.1,"out":0.5,"note":null,"aa":"gpt-6-luna-xhigh","aaName":"GPT-6 Luna (Xhigh)","rt":30020,"at":13873},
  {"p":"openai","m":"GPT-6 Luna","api":"gpt-6-luna","e":"max","in":0.1,"out":0.5,"note":null,"aa":"gpt-6-luna","aaName":"GPT-6 Luna (Max)","rt":57562,"at":17734},
  {"p":"google","m":"Gemini 4 Carbon","api":"gemini-4-carbon","e":"low","in":4,"out":20,"note":"gem4","aa":"gemini-4-carbon-low","aaName":"Gemini 4 Carbon (Low)","rt":32396,"at":53769},
  {"p":"google","m":"Gemini 4 Carbon","api":"gemini-4-carbon","e":"medium","in":4,"out":20,"note":"gem4","aa":"gemini-4-carbon-medium","aaName":"Gemini 4 Carbon (Medium)","rt":56204,"at":46808},
  {"p":"google","m":"Gemini 4 Carbon","api":"gemini-4-carbon","e":"high","in":4,"out":20,"note":"gem4","aa":"gemini-4-carbon","aaName":"Gemini 4 Carbon (High)","rt":72178,"at":50590},
  {"p":"google","m":"Gemini 4 Argon","api":"gemini-4-argon","e":"high","in":4,"out":20,"note":"gem4","aa":"gemini-4-argon","aaName":"Gemini 4 Argon (High)","rt":68301,"at":48067},
  {"p":"google","m":"Gemini 3.8 Flash","api":"gemini-3.8-flash","e":"medium","in":1.5,"out":7.5,"note":"gem38","aa":"gemini-3-8-flash-medium","aaName":"Gemini 3.8 Flash (Medium)","rt":47228,"at":34840},
  {"p":"google","m":"Gemini 3.8 Flash","api":"gemini-3.8-flash","e":"high","in":1.5,"out":7.5,"note":"gem38","aa":"gemini-3-8-flash","aaName":"Gemini 3.8 Flash (High)","rt":60067,"at":38872},
  {"p":"xai","m":"Grok 4.7","api":"grok-4.7","e":"low","in":2,"out":6,"note":null,"aa":"grok-4-7-low","aaName":"Grok 4.7 (Low)","rt":21674,"at":20996},
  {"p":"xai","m":"Grok 4.7","api":"grok-4.7","e":"high","in":2,"out":6,"note":null,"aa":"grok-4-7-high","aaName":"Grok 4.7 (High)","rt":58183,"at":30944},
  {"p":"xai","m":"Grok 4.7","api":"grok-4.7","e":"xhigh","in":2,"out":6,"note":null,"aa":"grok-4-7","aaName":"Grok 4.7 (Xhigh)","rt":69441,"at":35090},
  {"p":"mistral","m":"Mistral Large 4","api":"mistral-large-4","e":"medium","in":0.7,"out":2.1,"note":null,"aa":"mistral-large-4-medium","aaName":"Mistral Large 4 (Medium)","rt":35760,"at":20564},
  {"p":"mistral","m":"Mistral Large 4","api":"mistral-large-4","e":"high","in":0.7,"out":2.1,"note":null,"aa":"mistral-large-4","aaName":"Mistral Large 4 (High)","rt":54500,"at":27450},
  {"p":"mistral","m":"Mistral Small 4","api":"mistral-small-4","e":"none","in":0.15,"out":0.6,"note":null,"aa":"mistral-small-4-non-reasoning","aaName":"Mistral Small 4 (Non-reasoning)","rt":0,"at":null},
  {"p":"mistral","m":"Mistral Small 4","api":"mistral-small-4","e":"on","in":0.15,"out":0.6,"note":null,"aa":"mistral-small-4","aaName":"Mistral Small 4 (Reasoning)","rt":4152,"at":10248},
  {"p":"deepseek","m":"DeepSeek V4 Pro","api":"deepseek-v4-pro","e":"none","in":1.32,"out":3.96,"note":"ds","aa":"deepseek-v4-pro-non-reasoning","aaName":"DeepSeek V4 Pro 0813 (Non-reasoning)","rt":0,"at":null},
  {"p":"deepseek","m":"DeepSeek V4 Pro","api":"deepseek-v4-pro","e":"max","in":1.32,"out":3.96,"note":"ds","aa":"deepseek-v4-pro","aaName":"DeepSeek V4 Pro 0813 (Max)","rt":60709,"at":38024},
  {"p":"deepseek","m":"DeepSeek V4.1 Flash","api":"deepseek-flash","e":"none","in":0.3,"out":1.2,"note":"ds","aa":"deepseek-v4-1-flash-1017-non-reasoning","aaName":"DeepSeek V4.1 Flash 1017 (Non-reasoning)","rt":0,"at":null},
  {"p":"deepseek","m":"DeepSeek V4.1 Flash","api":"deepseek-flash","e":"high","in":0.3,"out":1.2,"note":"ds","aa":"deepseek-v4-1-flash-1017-high","aaName":"DeepSeek V4.1 Flash 1017 (High)","rt":74847,"at":35583},
  {"p":"deepseek","m":"DeepSeek V4.1 Flash","api":"deepseek-flash","e":"max","in":0.3,"out":1.2,"note":"ds","aa":"deepseek-v4-1-flash-1017","aaName":"DeepSeek V4.1 Flash 1017 (Max)","rt":90615,"at":48347}];

// cenník Mistral je na stránke každého modelu
const PRICE_URL = { 'mistral-large-4': 'https://docs.mistral.ai/models/mistral-large-4-0', 'mistral-small-4': 'https://docs.mistral.ai/models/mistral-small-4-0-26-03' };
export const rowPriceUrl = (r) => PRICE_URL[r.api] || PROVIDERS[r.p].price;
// tokeny uvažovania na 1 token odpovede (namerané Artificial Analysis pre túto verziu a effort)
export const ratio = (r) => (r.e === 'none' || !r.at ? 0 : r.rt / r.at);
export function callCost(r, tin, tout) {
  const usd = (tin * r.in + tout * (1 + ratio(r)) * r.out) / 1e6;
  return { usd, eur: usd / FX.usdPerEur };
}
export const CALL_KINDS = ['forecast', 'slotting', 'picking', 'pallets', 'counts', 'late'];
// priemerný počet úloh AI za mesiac v danom režime (priemer cez opakovania)
export function callsOf(runs, mode) {
  const rs = runs.filter(r => r.mode === mode && r.aiCalls);
  if (!rs.length) return null;
  const per = (r, k) => (r.aiCalls[k] || 0) / Math.max(1, r.money.days) * 365 / 12;
  const byKind = Object.fromEntries(CALL_KINDS.map(k => [k, rs.reduce((s, r) => s + per(r, k), 0) / rs.length]));
  return { perMonth: CALL_KINDS.reduce((s, k) => s + byKind[k], 0), byKind };
}
