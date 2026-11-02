import { describe, it, expect } from 'vitest';
import { hasHandCraftedScriptedBundle } from '@/lib/chatLocale';
import en from '@/locales/en/common.json';
import hi from '@/locales/hi/common.json';
import mr from '@/locales/mr/common.json';
import ta from '@/locales/ta/common.json';
import te from '@/locales/te/common.json';
import pa from '@/locales/pa/common.json';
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

const SCRIPTED_KEYS = [
  'chat_welcome_default',
  'chat_welcome_guest',
  'chat_welcome_patient',
  'chat_how_use_today',
  'home_intent_casual',
  'home_intent_triage',
  'triage_dur_days',
  'triage_dur_weeks',
  'triage_dur_months',
  'triage_dur_skip',
  'chat_yes',
  'chat_no',
  'intent_casual_reply',
  'intent_triage_duration_prompt',
  'chat_selected_language',
  'triage_surgery_pain_prompt',
  'triage_pain_mild',
  'triage_pain_moderate',
  'triage_pain_severe',
  'triage_after_pain_duration_prompt',
  'triage_ask_main_symptom',
  'triage_skip_symptom_prompt',
  'chat_invalid_language',
  'chat_input_symptom_short',
  'chat_input_casual',
  'chat_input_triage_send',
  'chat_input_choose_option',
];

describe('locale JSON parity for scripted chat', () => {
  it('hand locales include all scripted keys from en', () => {
    const enKeys = new Set(Object.keys(en));
    for (const key of SCRIPTED_KEYS) {
      expect(enKeys.has(key), `en missing ${key}`).toBe(true);
    }
    const handBundles = [
      hi,
      mr,
      ta,
      te,
      pa,
      es,
      fr,
      ar,
      zhCN,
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
    ];
    for (const bundle of handBundles) {
      for (const key of SCRIPTED_KEYS) {
        expect(typeof bundle[key], `${key} missing in locale`).toBe('string');
        expect(bundle[key].length, `${key} empty`).toBeGreaterThan(0);
      }
    }
  });

  it('hand locales have the same keys as en', () => {
    const enKeyList = Object.keys(en).sort();
    for (const bundle of [
      hi,
      mr,
      ta,
      te,
      pa,
      es,
      fr,
      ar,
      zhCN,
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
    ]) {
      expect(Object.keys(bundle).sort()).toEqual(enKeyList);
    }
  });

  it('phase A foreign codes skip scripted-bundle API path', () => {
    expect(hasHandCraftedScriptedBundle('es')).toBe(true);
    expect(hasHandCraftedScriptedBundle('fr')).toBe(true);
    expect(hasHandCraftedScriptedBundle('ar')).toBe(true);
    expect(hasHandCraftedScriptedBundle('zh-CN')).toBe(true);
  });

  it('phase B Indian codes skip scripted-bundle API path', () => {
    for (const code of ['bn', 'gu', 'kn', 'ml', 'or', 'as', 'ur']) {
      expect(hasHandCraftedScriptedBundle(code), code).toBe(true);
    }
  });

  it('remaining Schedule VIII hand bundles skip scripted-bundle API path', () => {
    for (const code of ['doi', 'ks', 'kok', 'mai', 'mni', 'ne', 'sa', 'sd']) {
      expect(hasHandCraftedScriptedBundle(code), code).toBe(true);
    }
  });
});
