import en from '@/locales/en/common.json';
import hi from '@/locales/hi/common.json';
import pa from '@/locales/pa/common.json';
import ta from '@/locales/ta/common.json';
import te from '@/locales/te/common.json';
import mr from '@/locales/mr/common.json';
import es from '@/locales/es/common.json';
import fr from '@/locales/fr/common.json';
import ar from '@/locales/ar/common.json';
import zhCN from '@/locales/zh-CN/common.json';
import bn from '@/locales/bn/common.json';
import gu from '@/locales/gu/common.json';
import kn from '@/locales/kn/common.json';
import ml from '@/locales/ml/common.json';
import or from '@/locales/or/common.json';
import as from '@/locales/as/common.json';
import ur from '@/locales/ur/common.json';
import doi from '@/locales/doi/common.json';
import ks from '@/locales/ks/common.json';
import kok from '@/locales/kok/common.json';
import mai from '@/locales/mai/common.json';
import mni from '@/locales/mni/common.json';
import ne from '@/locales/ne/common.json';
import sa from '@/locales/sa/common.json';
import sd from '@/locales/sd/common.json';

const CHAT_LOCALES = {
  en,
  hi,
  pa,
  ta,
  te,
  mr,
  es,
  fr,
  ar,
  'zh-CN': zhCN,
  bn,
  gu,
  kn,
  ml,
  or,
  as,
  ur,
  doi,
  ks,
  kok,
  mai,
  mni,
  ne,
  sa,
  sd,
};

/** Locale bundle for scripted chat strings (same set as LanguageContext translations). */
export function getChatLocaleBundle(code) {
  const c = String(code || 'en').trim();
  return CHAT_LOCALES[c] || CHAT_LOCALES.en;
}

/** True when we ship a hand-maintained JSON for this code (skip machine bundle API). */
export function hasHandCraftedScriptedBundle(code) {
  const c = String(code || '').trim();
  return Object.prototype.hasOwnProperty.call(CHAT_LOCALES, c);
}
