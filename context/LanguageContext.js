"use client";
import {
  createContext,
  useContext,
  useState,
  useMemo,
  useLayoutEffect,
  useEffect,
} from "react";
import en from "@/locales/en/common.json";
import hi from "@/locales/hi/common.json";
import pa from "@/locales/pa/common.json";
import ta from "@/locales/ta/common.json";
import te from "@/locales/te/common.json";
import mr from "@/locales/mr/common.json";
import es from "@/locales/es/common.json";
import fr from "@/locales/fr/common.json";
import ar from "@/locales/ar/common.json";
import zhCN from "@/locales/zh-CN/common.json";
import bn from "@/locales/bn/common.json";
import gu from "@/locales/gu/common.json";
import kn from "@/locales/kn/common.json";
import ml from "@/locales/ml/common.json";
import or from "@/locales/or/common.json";
import as from "@/locales/as/common.json";
import ur from "@/locales/ur/common.json";
import doi from "@/locales/doi/common.json";
import ks from "@/locales/ks/common.json";
import kok from "@/locales/kok/common.json";
import mai from "@/locales/mai/common.json";
import mni from "@/locales/mni/common.json";
import ne from "@/locales/ne/common.json";
import sa from "@/locales/sa/common.json";
import sd from "@/locales/sd/common.json";
import { resolveScriptedBundle } from "@/lib/fetchScriptedBundleClient";
import { CHAT_DROPDOWN_LANGUAGE_CODES } from "@/utils/languages_extended";

const translations = {
  en,
  hi,
  pa,
  ta,
  te,
  mr,
  es,
  fr,
  ar,
  "zh-CN": zhCN,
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

const CHAT_DROPDOWN_SET = new Set(CHAT_DROPDOWN_LANGUAGE_CODES);

const LanguageContext = createContext();

const UI_LANGS = new Set(Object.keys(translations));

function readStoredLangCodes() {
    if (typeof window === "undefined") {
        return { chat: "en", ui: "en" };
    }
    try {
        const s = localStorage.getItem("lang");
        const raw = s && String(s).trim().length >= 2 ? String(s).trim() : "en";
        const code = CHAT_DROPDOWN_SET.has(raw) ? raw : "en";
        return { chat: code, ui: UI_LANGS.has(code) ? code : "en" };
    } catch {
        return { chat: "en", ui: "en" };
    }
}

export function LanguageProvider({ children }) {
    /**
     * uiLanguage: controls static UI strings (limited to locales/* we ship)
     * chatLanguage: assistant output + translation target (Schedule VIII subset + 5 foreign via LanguageDropdown)
     */
    const [uiLanguage, setUiLanguage] = useState("en");
    const [chatLanguage, setChatLanguageState] = useState("en");
    /** Merged common.json for chat languages not in locales/* (e.g. bn); null while loading or when using static only. */
    const [scriptedChatBundle, setScriptedChatBundle] = useState(null);

    useLayoutEffect(() => {
        const { chat, ui } = readStoredLangCodes();
        setChatLanguageState(chat);
        setUiLanguage(ui);
    }, []);

    useEffect(() => {
        if (UI_LANGS.has(chatLanguage)) {
            setScriptedChatBundle(null);
            return;
        }
        let cancelled = false;
        resolveScriptedBundle(chatLanguage).then((bundle) => {
            if (cancelled || !bundle || typeof bundle !== "object") return;
            setScriptedChatBundle(bundle);
        });
        return () => {
            cancelled = true;
        };
    }, [chatLanguage]);

    const t = useMemo(
        () => translations[uiLanguage] || translations.en,
        [uiLanguage]
    );

    const tChat = useMemo(() => {
        if (UI_LANGS.has(chatLanguage)) {
            const bundle = translations[chatLanguage];
            return (key) => bundle[key] ?? translations.en[key] ?? key;
        }
        const bundle = scriptedChatBundle || translations.en;
        return (key) => bundle[key] ?? translations.en[key] ?? key;
    }, [chatLanguage, scriptedChatBundle]);

    const setChatLanguage = (code) => {
        const raw = String(code || "en").trim();
        const next = CHAT_DROPDOWN_SET.has(raw) ? raw : "en";
        setChatLanguageState(next);
        if (UI_LANGS.has(next)) setUiLanguage(next);
        else setUiLanguage("en");
        try {
            localStorage.setItem("lang", next);
        } catch {
            /* ignore */
        }
    };

    const value = {
        uiLanguage,
        setUiLanguage,
        chatLanguage,
        setChatLanguage,
        t: (key) => t[key] || key,
        tChat,
        translations: t,
    };

    return (
        <LanguageContext.Provider value={value}>
            {children}
        </LanguageContext.Provider>
    );
}

export function useLanguage() {
    return useContext(LanguageContext);
}
