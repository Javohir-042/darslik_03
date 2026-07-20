import React, { useState, useEffect, useRef, useCallback } from 'react';

// ============================================================================
// ░░ BLOK 3 — XOTIRA · Dars03 — "Juftini top" (mem-3-01-v1)
// Mavzu: Juftlik va moslik — MEMORI o'yinlari + "o'xshashlar orasidan
// IKKITA BIR XILINI top". Asosiy ko'nikma: xotira va solishtirish.
// Yosh: 6-7. Sahifalar: 20. Maskot: ZUKKO BOYQUSH (katta ko'zli, yulduzli
// tayoqchali) — oldingi darslardagi tulkichadan butunlay boshqacha.
// Uslub: tungi-lavanda palitra, katta kartochkalar, emoji-san'at.
//
// UMUMIY MEXANIKA:
//  TO'G'RI:   yashil ramka → konfetti → "ding-ding!" → yulduzcha
//             hisoblagichga uchadi → +1 ("chiling!") → avto-o'tish.
//  NOTO'G'RI: yulduz YO'Q, karta yumshoq silkinadi, past "hmm",
//             qizil rang/X ISHLATILMAYDI, cheklovsiz urinish.
//  MEMORI:    boshida kartalar 2.5 soniya OCHIQ ko'rinadi (bola eslab
//             qoladi), so'ng ketma-ket yopiladi; ikkitadan ochib juftlik
//             izlanadi — mos kelsa ochiq qoladi, kelmasa yana yopiladi.
//  OVOZ:      har sahifada bitta avto-ovozli xabar (savol/ko'rsatma).
//  HAR KIRGANDA: barcha o'yinlar tarkibi tasodifiy almashadi.
// ============================================================================

// ============================================================
// KONFIG (LMS props) — oldingi darslar bilan bir xil naqsh
// ============================================================
let ttsConfig = { ttsApiBase: '', voiceGender: 'f' };
const configureLesson = (cfg) => { ttsConfig = { ...ttsConfig, ...cfg }; };

function buildTtsUrl(base, text, gender) {
  const enc = encodeURIComponent(String(text).slice(0, 1000));
  const g = gender === 'f' ? 'f' : 'm';
  return `${base}/api/tts?text=${enc}&g=${g}`;
}

// ============================================================
// TOVUSH DVIJOKI (WebAudio):
//  ding-ding (to'g'ri) · chiling (hisoblagich) · hmm (xato) ·
//  flip (kartochka ag'darilishi) · fanfar (motivatsiya) ·
//  bayram musiqasi (sertifikat, ~5-6 s)
// ============================================================
let _actx = null;
const getCtx = () => {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  _actx = _actx || new AC();
  if (_actx.state === 'suspended') _actx.resume();
  return _actx;
};

const note = (ctx, t0, f, dur, vol = 0.16, type = 'sine') => {
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.value = f;
  const t = ctx.currentTime + t0;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
};

function sfxDingDing() {
  try { const c = getCtx(); if (!c) return;
    note(c, 0,    660, 0.22, 0.17);
    note(c, 0.13, 880, 0.30, 0.17);
  } catch (e) { /* no-op */ }
}
function sfxChiling() {
  try { const c = getCtx(); if (!c) return;
    note(c, 0,    1318, 0.18, 0.13, 'triangle');
    note(c, 0.09, 1760, 0.34, 0.13, 'triangle');
  } catch (e) { /* no-op */ }
}
function sfxHmm() {
  try { const c = getCtx(); if (!c) return;
    note(c, 0,    300, 0.22, 0.09);
    note(c, 0.14, 235, 0.30, 0.09);
  } catch (e) { /* no-op */ }
}
// Kartochka ag'darilish tovushi — qisqa, yumshoq "tik"
function sfxFlip() {
  try { const c = getCtx(); if (!c) return;
    note(c, 0, 740, 0.07, 0.08, 'triangle');
  } catch (e) { /* no-op */ }
}
function sfxFanfare() {
  try { const c = getCtx(); if (!c) return;
    const seq = [[0, 523], [0.16, 659], [0.32, 784], [0.5, 1047]];
    seq.forEach(([t, f]) => note(c, t, f, 0.3, 0.15, 'triangle'));
    note(c, 0.72, 1047, 0.7, 0.17, 'triangle');
    note(c, 0.72, 784,  0.7, 0.10, 'sine');
  } catch (e) { /* no-op */ }
}
function sfxFestive() {
  try { const c = getCtx(); if (!c) return;
    const mel = [523, 659, 784, 659, 880, 784, 659, 523, 587, 698, 880, 698, 1047, 880, 784, 659, 523, 659, 784, 880, 1047, 1047];
    mel.forEach((f, i) => note(c, 0.2 + i * 0.24, f, 0.26, 0.11, 'triangle'));
    const bass = [262, 196, 220, 262, 196, 220, 262, 262];
    bass.forEach((f, i) => note(c, 0.2 + i * 0.66, f, 0.5, 0.05, 'sine'));
  } catch (e) { /* no-op */ }
}

// ============================================================
// OVOZLI XABAR — LMS TTS bo'lsa <audio>, bo'lmasa Web Speech
// (uz -> tr -> ru -> en). Avtoplay bloklansa — jestda qayta.
// ============================================================
const pickVoice = (synth) => {
  const vs = synth.getVoices() || [];
  return (
    vs.find(v => /^uz/i.test(v.lang)) ||
    vs.find(v => /^tr/i.test(v.lang)) ||
    vs.find(v => /^ru/i.test(v.lang)) ||
    vs.find(v => /^en/i.test(v.lang)) ||
    vs[0] || null
  );
};

// Foydalanuvchi karnaychani o'chirganini butun sahifa biladi:
// o'chiq bo'lsa sanoq/xabarlar aytilmaydi va o'yin ovozni KUTMAY ishlayveradi.
let uiMuted = false;

// Foydalanuvchi jesti/ta'sirisiz DARHOL aytish — sanoq raqamlari va
// "kartochkalar yopildi" kabi xabarlarni HARAKAT bilan bir vaqtda aytadi.
function speakNow(text) {
  if (uiMuted) return;
  try {
    const base = ttsConfig.ttsApiBase;
    if (base) {
      const a = new Audio(buildTtsUrl(base, text, ttsConfig.voiceGender));
      const pr = a.play();
      if (pr && pr.catch) pr.catch(() => { /* no-op */ });
      return;
    }
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(synth);
    if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'uz-UZ'; }
    u.rate = 0.95; u.pitch = 1.05;
    synth.speak(u);
  } catch (e) { /* no-op */ }
}

// Sahifa ochilganda avto gapiradi (delayMs = null — faqat teginishda).
function useVoice(text, delayMs = 120) {
  const speakRef = useRef(null);
  const stopRef = useRef(null);
  const speakingRef = useRef(null);
  const [startedUi, setStartedUi] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !text) return undefined;
    let cancelled = false;
    let audioEl = null;
    let started = false;
    let muted = false;
    uiMuted = false;                 // yangi sahifa — ovoz qaytadan yoniq
    let armed = false;
    setStartedUi(false);
    const markStarted = () => { started = true; setStartedUi(true); };

    const speakWS = () => {
      const synth = window.speechSynthesis;
      if (!synth) return;
      let spoken = false;
      const doSpeak = () => {
        if (cancelled || spoken) return;
        spoken = true;
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const v = pickVoice(synth);
        if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = 'uz-UZ'; }
        u.rate = 0.95; u.pitch = 1.05;
        u.onstart = markStarted;
        setTimeout(() => { try { synth.speak(u); } catch (e) { /* no-op */ } }, 60);
      };
      if ((synth.getVoices() || []).length === 0) {
        const once = () => { synth.removeEventListener('voiceschanged', once); doSpeak(); };
        synth.addEventListener('voiceschanged', once);
        setTimeout(doSpeak, 500);
      } else {
        doSpeak();
      }
    };

    const speak = () => {
      if (cancelled || muted) return;
      const base = ttsConfig.ttsApiBase;
      if (base) {
        try { if (audioEl) audioEl.pause(); } catch (e) { /* no-op */ }
        audioEl = new Audio(buildTtsUrl(base, text, ttsConfig.voiceGender));
        audioEl.onplaying = markStarted;
        const p = audioEl.play();
        if (p && p.catch) p.catch(() => { /* bloklandi — jestda qayta */ });
        return;
      }
      speakWS();
    };
    speakRef.current = () => { muted = false; uiMuted = false; speak(); };
    stopRef.current = () => {
      muted = true;
      uiMuted = true;
      try { if (audioEl) audioEl.pause(); } catch (e) { /* no-op */ }
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* no-op */ }
    };
    speakingRef.current = () => {
      if (audioEl) return !audioEl.paused && !audioEl.ended;
      try { return !!(window.speechSynthesis && window.speechSynthesis.speaking); } catch (e) { return false; }
    };

    const resume = () => { if (armed && !started && !muted) speak(); };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
    let timers = [];
    if (delayMs === null) {
      armed = true;
    } else {
      timers = [0, 1500, 4000].map((off) =>
        setTimeout(() => { armed = true; if (!started && !muted) speak(); }, delayMs + off)
      );
    }

    return () => {
      cancelled = true;
      speakRef.current = null;
      stopRef.current = null;
      speakingRef.current = null;
      timers.forEach(clearTimeout);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      try { if (audioEl) audioEl.pause(); } catch (e) { /* no-op */ }
      try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* no-op */ }
    };
  }, [text, delayMs]);

  const replay = useCallback(() => { if (speakRef.current) speakRef.current(); }, []);
  const stop = useCallback(() => { if (stopRef.current) stopRef.current(); }, []);
  const isSpeaking = useCallback(() => (speakingRef.current ? speakingRef.current() : false), []);
  return { replay, stop, isSpeaking, started: startedUi };
}

// Ko'rsatma ovozi TUGAGACH (yoki fallbackMs dan keyin) BIR MARTA fn
// chaqiradi — shu tufayli sanoq/yopilish harakati ovozdan oldin ham,
// keyin ham emas, ayni ovoz bilan birga boshlanadi.
function useAfterVoice(voice, fn, { fallbackMs = 6000, minMs = 700 } = {}) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const doneRef = useRef(false);
  useEffect(() => {
    const t0 = Date.now();
    const iv = setInterval(() => {
      if (doneRef.current) { clearInterval(iv); return; }
      const el = Date.now() - t0;
      // karnaycha o'chirilgan bo'lsa — ovozni kutmaymiz, darhol davom etamiz
      if ((uiMuted && el > 300) ||
          (voice.started && !voice.isSpeaking() && el > minMs) ||
          el > fallbackMs) {
        doneRef.current = true;
        clearInterval(iv);
        fnRef.current();
      }
    }, 250);
    return () => clearInterval(iv);
  }, [voice.started, voice.isSpeaking]); // eslint-disable-line react-hooks/exhaustive-deps
}

// sanoq so'zlari — taymer nuqtasi o'zgargan PAYTDA aytiladi
const COUNT_WORDS = ['Uch!', 'Ikki!', 'Bir!'];

// Dumaloq karnaycha tugmasi (ikki holatli)
const VoiceButton = ({ muted, onClick, corner = 'tr' }) => (
  <button
    type="button"
    className={`d3-voice-btn ${corner !== 'tr' ? corner : ''} ${muted ? 'off' : ''}`}
    onClick={onClick}
    onPointerDown={(e) => e.stopPropagation()}
    aria-label={muted ? "Ovozni yoqish (boshidan aytadi)" : "Ovozni o'chirish"}
    title={muted ? 'Yoqish' : "O'chirish"}
  >
    {muted ? (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/>
        <line x1="23" y1="9" x2="17" y2="15"/>
        <line x1="17" y1="9" x2="23" y2="15"/>
      </svg>
    ) : (
      <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor" stroke="none"/>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>
      </svg>
    )}
  </button>
);

// O'yin sahifalari karnaychasi
const PageVoice = ({ voice, corner = 'bl' }) => {
  const [muted, setMuted] = useState(false);
  const onClick = () => {
    if (voice.isSpeaking()) { voice.stop(); setMuted(true); }
    else { voice.replay(); setMuted(false); }
  };
  return <VoiceButton corner={corner} muted={muted} onClick={onClick}/>;
};

// ============================================================
// MASKOT — ZUKKO BOYQUSH: do'mboq binafsha-jigarrang boyqush,
// juda katta quvnoq ko'zlar, quloq-popuklar, qanotida oltin
// yulduzli sehrli tayoqcha. mood: smile | cheer
// ============================================================
const OwlSVG = ({ mood = 'smile', className = '' }) => (
  <svg viewBox="0 0 200 210" className={className} aria-hidden="true">
    {/* qulog'idagi popuklar */}
    <path d="M52 38 Q42 6 70 18 Q60 26 62 40 Z" fill="#6B5FB8"/>
    <path d="M148 38 Q158 6 130 18 Q140 26 138 40 Z" fill="#6B5FB8"/>
    {/* tana */}
    <ellipse cx="100" cy="118" rx="66" ry="76" fill="#7C6FC4"/>
    <ellipse cx="100" cy="118" rx="66" ry="76" fill="none" stroke="rgba(46,42,92,0.25)" strokeWidth="3"/>
    {/* qorincha — patli naqsh */}
    <ellipse cx="100" cy="140" rx="42" ry="46" fill="#EFEAFB"/>
    <g fill="none" stroke="#C9BFEA" strokeWidth="3" strokeLinecap="round">
      <path d="M82 124 q9 8 18 0 q9 8 18 0"/>
      <path d="M78 142 q11 9 22 0 q11 9 22 0"/>
      <path d="M82 160 q9 8 18 0 q9 8 18 0"/>
    </g>
    {/* qanotlar */}
    <path d="M36 104 Q18 138 40 166 Q52 148 54 118 Z" fill="#6B5FB8"/>
    <path d="M164 104 Q182 138 160 166 Q148 148 146 118 Z" fill="#6B5FB8"/>
    {/* katta ko'zlar */}
    <circle cx="74" cy="86" r="30" fill="#FFFFFF"/>
    <circle cx="126" cy="86" r="30" fill="#FFFFFF"/>
    <circle cx="74" cy="86" r="30" fill="none" stroke="#D8D2F0" strokeWidth="3"/>
    <circle cx="126" cy="86" r="30" fill="none" stroke="#D8D2F0" strokeWidth="3"/>
    {mood === 'cheer' ? (
      <g stroke="#3D3A50" strokeWidth="6" strokeLinecap="round" fill="none">
        <path d="M60 88 q14 -16 28 0"/>
        <path d="M112 88 q14 -16 28 0"/>
      </g>
    ) : (
      <g>
        <circle cx="78" cy="88" r="13" fill="#3D3A50"/>
        <circle cx="83" cy="83" r="4.6" fill="#FFFFFF"/>
        <circle cx="122" cy="88" r="13" fill="#3D3A50"/>
        <circle cx="127" cy="83" r="4.6" fill="#FFFFFF"/>
      </g>
    )}
    {/* tumshuq */}
    <path d="M100 100 L88 114 Q100 126 112 114 Z" fill="#FFB03A"/>
    {/* yonoq qizillik */}
    <circle cx="52" cy="112" r="9" fill="#F2A9C4" opacity="0.7"/>
    <circle cx="148" cy="112" r="9" fill="#F2A9C4" opacity="0.7"/>
    {/* oyoqchalar */}
    <path d="M78 192 l-6 10 M78 192 l0 11 M78 192 l6 10" stroke="#FFB03A" strokeWidth="5" strokeLinecap="round"/>
    <path d="M122 192 l-6 10 M122 192 l0 11 M122 192 l6 10" stroke="#FFB03A" strokeWidth="5" strokeLinecap="round"/>
    {/* sehrli tayoqcha — uchida oltin yulduz */}
    <g transform="rotate(-24 168 150)">
      <rect x="164" y="118" width="8" height="52" rx="4" fill="#8A5A3C"/>
      <path d="M168 92 L175 108 L192 110 L179 121 L183 138 L168 129 L153 138 L157 121 L144 110 L161 108 Z"
        fill="#FFC23C" stroke="#E0992A" strokeWidth="2.4" strokeLinejoin="round"/>
      <circle cx="150" cy="96" r="3" fill="#FFE9A8"/>
      <circle cx="190" cy="128" r="2.6" fill="#FFE9A8"/>
    </g>
  </svg>
);

// ============================================================
// EMOJI-ART — belgini konteynerga moslab chizadi (SVG matn orqali).
// hue: rang tusini burish (bir xil emojining boshqa rangdagi "egizagi");
// rot: burish; sil: SOYA-siluet — qora emas, bolalarga do'stona yumshoq
// indigo-binafsha tus (moslashtirish o'yinlari uchun).
// ============================================================
const EmojiArt = ({ ch, hue, rot, sil }) => {
  const style = {};
  if (hue) style.filter = `hue-rotate(${hue}deg) saturate(1.15)`;
  if (sil) style.filter = 'brightness(0) invert(0.44) sepia(0.9) saturate(3) hue-rotate(205deg) brightness(0.95)';
  if (rot) style.transform = `rotate(${rot}deg)`;
  return (
    <svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true"
      style={(hue || rot || sil) ? style : undefined}>
      <text x="50" y="56" textAnchor="middle" dominantBaseline="central" fontSize="80">{ch}</text>
    </svg>
  );
};

// Oltin yulduzcha (uchuvchi + hisoblagich + sertifikat) — emoji
const GoldStar = () => <EmojiArt ch="⭐"/>;

// ============================================================
// KONFETTI — to'g'ri javob nuqtasida kichik portlash
// ============================================================
const BURST = [
  { a: 10,  d: 46, cl: '#FF5A8A' }, { a: 40,  d: 60, cl: '#FFD34D' },
  { a: 75,  d: 48, cl: '#8E5AE8' }, { a: 110, d: 62, cl: '#43C465' },
  { a: 145, d: 46, cl: '#5AC8FA' }, { a: 180, d: 58, cl: '#FF7043' },
  { a: 215, d: 48, cl: '#FFD34D' }, { a: 250, d: 62, cl: '#FF5A8A' },
  { a: 285, d: 46, cl: '#43C465' }, { a: 320, d: 58, cl: '#8E5AE8' },
  { a: 345, d: 52, cl: '#5AC8FA' }, { a: 60,  d: 40, cl: '#FF7043' },
];
const ConfettiBurst = () => (
  <span className="d3-burst" aria-hidden="true">
    {BURST.map(({ a, d, cl }, i) => {
      const rad = (a * Math.PI) / 180;
      const dx = Math.cos(rad) * d;
      const dy = Math.sin(rad) * d;
      return (
        <i key={i} style={{
          background: cl,
          '--bx': `${dx.toFixed(1)}px`,
          '--by': `${dy.toFixed(1)}px`,
          animationDelay: `${(i % 4) * 0.03}s`,
        }}/>
      );
    })}
  </span>
);

// ============================================================
// YULDUZ PARVOZI API
// ============================================================
const FlightCtx = React.createContext({ onCorrect: () => {} });
const useFlightApi = () => React.useContext(FlightCtx);

// Fisher-Yates aralashtirish
const shuffleArr = (a) => {
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
};
const randOf = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Yumshoq silkinish hooki
function useShake() {
  const [shaking, setShaking] = useState(false);
  const t = useRef(null);
  useEffect(() => () => clearTimeout(t.current), []);
  const shake = useCallback(() => {
    sfxHmm();
    setShaking(false);
    clearTimeout(t.current);
    requestAnimationFrame(() => {
      setShaking(true);
      t.current = setTimeout(() => setShaking(false), 500);
    });
  }, []);
  return [shaking, shake];
}

// ============================================================
// THEME BG — karta ichidagi fon: YAGONA lavanda gradient + xira
// emoji bezaklar (har sahifada o'ziniki, markaz bo'sh qoladi)
// ============================================================
const GAME_BG = 'linear-gradient(180deg, #F0EBFB 0%, #E8E4F8 55%, #DDD9F3 100%)';
const ThemeBg = ({ decor }) => (
  <div className="d3-theme" style={{ background: GAME_BG }} aria-hidden="true">
    {(decor || []).map((d, i) => (
      <span key={i} className="d3-theme-ic"
        style={{
          left: `${d.x}%`, top: `${d.y}%`,
          width: `clamp(${Math.round(d.s * 0.6)}px, ${d.s / 7}vw, ${d.s}px)`,
          opacity: d.o,
          transform: `translate(-50%, -50%) rotate(${d.r || 0}deg)`,
        }}>
        <EmojiArt ch={d.ch}/>
      </span>
    ))}
  </div>
);
// Umumiy bezak to'plamlari (chetlarda, xira)
const DECOR_STARS = [
  { ch: '✨', x: 6,  y: 10, s: 30, o: 0.5 },
  { ch: '⭐', x: 30, y: 5,  s: 24, o: 0.4 },
  { ch: '🌙', x: 70, y: 6,  s: 30, o: 0.4 },
  { ch: '✨', x: 93, y: 11, s: 28, o: 0.5 },
  { ch: '⭐', x: 8,  y: 92, s: 22, o: 0.4 },
  { ch: '✨', x: 40, y: 95, s: 24, o: 0.4 },
  { ch: '⭐', x: 68, y: 93, s: 20, o: 0.4 },
  { ch: '✨', x: 92, y: 92, s: 26, o: 0.5 },
];
const DECOR_CARDS = [
  { ch: '🃏', x: 7,  y: 12, s: 34, o: 0.3, r: -12 },
  { ch: '✨', x: 32, y: 6,  s: 24, o: 0.45 },
  { ch: '🦉', x: 68, y: 7,  s: 30, o: 0.35 },
  { ch: '🃏', x: 93, y: 13, s: 32, o: 0.3, r: 14 },
  { ch: '✨', x: 10, y: 93, s: 24, o: 0.45 },
  { ch: '⭐', x: 50, y: 95, s: 22, o: 0.4 },
  { ch: '✨', x: 90, y: 92, s: 26, o: 0.45 },
];

// ============================================================
// PAGE SHELL — kontent + futer (Orqaga / Keyingi)
// ============================================================
const PageShell = ({ children, onBack, onNext, nextOk }) => (
  <div className="d3-page fade-up">
    {children}
    <div className="d3-footer">
      <button type="button" className="d3-nav-back" onClick={onBack}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M19 12H5M11 6l-6 6 6 6"/>
        </svg>
        Orqaga
      </button>
      <button type="button" className="d3-nav-next" disabled={!nextOk} onClick={onNext}>
        Keyingi
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6"/>
        </svg>
      </button>
    </div>
  </div>
);

// Konfetti yomg'iri (motivatsiya / sertifikat)
const RAIN = [
  { x: 4,  d: 0,   c: '#FF5A8A' }, { x: 12, d: 1.4, c: '#FFD34D' },
  { x: 22, d: 0.6, c: '#8E5AE8' }, { x: 30, d: 2.0, c: '#43C465' },
  { x: 40, d: 0.2, c: '#5AC8FA' }, { x: 48, d: 1.7, c: '#FF7043' },
  { x: 58, d: 0.9, c: '#FFD34D' }, { x: 66, d: 2.3, c: '#FF5A8A' },
  { x: 76, d: 0.4, c: '#43C465' }, { x: 84, d: 1.2, c: '#8E5AE8' },
  { x: 92, d: 1.9, c: '#5AC8FA' }, { x: 97, d: 0.7, c: '#FF7043' },
];

// ============================================================
// MEMORI DVIJOKI — klassik juftlik o'yini.
// cfg: { pairs (nechta juftlik), cols, pool (emoji zaxirasi),
//        voice, decor, peekMs? }
// Oqim: kartalar 2.5 s OCHIQ (bola eslab qoladi) -> ketma-ket yopiladi ->
// bola ikkitadan ochadi: mos kelsa ochiq qoladi (yashil) + ⭐;
// mos kelmasa ikkalasi ~0.9 s dan keyin yana yopiladi + "hmm".
// Har juftlik uchun 1 yulduz; hammasi ochilgach avto-o'tish.
// ============================================================
const MEM_POOL = ['🍎', '🐶', '⚽', '🎈', '🐱', '🍌', '🚗', '⭐', '🦋', '🍓', '🐤', '🧸', '🍦', '🌸', '🐟', '🚀'];

const MemoryPage = ({ cfg, onBack, onNext }) => {
  const voice = useVoice(cfg.voice);
  const { onCorrect } = useFlightApi();
  // har kirganda: zaxiradan tasodifiy emojilar + kartalar aralashadi
  const [cards] = useState(() => {
    const chs = shuffleArr([...(cfg.pool || MEM_POOL)]).slice(0, cfg.pairs);
    return shuffleArr(chs.flatMap((ch) => [{ ch }, { ch }])).map((c, i) => ({ ...c, id: i }));
  });
  const [covered, setCovered] = useState(() => cards.map(() => false));
  const [phase, setPhase] = useState('peek');          // peek -> play
  const [cnt, setCnt] = useState(null);                // ovoz bilan sinxron sanoq
  const [open, setOpen] = useState([]);                // hozir ochiq (0-2 ta)
  const [matched, setMatched] = useState(() => new Set());
  const [lock, setLock] = useState(false);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const setCov = (i, v) => setCovered((c) => { const n = [...c]; n[i] = v; return n; });

  // OVOZ BILAN SINXRON: ko'rsatma tugagach sanoq (raqam aytilgan paytda
  // nuqta o'zgaradi), "yopildi" deyilgan zahoti kartalar yopiladi
  useAfterVoice(voice, () => {
    COUNT_WORDS.forEach((w, k) =>
      later(() => { setCnt(3 - k); speakNow(w); }, k * 800));
    later(() => {
      setCnt(null);
      speakNow('Yopildi! Juftlarni toping!');
      cards.forEach((_, i) => later(() => { setCov(i, true); if (i % 3 === 0) sfxFlip(); }, i * 70));
      later(() => setPhase('play'), cards.length * 70 + 400);
    }, 2400);
  });

  const allDone = matched.size === cards.length;

  const pick = (i, el) => {
    if (phase !== 'play' || lock || matched.has(i) || open.includes(i)) return;
    sfxFlip();
    setCov(i, false);
    const nowOpen = [...open, i];
    setOpen(nowOpen);
    if (nowOpen.length < 2) return;
    const [a, b] = nowOpen;
    if (cards[a].ch === cards[b].ch) {
      // JUFTLIK TOPILDI
      voice.stop();
      const next = new Set(matched); next.add(a); next.add(b);
      setMatched(next);
      setOpen([]);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      const last = next.size === cards.length;
      onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, last);
      if (last) later(onNext, 2200);
    } else {
      // mos emas — karta yumshoq silkinadi, ikkalasi yana yopiladi
      setLock(true);
      later(() => {
        shake();
        setCov(a, true); setCov(b, true);
        setOpen([]);
        setLock(false);
      }, 900);
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={allDone}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={cfg.decor || DECOR_CARDS}/>
        {/* juftliklar hisobi */}
        <div className="d3-count-dots" aria-label={`${matched.size / 2} / ${cfg.pairs} juftlik topildi`}>
          {Array.from({ length: cfg.pairs }, (_, i) => (
            <span key={i} className={`d3-count-dot ${i < matched.size / 2 ? 'on' : ''}`}>
              {i < matched.size / 2 ? '✓' : ''}
            </span>
          ))}
        </div>
        <div className={`d3-mem-grid ${cfg.big ? 'big' : ''}`}
          style={{ gridTemplateColumns: `repeat(${cfg.cols}, var(--memw))` }}>
          {cards.map((c, i) => (
            <button key={c.id} type="button"
              className={`d3-mem-cell ${covered[i] ? 'cov' : ''} ${matched.has(i) ? 'ok' : ''}`}
              onClick={(e) => pick(i, e.currentTarget)}
              disabled={phase !== 'play' || matched.has(i)}
              aria-label={covered[i] ? 'yopiq kartochka' : c.ch}>
              <span className="d3-mem-inner">
                <span className="d3-mem-face front">{c.ch}</span>
                <span className="d3-mem-face back">✨</span>
              </span>
              {matched.has(i) && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        {phase === 'peek' && <div className="d3-peek-hint" aria-hidden="true">Yodlab oling! 👀</div>}
        {cnt !== null && (
          <div className="d3-count-dots" aria-label={`${cnt} soniya qoldi`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`d3-count-dot ${i < cnt ? 'on timer' : ''}`}/>
            ))}
          </div>
        )}
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// Memori sahifalari konfiguratsiyalari (murakkablik asta oshadi)
const MEM_VOICE_BASE = "Kartochkalarni eslab qoling!";
const CFG_MEM_2 = {
  pairs: 2, cols: 2, big: true,
  voice: "Memori o'yini! " + MEM_VOICE_BASE,
  decor: DECOR_CARDS,
};
const CFG_MEM_3 = {
  pairs: 3, cols: 3, big: true,
  voice: MEM_VOICE_BASE + " Uchta juftlik bor!",
  decor: DECOR_STARS,
};
const CFG_MEM_4 = {
  pairs: 4, cols: 4,
  voice: MEM_VOICE_BASE + " To'rtta juftlik!",
  decor: DECOR_CARDS,
};
// o'xshash ko'rinishdagi juftliklar — qiyinroq (it-bo'ri-tulki yoki mushuk-yo'lbars-sher)
const CFG_MEM_SIMILAR = {
  pairs: 3, cols: 3, big: true,
  pool: randOf([['🐶', '🐺', '🦊'], ['🐱', '🐯', '🦁'], ['🐤', '🐔', '🦆']]),
  voice: "Ehtiyot bo'ling — juda o'xshash! Eslab qoling!",
  decor: DECOR_STARS,
};
const CFG_MEM_5 = {
  pairs: 5, cols: 5,
  voice: MEM_VOICE_BASE + " Beshta juftlik!",
  decor: DECOR_CARDS,
};
// yakuniy katta memori — 6 juftlik, 12 kartochka
const CFG_MEM_FINAL = {
  pairs: 6, cols: 4,
  voice: "Yakuniy katta memori! " + MEM_VOICE_BASE,
  decor: DECOR_STARS,
};

// ============================================================
// "BIR XIL IKKITASINI TOP" DVIJOKI — ochiq kartalar orasidan juftlik.
// cfg: { build() -> { items:[{ch,hue?,pid,label}], pairs }, cols, voice }
// Bola bittasini bosadi (binafsha halqa) -> juftini bosadi:
// to'g'ri -> ikkalasi yashil + konfetti + ⭐; noto'g'ri -> silkinish.
// pairs > 1 bo'lsa (paypoqlar) barcha juftliklar topilguncha davom etadi.
// ============================================================
const MatchGridPage = ({ cfg, onBack, onNext }) => {
  const voice = useVoice(cfg.voice);
  const { onCorrect } = useFlightApi();
  const [{ items, pairs }] = useState(cfg.build);
  const [sel, setSel] = useState(null);
  const [matched, setMatched] = useState(() => new Set());
  const [badPair, setBadPair] = useState([]);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const doneCount = matched.size / 2;
  const allDone = doneCount === pairs;

  const pick = (i, el) => {
    if (allDone || matched.has(i)) return;
    if (sel === null) { setSel(i); return; }
    if (sel === i) { setSel(null); return; }
    const a = items[sel]; const b = items[i];
    const first = sel;
    setSel(null);
    if (a.pid === b.pid) {
      voice.stop();
      const next = new Set(matched); next.add(first); next.add(i);
      setMatched(next);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      const last = next.size / 2 === pairs;
      onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, last);
      if (last) later(onNext, 2100);
    } else {
      shake();
      setBadPair([]);
      requestAnimationFrame(() => {
        setBadPair([first, i]);
        later(() => setBadPair([]), 500);
      });
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={allDone}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={cfg.decor || DECOR_STARS}/>
        {pairs > 1 && (
          <div className="d3-count-dots" aria-label={`${doneCount} / ${pairs} juftlik topildi`}>
            {Array.from({ length: pairs }, (_, i) => (
              <span key={i} className={`d3-count-dot ${i < doneCount ? 'on' : ''}`}>
                {i < doneCount ? '✓' : ''}
              </span>
            ))}
          </div>
        )}
        <div className="d3-pair-grid" style={{ gridTemplateColumns: `repeat(${cfg.cols}, var(--pw))` }}>
          {items.map((it, i) => (
            <button key={i} type="button"
              className={`d3-pair-cell ${sel === i ? 'sel' : ''} ${matched.has(i) ? 'ok' : ''} ${badPair.includes(i) ? 'd3-shake' : ''}`}
              onClick={(e) => pick(i, e.currentTarget)}
              disabled={matched.has(i)}
              aria-label={it.label || it.ch}>
              <span className="d3-pair-emoji"><EmojiArt ch={it.ch} hue={it.hue}/></span>
              {matched.has(i) && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// --- 2-sahifa: 4 katak (2×2), juftlik + 2 o'xshash chalg'ituvchi ---
const WARM_SETS = [
  { p: '🍎', o: ['🍏', '🍊'] },
  { p: '🐶', o: ['🐱', '🦊'] },
  { p: '⚽', o: ['🏀', '🏈'] },
  { p: '🚗', o: ['🚕', '🚌'] },
  { p: '🍓', o: ['🍒', '🍑'] },
];
const CFG_WARM = {
  cols: 2,
  voice: "Ikkita bir xil kartochkani toping!",
  build: () => {
    const s = randOf(WARM_SETS);
    return {
      pairs: 1,
      items: shuffleArr([
        { ch: s.p, pid: 'pair' }, { ch: s.p, pid: 'pair' },
        { ch: s.o[0], pid: 'x1' }, { ch: s.o[1], pid: 'x2' },
      ]),
    };
  },
};
// --- 3-sahifa: 6 katak, juftlik o'xshash hayvonlar orasida ---
const SIX_SETS = [
  { p: '🐶', o: ['🐱', '🦊', '🐺', '🐻'] },
  { p: '🐱', o: ['🐯', '🦁', '🐶', '🦊'] },
  { p: '🍎', o: ['🍑', '🍒', '🍅', '🍓'] },
  { p: '🐤', o: ['🐔', '🦆', '🐧', '🦜'] },
];
const CFG_SIX = {
  cols: 3,
  voice: "Diqqat — faqat ikkitasi bir xil! O'shalarni toping!",
  build: () => {
    const s = randOf(SIX_SETS);
    return {
      pairs: 1,
      items: shuffleArr([
        { ch: s.p, pid: 'pair' }, { ch: s.p, pid: 'pair' },
        ...s.o.map((ch, i) => ({ ch, pid: `x${i}` })),
      ]),
    };
  },
};
// --- 7-sahifa: 8 ta ARALASH rang-barang narsa — ikkitasi mutlaqo bir xil
// (bir xil narsa + bir xil rang); qolganlari har xil narsalar, har xil
// tuslarda. Har kirganda narsalar ham, ranglar ham almashadi. ---
const HUE_POOL = ['🎈', '🐠', '🦋', '🚗', '⭐', '🍭', '🐸', '🧸'];
const CFG_HUE = {
  cols: 4,
  voice: "Hammasi rang-barang! Ikkita mutlaqo bir xilini toping!",
  build: () => {
    const pool = shuffleArr([...HUE_POOL]).slice(0, 7);
    const hues = shuffleArr([0, 50, 110, 170, 230, 290, 330]);
    const pairCh = pool[0];
    const pairHue = hues[0];
    return {
      pairs: 1,
      items: shuffleArr([
        { ch: pairCh, hue: pairHue, pid: 'pair' },
        { ch: pairCh, hue: pairHue, pid: 'pair' },
        ...pool.slice(1).map((ch, i) => ({ ch, hue: hues[i + 1], pid: `x${i}` })),
      ]),
    };
  },
};
// --- 13-sahifa: 8 katak, juftlik 6 xil narsalar orasida (qiyinroq) ---
const CFG_EIGHT = {
  cols: 4,
  voice: "Ikkita bir xilini toping!",
  build: () => {
    const pool = shuffleArr([...MEM_POOL]);
    const p = pool[0];
    return {
      pairs: 1,
      items: shuffleArr([
        { ch: p, pid: 'pair' }, { ch: p, pid: 'pair' },
        ...pool.slice(1, 7).map((ch, i) => ({ ch, pid: `x${i}` })),
      ]),
    };
  },
};
// ============================================================
// 18-sahifa: "SONI BO'YICHA JUFTLIK" — sanash orqali moslashtirish!
// 6 ta ochiq kartochka: birida BITTA, birida IKKITA, birida UCHTA narsa
// (har son IKKI kartochkada, lekin RASMLARI HAR XIL — juftlik faqat
// SON bo'yicha!). Bola sanaydi va bir xil sondagi kartochkalarni
// juftlab beradi:
//   to'g'ri (soni teng) -> ikkalasi yashil + konfetti + ⭐ (har juftlikka);
//   noto'g'ri -> silkinish + "hmm", cheklovsiz urinish.
// 3 juftlik ham topilgach — avto-o'tish.
// Har kirganda: rasmlar tasodifiy, joylashuv aralash.
// ============================================================
const COUNT_VOICE = "Soniga qarang! Bir xil sondagilarni juftlang!";
const buildCountRound = () => {
  const pool = shuffleArr([...MEM_POOL]).slice(0, 6);
  return shuffleArr([
    { n: 1, ch: pool[0] }, { n: 1, ch: pool[1] },
    { n: 2, ch: pool[2] }, { n: 2, ch: pool[3] },
    { n: 3, ch: pool[4] }, { n: 3, ch: pool[5] },
  ]);
};

const CountPairPage = ({ onBack, onNext }) => {
  const voice = useVoice(COUNT_VOICE);
  const { onCorrect } = useFlightApi();
  const [items] = useState(buildCountRound);
  const [sel, setSel] = useState(null);
  const [matched, setMatched] = useState(() => new Set());
  const [badPair, setBadPair] = useState([]);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const doneCount = matched.size / 2;
  const allDone = doneCount === 3;

  const pick = (i, el) => {
    if (allDone || matched.has(i)) return;
    if (sel === null) { setSel(i); return; }
    if (sel === i) { setSel(null); return; }
    const first = sel;
    setSel(null);
    if (items[first].n === items[i].n) {
      voice.stop();
      const next = new Set(matched); next.add(first); next.add(i);
      setMatched(next);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      const last = next.size / 2 === 3;
      onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, last);
      if (last) later(onNext, 2100);
    } else {
      shake();
      setBadPair([]);
      requestAnimationFrame(() => {
        setBadPair([first, i]);
        later(() => setBadPair([]), 500);
      });
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={allDone}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={DECOR_CARDS}/>
        <div className="d3-peek-hint" aria-live="polite">
          Soni bir xil juftliklarni toping! 🔢
        </div>
        <div className="d3-count-dots" aria-label={`${doneCount} / 3 juftlik topildi`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`d3-count-dot ${i < doneCount ? 'on' : ''}`}>
              {i < doneCount ? '✓' : ''}
            </span>
          ))}
        </div>
        <div className="d3-pair-grid" style={{ gridTemplateColumns: 'repeat(3, var(--pw))' }}>
          {items.map((it, i) => (
            <button key={i} type="button"
              className={`d3-pair-cell ${sel === i ? 'sel' : ''} ${matched.has(i) ? 'ok' : ''} ${badPair.includes(i) ? 'd3-shake' : ''}`}
              onClick={(e) => pick(i, e.currentTarget)}
              disabled={matched.has(i)}
              aria-label={`${it.n} ta ${it.ch}`}>
              <span className={`d3-cnt-cluster n${it.n}`}>
                {Array.from({ length: it.n }, (_, k) => (
                  <span key={k} className="d3-cnt-emoji"><EmojiArt ch={it.ch}/></span>
                ))}
              </span>
              {matched.has(i) && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// ============================================================
// "EGIZAGINI TOP" DVIJOKI — tepada NAMUNA, pastda 4 variant:
// bittasi aynan bir xil, qolganlari o'xshash (boshqa tusda).
// TwinCore — mini-testda ham qayta ishlatiladi.
// ============================================================
const TWIN_POOL = ['🎈', '🐠', '🦋', '🚗', '🍭', '⭐', '🐸', '🧸'];
const buildTwinRound = () => {
  const ch = randOf(TWIN_POOL);
  const hues = shuffleArr([55, 130, 210, 300]);
  return {
    ch,
    options: shuffleArr([
      { ch, hue: 0, ok: true },
      { ch, hue: hues[0] },
      { ch, hue: hues[1] },
      { ch, hue: hues[2] },
    ]),
  };
};

const TwinCore = ({ round, onSolved }) => {
  const [solved, setSolved] = useState(false);
  const [shakeIdx, setShakeIdx] = useState(null);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const pick = (opt, i, el) => {
    if (solved) return;
    if (opt.ok) {
      setSolved(true);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      later(() => onSolved({ x: r.left + r.width / 2, y: r.top + r.height / 2 }), 100);
    } else {
      shake();
      setShakeIdx(null);
      requestAnimationFrame(() => {
        setShakeIdx(i);
        later(() => setShakeIdx(null), 500);
      });
    }
  };

  return (
    <div className={`d3-twin-wrap ${shaking ? 'd3-shake' : ''}`}>
      {/* namuna — katta, binafsha ramkali */}
      <div className="d3-twin-sample">
        <span className="d3-twin-sample-cell">
          <EmojiArt ch={round.ch}/>
        </span>
        <span className="d3-twin-hint" aria-hidden="true">🔍</span>
      </div>
      {/* 4 variant */}
      <div className="d3-twin-opts">
        {round.options.map((opt, i) => (
          <button key={i} type="button"
            className={`d3-pair-cell ${solved && opt.ok ? 'ok' : ''} ${shakeIdx === i ? 'd3-shake' : ''}`}
            disabled={solved}
            onClick={(e) => pick(opt, i, e.currentTarget)}
            aria-label="variant">
            <span className="d3-pair-emoji"><EmojiArt ch={opt.ch} hue={opt.hue}/></span>
            {solved && opt.ok && <ConfettiBurst/>}
          </button>
        ))}
      </div>
    </div>
  );
};

// ============================================================
// 12-sahifa: "YASHIRINGAN JUFTLIKNI ESLAB TOP" — memori va
// "o'xshashlar orasidan ikkita bir xilini top"ning birikmasi.
// 6 ta kartochka OCHIQ ko'rinadi (4 tasi har xil, IKKITASI bir xil) —
// bola 3 soniya yodlab oladi (taymer nuqtalari) -> hammasi flip bilan
// yopiladi -> endi bola XOTIRADAN o'sha ikkita bir xil kartochka
// qayerda turganini eslab, aynan ularni ochishi kerak:
//   to'g'ri kartochka -> ochilib qoladi (binafsha halqa), ikkinchisi
//   ham topilgach ikkalasi yashil + konfetti + ⭐ + avto-o'tish;
//   noto'g'ri -> 1 soniya ochiq turadi (bola ko'rib qoladi), yana
//   yopiladi + silkinish + "hmm", cheklovsiz urinish.
// Har kirganda: narsalar ham, juftlik ham, joylashuv ham tasodifiy.
// ============================================================
const HPAIR_VOICE = "Ikkitasi bir xil! Qayerdaligini eslab qoling!";
const buildHPairRound = () => {
  const pool = shuffleArr([...MEM_POOL]).slice(0, 5);
  const pairCh = pool[0];
  return {
    pairCh,
    cards: shuffleArr([
      { ch: pairCh }, { ch: pairCh },
      ...pool.slice(1).map((ch) => ({ ch })),
    ]),
  };
};

const HiddenPairPage = ({ onBack, onNext }) => {
  const voice = useVoice(HPAIR_VOICE);
  const { onCorrect } = useFlightApi();
  const [{ pairCh, cards }] = useState(buildHPairRound);
  const [covered, setCovered] = useState(() => cards.map(() => false));
  const [phase, setPhase] = useState('show');   // show -> quiz
  const [dots, setDots] = useState(3);
  const [found, setFound] = useState(() => new Set());
  const [peek, setPeek] = useState(null);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const setCov = (i, v) => setCovered((c) => { const n = [...c]; n[i] = v; return n; });
  const solved = found.size === 2;

  // OVOZ BILAN SINXRON: sanoq -> "yopildi" bilan bir vaqtda yopilish
  useAfterVoice(voice, () => {
    COUNT_WORDS.forEach((w, k) =>
      later(() => { setDots(3 - k); speakNow(w); }, k * 800));
    later(() => {
      setDots(0);
      speakNow("Yopildi! O'sha ikkitasini toping!");
      cards.forEach((_, i) => later(() => { setCov(i, true); if (i % 2 === 0) sfxFlip(); }, i * 80));
      later(() => setPhase('quiz'), cards.length * 80 + 400);
    }, 2400);
  });

  const pick = (i, el) => {
    if (phase !== 'quiz' || solved || found.has(i) || peek !== null) return;
    if (cards[i].ch === pairCh) {
      sfxFlip();
      setCov(i, false);
      const next = new Set(found); next.add(i);
      setFound(next);
      if (next.size === 2) {
        voice.stop();
        sfxDingDing();
        const r = el.getBoundingClientRect();
        onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, true);
        later(onNext, 2100);
      }
    } else {
      // xato: kartochka 1 soniya ochiq qoladi — bola ichini ko'rib qoladi
      setCov(i, false);
      setPeek(i);
      shake();
      later(() => { setCov(i, true); setPeek(null); }, 1000);
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={solved}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={DECOR_CARDS}/>
        <div className="d3-peek-hint" aria-live="polite">
          {phase === 'show'
            ? <>Yodlab oling — ikkitasi bir xil! 👀</>
            : <>Bir xil ikkitasi qayerda edi? 🔍</>}
        </div>
        <div className="d3-mem-grid big" style={{ gridTemplateColumns: 'repeat(3, var(--memw))' }}>
          {cards.map((c, i) => (
            <button key={i} type="button"
              className={`d3-mem-cell ${covered[i] ? 'cov' : ''} ${solved && found.has(i) ? 'ok' : ''} ${!solved && found.has(i) ? 'sel' : ''}`}
              onClick={(e) => pick(i, e.currentTarget)}
              disabled={phase !== 'quiz' || found.has(i)}
              aria-label={covered[i] ? 'yopiq kartochka' : c.ch}>
              <span className="d3-mem-inner">
                <span className="d3-mem-face front">{c.ch}</span>
                <span className="d3-mem-face back">✨</span>
              </span>
              {solved && found.has(i) && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        {phase === 'show' ? (
          <div className="d3-count-dots" aria-label={`${dots} soniya qoldi`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`d3-count-dot ${i < dots ? 'on timer' : ''}`}/>
            ))}
          </div>
        ) : (
          <div className="d3-count-dots" aria-label={`${found.size} / 2 topildi`}>
            {[0, 1].map((i) => (
              <span key={i} className={`d3-count-dot ${i < found.size ? 'on' : ''}`}>
                {i < found.size ? '✓' : ''}
              </span>
            ))}
          </div>
        )}
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// 15-sahifa: MINI-TEST — 3 ta egizak raundi ketma-ket (bosqich doirachalari)
const MINI_VOICES = [
  "Tepadagi rasmning egizagini pastdan toping!",
  "Zo'r! Endi ikkinchisi!",
  "Ajoyib! Oxirgisi!",
];
const MiniTwinTestPage = ({ onBack, onNext }) => {
  const { onCorrect } = useFlightApi();
  const [roundIdx, setRoundIdx] = useState(0);
  const [round, setRound] = useState(buildTwinRound);
  const [doneCount, setDoneCount] = useState(0);
  const voice = useVoice(MINI_VOICES[roundIdx]);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const allDone = doneCount === 3;

  const solved = (pt) => {
    voice.stop();
    const n = doneCount + 1;
    setDoneCount(n);
    onCorrect(pt, n === 3);
    if (n < 3) {
      timers.current.push(setTimeout(() => { setRound(buildTwinRound()); setRoundIdx(n); }, 1700));
    } else {
      timers.current.push(setTimeout(onNext, 2100));
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={allDone}>
      <div className="d3-card">
        <ThemeBg decor={DECOR_CARDS}/>
        <div className="d3-count-dots" aria-label={`${doneCount} / 3 bosqich bajarildi`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={`d3-count-dot ${i < doneCount ? 'on' : ''}`}>
              {i < doneCount ? '✓' : i + 1}
            </span>
          ))}
        </div>
        <TwinCore key={roundIdx} round={round} onSolved={solved}/>
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// ============================================================
// 8-sahifa: "SOYASINI TOP" — tepada qora SOYA, pastda 4 rasm:
// qaysi biri shu soyaga mos? (shakl bo'yicha moslashtirish)
// ============================================================
const SIL_POOL = ['🐘', '🦒', '🦋', '🚀', '🌵', '☂️', '🐟', '✈️', '🎸', '🐢'];
const buildSilRound = () => {
  const pool = shuffleArr([...SIL_POOL]).slice(0, 4);
  const target = pool[0];
  return { target, options: shuffleArr([...pool]) };
};
const SIL_VOICE = "Bu kimning soyasi? Pastdan topib bering!";
const SilhouettePage = ({ onBack, onNext }) => {
  const voice = useVoice(SIL_VOICE);
  const { onCorrect } = useFlightApi();
  const [{ target, options }] = useState(buildSilRound);
  const [solved, setSolved] = useState(false);
  const [shakeIdx, setShakeIdx] = useState(null);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const pick = (ch, i, el) => {
    if (solved) return;
    if (ch === target) {
      voice.stop();
      setSolved(true);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, true);
      later(onNext, 2100);
    } else {
      shake();
      setShakeIdx(null);
      requestAnimationFrame(() => {
        setShakeIdx(i);
        later(() => setShakeIdx(null), 500);
      });
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={solved}>
      <div className={`d3-card d3-sil-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={DECOR_STARS}/>
        {/* soya-namuna: topilgach rangli asliga aylanadi */}
        <div className="d3-twin-sample">
          <span className={`d3-twin-sample-cell ${solved ? 'won' : 'shadow'}`}>
            <EmojiArt ch={target} sil={!solved}/>
          </span>
          {!solved && <span className="d3-twin-hint" aria-hidden="true">❔</span>}
        </div>
        <div className="d3-twin-opts">
          {options.map((ch, i) => (
            <button key={ch} type="button"
              className={`d3-pair-cell ${solved && ch === target ? 'ok' : ''} ${shakeIdx === i ? 'd3-shake' : ''}`}
              disabled={solved}
              onClick={(e) => pick(ch, i, e.currentTarget)}
              aria-label="variant">
              <span className="d3-pair-emoji"><EmojiArt ch={ch}/></span>
              {solved && ch === target && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// ============================================================
// 9-sahifa: "SOYAGA ULAB BER" — chap ustunda 3 rasm, o'ng ustunda
// ularning soyalari (aralash). Juft bosilsa orasida yashil chiziq.
// ============================================================
const SHADOW_VOICE = "Har rasmni o'z soyasiga ulang!";
const buildShadowRound = () => {
  const pool = shuffleArr([...SIL_POOL]).slice(0, 3);
  const left = [...pool];
  let right;
  do {
    right = shuffleArr([...pool]);
  } while (right.every((r, i) => r === left[i]));
  return { left, right };
};
const ShadowConnectPage = ({ onBack, onNext }) => {
  const voice = useVoice(SHADOW_VOICE);
  const { onCorrect } = useFlightApi();
  const [{ left, right }] = useState(buildShadowRound);
  const [sel, setSel] = useState(null);
  const [doneL, setDoneL] = useState(() => new Set());
  const [doneR, setDoneR] = useState(() => new Set());
  const [lines, setLines] = useState([]);
  const [shakePair, setShakePair] = useState(null);
  const [shaking, shake] = useShake();
  const wrapRef = useRef(null);
  const cellRefs = useRef({});
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const allDone = doneL.size === left.length;

  const addLine = (li, ri) => {
    const wrap = wrapRef.current;
    const a = cellRefs.current[`L-${li}`];
    const b = cellRefs.current[`R-${ri}`];
    if (!wrap || !a || !b) return { x: 0, y: 0 };
    const w = wrap.getBoundingClientRect();
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    setLines((ls) => [...ls, {
      x1: ((ra.right - w.left) / w.width) * 100,
      y1: ((ra.top + ra.height / 2 - w.top) / w.height) * 100,
      x2: ((rb.left - w.left) / w.width) * 100,
      y2: ((rb.top + rb.height / 2 - w.top) / w.height) * 100,
    }]);
    return { x: (ra.right + rb.left) / 2, y: (ra.top + ra.height / 2 + rb.top + rb.height / 2) / 2 };
  };

  const pick = (side, idx) => {
    if (allDone) return;
    if (side === 'L' && doneL.has(idx)) return;
    if (side === 'R' && doneR.has(idx)) return;
    if (!sel || sel.side === side) { setSel({ side, idx }); return; }
    const li = side === 'L' ? idx : sel.idx;
    const ri = side === 'R' ? idx : sel.idx;
    setSel(null);
    if (left[li] === right[ri]) {
      voice.stop();
      const nextL = new Set(doneL); nextL.add(li); setDoneL(nextL);
      setDoneR((s) => { const n = new Set(s); n.add(ri); return n; });
      const pt = addLine(li, ri);
      sfxDingDing();
      const last = nextL.size === left.length;
      onCorrect(pt, last);
      if (last) later(onNext, 2100);
    } else {
      shake();
      setShakePair(null);
      requestAnimationFrame(() => {
        setShakePair([`L-${li}`, `R-${ri}`]);
        later(() => setShakePair(null), 500);
      });
    }
  };

  const cell = (side, idx, ch, sil) => {
    const key = `${side}-${idx}`;
    const done = side === 'L' ? doneL.has(idx) : doneR.has(idx);
    const isSel = sel && sel.side === side && sel.idx === idx;
    return (
      <button key={key} type="button"
        ref={(el) => { cellRefs.current[key] = el; }}
        className={`d3-pair-cell ${isSel ? 'sel' : ''} ${done ? 'ok' : ''} ${shakePair && shakePair.includes(key) ? 'd3-shake' : ''}`}
        disabled={done}
        onClick={() => pick(side, idx)}
        aria-label={sil ? 'soya' : ch}>
        <span className="d3-pair-emoji"><EmojiArt ch={ch} sil={sil}/></span>
      </button>
    );
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={allDone}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={DECOR_STARS}/>
        <div className="d3-connect-wrap" ref={wrapRef}>
          <svg className="d3-connect-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {lines.map((l, i) => (
              <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2}
                pathLength="1" vectorEffect="non-scaling-stroke"/>
            ))}
          </svg>
          <div className="d3-connect-col">
            {left.map((ch, i) => cell('L', i, ch, false))}
          </div>
          <div className="d3-connect-col">
            {right.map((ch, i) => cell('R', i, ch, true))}
          </div>
        </div>
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// ============================================================
// 17-sahifa: BONUS — "NIMA O'ZGARDI?" (yodlash + solishtirish).
// 4 ta kartochka ochiq ko'rinadi (3 soniya, taymer nuqtalari) ->
// hammasi flip bilan yopiladi -> qayta ochilganda BITTASI boshqa
// narsaga almashib qolgan! Bola xotirasidagi manzara bilan hozirgisini
// SOLISHTIRIB, o'zgargan kartochkani topadi:
//   to'g'ri -> yashil ramka + konfetti + ⭐ + avto-o'tish;
//   noto'g'ri -> silkinish + "hmm", cheklovsiz urinish.
// Har kirganda: narsalar, qaysi biri almashishi va yangi narsa tasodifiy.
// ============================================================
const CHANGE_VOICE = "Kartochkalarni eslab qoling!";
const buildChangeRound = () => {
  const pool = shuffleArr([...MEM_POOL]);
  const items = pool.slice(0, 4);
  const changedIdx = Math.floor(Math.random() * 4);
  const newCh = pool[4];                       // asl to'rtlikda yo'q narsa
  return { items, changedIdx, newCh };
};

const WhatChangedPage = ({ onBack, onNext }) => {
  const voice = useVoice(CHANGE_VOICE);
  const { onCorrect } = useFlightApi();
  const [{ items, changedIdx, newCh }] = useState(buildChangeRound);
  const [shown, setShown] = useState(items);           // hozir ko'rinayotgan to'plam
  const [covered, setCovered] = useState(() => items.map(() => false));
  const [phase, setPhase] = useState('show');          // show -> swap -> quiz
  const [dots, setDots] = useState(3);
  const [solved, setSolved] = useState(false);
  const [shakeIdx, setShakeIdx] = useState(null);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const setCov = (i, v) => setCovered((c) => { const n = [...c]; n[i] = v; return n; });

  // OVOZ BILAN SINXRON: sanoq -> "yopildi" bilan yopilish -> almashinuv ->
  // qayta ochilganda "voy, bittasi almashdi!" aytiladi
  useAfterVoice(voice, () => {
    COUNT_WORDS.forEach((w, k) =>
      later(() => { setDots(3 - k); speakNow(w); }, k * 800));
    later(() => {
      setDots(0);
      setPhase('swap');
      speakNow('Kartochkalar yopildi!');
      items.forEach((_, i) => later(() => { setCov(i, true); sfxFlip(); }, i * 90));
      // yopiq holatda almashtiramiz
      later(() => {
        setShown(items.map((ch, i) => (i === changedIdx ? newCh : ch)));
      }, items.length * 90 + 500);
      // qayta ochamiz — savol shu paytda yangraydi
      items.forEach((_, i) => later(() => { setCov(i, false); sfxFlip(); }, items.length * 90 + 900 + i * 90));
      later(() => {
        setPhase('quiz');
        speakNow("Voy, bittasi almashib qoldi! Qaysi biri?");
      }, items.length * 90 + 900 + items.length * 90 + 300);
    }, 2400);
  });

  const pick = (i, el) => {
    if (phase !== 'quiz' || solved) return;
    if (i === changedIdx) {
      voice.stop();
      setSolved(true);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, true);
      later(onNext, 2100);
    } else {
      shake();
      setShakeIdx(null);
      requestAnimationFrame(() => {
        setShakeIdx(i);
        later(() => setShakeIdx(null), 500);
      });
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={solved}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={DECOR_CARDS}/>
        <div className="d3-peek-hint" aria-live="polite">
          {phase === 'show' && <>Yodlab oling! 👀</>}
          {phase === 'swap' && <>Bir soniya... ✨</>}
          {phase === 'quiz' && <>Nima o'zgardi? 🔍</>}
        </div>
        <div className="d3-mem-grid big" style={{ gridTemplateColumns: 'repeat(4, var(--memw))' }}>
          {shown.map((ch, i) => (
            <button key={i} type="button"
              className={`d3-mem-cell ${covered[i] ? 'cov' : ''} ${solved && i === changedIdx ? 'ok' : ''} ${shakeIdx === i ? 'd3-shake' : ''}`}
              onClick={(e) => pick(i, e.currentTarget)}
              disabled={phase !== 'quiz' || solved}
              aria-label={covered[i] ? 'yopiq kartochka' : ch}>
              <span className="d3-mem-inner">
                <span className="d3-mem-face front">{ch}</span>
                <span className="d3-mem-face back">✨</span>
              </span>
              {solved && i === changedIdx && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        {phase === 'show' && (
          <div className="d3-count-dots" aria-label={`${dots} soniya qoldi`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`d3-count-dot ${i < dots ? 'on timer' : ''}`}/>
            ))}
          </div>
        )}
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// ============================================================
// SAHIFA 5 — "QAYERDA EDI?" (joy-xotira o'yini).
// 3 ta kartochka ochiq ko'rinadi (3 soniya, taymer nuqtalari bilan),
// keyin flip bilan yopiladi. Ovoz so'raydi: "[narsa] qaysi katakchada
// edi?" — bola eslab, to'g'ri katakchani bosadi:
//   to'g'ri -> ochiladi + yashil ramka + ⭐ + avto-o'tish;
//   noto'g'ri -> katak 1 soniya ochiq qoladi (bola ko'rib qoladi),
//   yana yopiladi + "hmm", cheklovsiz urinish.
// HAR KIRGANDA: narsalar ham, izlanadigan nishon ham tasodifiy.
// ============================================================
const WHERE_POOL = [
  { ch: '🍎', name: 'olma' }, { ch: '🐶', name: 'kuchukcha' },
  { ch: '⚽', name: 'koptok' }, { ch: '🎈', name: 'shar' },
  { ch: '🐱', name: 'mushukcha' }, { ch: '🍌', name: 'banan' },
  { ch: '🚗', name: 'mashina' }, { ch: '🧸', name: 'ayiqcha' },
  { ch: '🐟', name: 'baliqcha' },
];
const buildWhereRound = () => {
  const items = shuffleArr([...WHERE_POOL]).slice(0, 3);
  const target = randOf(items);
  return { items, target };
};

const WherePage = ({ onBack, onNext }) => {
  const [{ items, target }] = useState(buildWhereRound);
  const voice = useVoice("Qayerda nima turganini eslab qoling!");
  const { onCorrect } = useFlightApi();
  const [phase, setPhase] = useState('show');       // show -> quiz
  const [dots, setDots] = useState(3);
  const [covered, setCovered] = useState(() => items.map(() => false));
  const [solved, setSolved] = useState(false);
  const [peek, setPeek] = useState(null);
  const [shaking, shake] = useShake();
  const timers = useRef([]);
  const later = (fn, ms) => { timers.current.push(setTimeout(fn, ms)); };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const setCov = (i, v) => setCovered((c) => { const n = [...c]; n[i] = v; return n; });

  // OVOZ BILAN SINXRON: sanoq raqamlari nuqtalar bilan birga aytiladi,
  // savol esa kartochkalar yopilgan PAYTDA yangraydi
  useAfterVoice(voice, () => {
    COUNT_WORDS.forEach((w, k) =>
      later(() => { setDots(3 - k); speakNow(w); }, k * 800));
    later(() => {
      setDots(0);
      speakNow(`Yopildi! ${target.name} qayerda edi?`);
      items.forEach((_, i) => later(() => { setCov(i, true); sfxFlip(); }, i * 90));
      later(() => setPhase('quiz'), items.length * 90 + 400);
    }, 2400);
  });

  const pick = (i, el) => {
    if (phase !== 'quiz' || solved || peek !== null) return;
    if (items[i].ch === target.ch) {
      voice.stop();
      setSolved(true);
      setCov(i, false);
      sfxDingDing();
      const r = el.getBoundingClientRect();
      onCorrect({ x: r.left + r.width / 2, y: r.top + r.height / 2 }, true);
      later(onNext, 2100);
    } else {
      setCov(i, false);
      setPeek(i);
      shake();
      later(() => { setCov(i, true); setPeek(null); }, 1000);
    }
  };

  return (
    <PageShell onBack={onBack} onNext={onNext} nextOk={solved}>
      <div className={`d3-card ${shaking ? 'd3-shake' : ''}`}>
        <ThemeBg decor={DECOR_CARDS}/>
        {/* vazifa lentasi: yodlash yoki izlanayotgan narsa */}
        <div className="d3-peek-hint" aria-live="polite">
          {phase === 'show'
            ? <>Yodlab oling! 👀</>
            : <>Qayerda edi: <span className="d3-where-target">{target.ch}</span> 🔍</>}
        </div>
        <div className="d3-mem-grid big" style={{ gridTemplateColumns: 'repeat(3, var(--memw))' }}>
          {items.map((it, i) => (
            <button key={i} type="button"
              className={`d3-mem-cell ${covered[i] ? 'cov' : ''} ${solved && it.ch === target.ch ? 'ok' : ''}`}
              onClick={(e) => pick(i, e.currentTarget)}
              disabled={phase !== 'quiz' || solved}
              aria-label={covered[i] ? 'yopiq kartochka' : it.name}>
              <span className="d3-mem-inner">
                <span className="d3-mem-face front">{it.ch}</span>
                <span className="d3-mem-face back">✨</span>
              </span>
              {solved && it.ch === target.ch && <ConfettiBurst/>}
            </button>
          ))}
        </div>
        {phase === 'show' && (
          <div className="d3-count-dots" aria-label={`${dots} soniya qoldi`}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={`d3-count-dot ${i < dots ? 'on timer' : ''}`}/>
            ))}
          </div>
        )}
        <PageVoice voice={voice}/>
      </div>
    </PageShell>
  );
};

// ============================================================
// SAHIFA 1 — MUQOVA (oldingi darslardan BUTUNLAY boshqacha uslub):
// tungi binafsha osmon, porlab turgan oy va yulduzlar, markazda
// ZUKKO BOYQUSH nur halqasida, atrofida ag'darilib turuvchi juftlik
// kartochkalari (old tomoni emoji, orqasi ✨). Sarlavha oq-oltin.
// ============================================================
const COVER_VOICE = "Assalomu alaykum, do'stim! Men — Zukko boyqushman. " +
  "Bugun birga juftliklarni topamiz va xotiramizni mashq qilamiz. " +
  "Tayyormisiz? Unda boshladik!";

// muqovadagi suzuvchi juftlik-kartochkalar (ikki nusxadan)
const COVER_CARDS = [
  { ch: '🍎', x: 12, y: 26, s: 74, d: 0,   r: -10 },
  { ch: '🍎', x: 88, y: 30, s: 74, d: 0.6, r: 12 },
  { ch: '⭐', x: 18, y: 64, s: 64, d: 1.1, r: 8 },
  { ch: '⭐', x: 84, y: 66, s: 64, d: 0.4, r: -8 },
  { ch: '🐤', x: 8,  y: 44, s: 58, d: 1.6, r: -6 },
  { ch: '🐤', x: 92, y: 48, s: 58, d: 0.9, r: 6 },
];
const COVER_STARS = [
  { x: 6,  y: 8,  s: 22, d: 0 },   { x: 22, y: 14, s: 14, d: 0.7 },
  { x: 38, y: 6,  s: 16, d: 1.3 }, { x: 62, y: 9,  s: 14, d: 0.3 },
  { x: 78, y: 5,  s: 20, d: 1.7 }, { x: 94, y: 12, s: 16, d: 1.0 },
  { x: 14, y: 84, s: 14, d: 0.5 }, { x: 86, y: 86, s: 16, d: 1.4 },
];

const TITLE_TEXT = 'Juftini toping!';

const CoverPage = ({ onStart }) => {
  const { replay: replayVoice, stop: stopVoice } = useVoice(COVER_VOICE, null);
  const [voiceOn, setVoiceOn] = useState(true);
  const toggleVoice = () => {
    if (voiceOn) { stopVoice(); setVoiceOn(false); }
    else { replayVoice(); setVoiceOn(true); }
  };

  return (
    <div className="d3-cover fade-up">
      <VoiceButton muted={!voiceOn} onClick={toggleVoice}/>
      {/* tungi osmon: oy + miltillovchi yulduzlar */}
      <span className="d3-cover-moon" aria-hidden="true"><EmojiArt ch="🌙"/></span>
      {COVER_STARS.map((st, i) => (
        <span key={i} className="d3-cover-star"
          style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, animationDelay: `${st.d}s` }}>
          <EmojiArt ch="✨"/>
        </span>
      ))}
      {/* sarlavha — oq-oltin, harflari sakrab chiqadi */}
      <div className="d3-cover-top">
        <h1 className="d3-cover-title" aria-label={TITLE_TEXT}>
          {TITLE_TEXT.split('').map((ch, i) => (
            ch === ' '
              ? <span key={i} className="d3-title-space"> </span>
              : (
                <span key={i} className="d3-title-ch"
                  style={{ animationDelay: `${0.15 + i * 0.06}s`,
                    transform: `rotate(${(i % 2 === 0 ? -1 : 1) * 3}deg)` }}>
                  {ch}
                </span>
              )
          ))}
        </h1>
      </div>
      {/* markaz: nur halqasidagi boyqush + suzuvchi juftlik kartochkalari */}
      <div className="d3-cover-mid">
        <span className="d3-cover-glow" aria-hidden="true"/>
        {COVER_CARDS.map((c, i) => (
          <span key={i} className="d3-cover-cardfloat"
            style={{ left: `${c.x}%`, top: `${c.y}%`,
              width: `clamp(${Math.round(c.s * 0.6)}px, ${c.s / 8}vw, ${c.s}px)`,
              animationDelay: `${c.d}s`, '--crot': `${c.r}deg` }}>
            <span className="d3-cover-card">{c.ch}</span>
          </span>
        ))}
        <div className="d3-cover-owl">
          <OwlSVG mood="smile"/>
        </div>
      </div>
      {/* past: Boshlash */}
      <div className="d3-cover-bottom">
        <button type="button" className="d3-start-btn" onClick={onStart}>
          Boshlash
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6"/>
          </svg>
        </button>
      </div>
    </div>
  );
};

// ============================================================
// ORALIQ MOTIVATSIYA (5- va 10-sahifalar) — boyqush uslubida
// ============================================================
const MOTIV1_VOICE = "Qoyil! Sizning xotirangiz juda zo'r ishlayapti! " +
  "Qarang, nechta yulduzcha yig'dingiz. Davom etamizmi?";
const MOTIV2_VOICE = "Zo'r ketyapsiz! Davom etamizmi?";

const MotivationPage = ({ stars, onNext, half }) => {
  useVoice(half ? MOTIV2_VOICE : MOTIV1_VOICE);
  useEffect(() => { const id = setTimeout(sfxFanfare, 500); return () => clearTimeout(id); }, []);
  return (
    <div className={`d3-final fade-up ${half ? 'd3-motiv2' : ''}`}>
      <div className="d3-rain" aria-hidden="true">
        {RAIN.map(({ x, d, c }, i) => (
          <i key={i} style={{ left: `${x}%`, background: c, animationDelay: `${d}s` }}/>
        ))}
      </div>
      <h1 className="d3-final-title">{half ? "Zo'r ketyapsiz!" : 'Qoyil!'}</h1>
      <div className="d3-motiv-star-wrap">
        <span className="d3-motiv-star"><GoldStar/></span>
        <span className="d3-motiv-num">{stars}</span>
      </div>
      <div className="d3-final-owl"><OwlSVG mood="cheer"/></div>
      {half && (
        <div className="d3-path" aria-label="Yarim yo'l bosib o'tildi">
          <span className="d3-path-fill"/>
          <span className="d3-path-flag"><EmojiArt ch="🚩"/></span>
        </div>
      )}
      <button type="button" className="d3-start-btn" onClick={onNext}>
        Davom etish
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6"/>
        </svg>
      </button>
    </div>
  );
};

// ============================================================
// SAHIFA 20 — SERTIFIKAT: "XOTIRA USTASI — 3-daraja"
// ============================================================
const CERT_VOICE = "Tabriklayman! Endi siz — haqiqiy Xotira ustasisiz! " +
  "Men siz bilan g'ururlanaman!";

const CertificatePage = ({ stars, total, onReplay, onBack, onNextLesson }) => {
  useVoice(CERT_VOICE);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const music = setTimeout(sfxFestive, 700);
    let v = 0;
    const iv = setInterval(() => {
      v += 1;
      if (v >= stars) { v = stars; clearInterval(iv); }
      setShown(v);
    }, Math.max(40, 1600 / Math.max(1, stars)));
    return () => { clearTimeout(music); clearInterval(iv); };
  }, [stars]);

  return (
    <div className="d3-final fade-up">
      <div className="d3-rain" aria-hidden="true">
        {RAIN.map(({ x, d, c }, i) => (
          <i key={i} style={{ left: `${x}%`, background: c, animationDelay: `${d}s` }}/>
        ))}
      </div>
      <div className="d3-cert">
        <p className="d3-cert-eyebrow">✦ XOTIRA USTASI — 3-daraja ✦</p>
        <h1 className="d3-cert-title">Tabriklaymiz!</h1>
        <div className="d3-cert-owl">
          <OwlSVG mood="cheer"/>
          <span className="d3-cert-medal"><EmojiArt ch="🏅"/></span>
        </div>
        <div className="d3-cert-name">
          <span className="d3-cert-name-label">Ism:</span>
          <span className="d3-cert-name-line"/>
        </div>
        <div className="d3-cert-stars">
          <span className="d3-cert-star"><GoldStar/></span>
          <span className="d3-cert-count">{shown} / {total}</span>
          <span className="d3-cert-sub">ta yulduzcha yig'dingiz!</span>
        </div>
      </div>
      <div className="d3-cert-actions">
        <button type="button" className="d3-nav-back" onClick={onBack}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M11 6l-6 6 6 6"/>
          </svg>
          Orqaga
        </button>
        <button type="button" className="d3-nav-back" onClick={onReplay}>Qaytadan o'ynash</button>
        <button type="button" className="d3-start-btn" onClick={onNextLesson}>
          Keyingi darslik
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 12h14M13 6l6 6-6 6"/>
          </svg>
        </button>
      </div>
    </div>
  );
};

// ============================================================
// ILDIZ KOMPONENT — 20 sahifa:
//  0 Muqova · 1 Juftlik 2×2 (ochiq) · 2 Juftlik 6 katak · 3 Memori 2 juft ·
//  4 Qayerda-edi? (joy-xotira) · 5 Memori 3 juft · 6 Rangli sharlar juftligi ·
//  7 Soyasini top · 8 Soyaga ulash · 9 Motivatsiya#2 · 10 Memori 4 juft ·
//  11 Yashiringan-juftlik (memori+bir xil) · 12 Juftlik 8 katak · 13 Memori o'xshashlar ·
//  14 Mini-test (3 egizak) · 15 Memori 5 juft · 16 Bonus: nima o'zgardi? ·
//  17 Soni-bo'yicha-juftlik (sanash) · 18 YAKUNIY katta memori 6 juft · 19 Sertifikat.
// Yulduzlar: juftlik o'yinlari 1 tadan; memorilar juftlik soniga teng;
// ulash 3; mini-test 3; bonus 1; soni-juftlik 3; yakuniy 6. Jami: 40.
// ============================================================
const PAGE_MAX = {
  1: 1, 2: 1, 3: 2, 4: 1, 5: 3, 6: 1, 7: 1, 8: 3, 9: 0, 10: 4,
  11: 1, 12: 1, 13: 3, 14: 3, 15: 5, 16: 1, 17: 3, 18: 6, 19: 0,
};
const TOTAL_STARS = Object.values(PAGE_MAX).reduce((a, b) => a + b, 0); // 40
const LAST_PAGE = 19;

export default function Dars03({ ttsApiBase, voiceGender, onFinished }) {
  configureLesson({ ttsApiBase: ttsApiBase || '', voiceGender: voiceGender || 'f' });

  const [page, setPage] = useState(0);
  const [stars, setStars] = useState(0);
  const [flight, setFlight] = useState(null);
  const [bump, setBump] = useState(false);
  const counterRef = useRef(null);
  const timersRef = useRef([]);
  const pageRef = useRef(0);
  const starsByRef = useRef({});
  useEffect(() => { pageRef.current = page; }, [page]);
  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);
  const later = (fn, ms) => { timersRef.current.push(setTimeout(fn, ms)); };

  const startFlight = useCallback((pt) => {
    // yulduz QAYSI sahifada topilgan bo'lsa — o'sha sahifa hisobiga yoziladi
    // (parvoz tugaguncha bola keyingi sahifaga o'tib ketsa ham adashmaydi)
    const startPage = pageRef.current;
    setFlight({ x: pt.x, y: pt.y, phase: 'init', tx: pt.x, ty: pt.y });
    later(() => setFlight(f => (f ? { ...f, phase: 'pop' } : f)), 30);
    later(() => {
      setFlight(f => {
        if (!f) return f;
        const el = counterRef.current;
        const r = el ? el.getBoundingClientRect() : null;
        return { ...f, phase: 'go', tx: r ? r.left + r.width / 2 : f.x, ty: r ? r.top + r.height / 2 : 40 };
      });
    }, 560);
    later(() => {
      setFlight(null);
      sfxChiling();
      setBump(true);
      later(() => setBump(false), 550);
      const p = startPage;
      const got = starsByRef.current[p] || 0;
      if (got < (PAGE_MAX[p] || 0)) {
        starsByRef.current[p] = got + 1;
        setStars(s => s + 1);
      }
    }, 1460);
  }, []);

  const flightApi = React.useMemo(() => ({ onCorrect: startFlight }), [startFlight]);

  const replay = () => { setStars(0); starsByRef.current = {}; setPage(0); };

  const finishedRef = useRef(false);
  useEffect(() => {
    if (page === LAST_PAGE && !finishedRef.current) {
      finishedRef.current = true;
      if (typeof onFinished === 'function') {
        onFinished({ lessonId: 'mem-3-01-v1', stars, total: TOTAL_STARS });
      }
    }
    if (page === 0) finishedRef.current = false;
  }, [page, stars, onFinished]);

  const inGame = page >= 1 && page <= LAST_PAGE - 1;
  const nav = { onBack: () => setPage(p => Math.max(0, p - 1)), onNext: () => setPage(p => Math.min(LAST_PAGE, p + 1)) };

  const view = (() => {
    switch (page) {
      case 0:  return <CoverPage onStart={() => setPage(1)}/>;
      case 1:  return <MatchGridPage key={page} cfg={CFG_WARM} {...nav}/>;
      case 2:  return <MatchGridPage key={page} cfg={CFG_SIX} {...nav}/>;
      case 3:  return <MemoryPage key={page} cfg={CFG_MEM_2} {...nav}/>;
      case 4:  return <WherePage key={page} {...nav}/>;
      case 5:  return <MemoryPage key={page} cfg={CFG_MEM_3} {...nav}/>;
      case 6:  return <MatchGridPage key={page} cfg={CFG_HUE} {...nav}/>;
      case 7:  return <SilhouettePage key={page} {...nav}/>;
      case 8:  return <ShadowConnectPage key={page} {...nav}/>;
      case 9:  return <MotivationPage key={page} stars={stars} onNext={nav.onNext} half/>;
      case 10: return <MemoryPage key={page} cfg={CFG_MEM_4} {...nav}/>;
      case 11: return <HiddenPairPage key={page} {...nav}/>;
      case 12: return <MatchGridPage key={page} cfg={CFG_EIGHT} {...nav}/>;
      case 13: return <MemoryPage key={page} cfg={CFG_MEM_SIMILAR} {...nav}/>;
      case 14: return <MiniTwinTestPage key={page} {...nav}/>;
      case 15: return <MemoryPage key={page} cfg={CFG_MEM_5} {...nav}/>;
      case 16: return <WhatChangedPage key={page} {...nav}/>;
      case 17: return <CountPairPage key={page} {...nav}/>;
      case 18: return <MemoryPage key={page} cfg={CFG_MEM_FINAL} {...nav}/>;
      default: return (
        <CertificatePage stars={stars} total={TOTAL_STARS} onReplay={replay} onBack={nav.onBack}
          onNextLesson={() => {
            if (typeof onFinished === 'function') onFinished({ lessonId: 'mem-3-01-v1', stars, total: TOTAL_STARS, next: true });
          }}/>
      );
    }
  })();

  const flyStyle = flight ? (
    flight.phase === 'go'
      ? { left: flight.tx, top: flight.ty, transform: 'translate(-50%, -50%) scale(0.42)' }
      : { left: flight.x, top: flight.y, transform: `translate(-50%, -50%) scale(${flight.phase === 'pop' ? 1.25 : 0.1})` }
  ) : null;

  return (
    <FlightCtx.Provider value={flightApi}>
      <style>{STYLES}</style>
      <div className="d3-root">
        {inGame && (
          <div className="d3-pageline" aria-hidden="true">
            <span className="d3-pageline-fill" style={{ width: `${((page + 1) / (LAST_PAGE + 1)) * 100}%` }}/>
          </div>
        )}
        {inGame && (
          <div className="d3-topbar">
            <div className="d3-brand">
              <span className="d3-brand-owl"><OwlSVG mood="smile"/></span>
              <span className="d3-brand-txt" aria-label="Xotira ustasi">
                {'Xotira ustasi'.split('').map((ch, i) => (
                  <span key={i} className="d3-brand-ch" aria-hidden="true"
                    style={{ animationDelay: `${i * 0.12}s` }}>
                    {ch === ' ' ? ' ' : ch}
                  </span>
                ))}
              </span>
            </div>
            <div className="d3-top-right">
              <span className="d3-pagenum" aria-label={`Sahifa ${page + 1} / ${LAST_PAGE + 1}`}>
                {String(page + 1).padStart(2, '0')} / {LAST_PAGE + 1}
              </span>
              <div ref={counterRef} className={`d3-counter ${bump ? 'bump' : ''}`}>
                <span className="d3-counter-star"><GoldStar/></span>
                <span className="d3-counter-num">x{stars}</span>
              </div>
            </div>
          </div>
        )}

        {view}

        {flight && (
          <span className={`d3-fly ${flight.phase === 'go' ? 'go' : ''}`} style={flyStyle} aria-hidden="true">
            <GoldStar/>
          </span>
        )}
      </div>
    </FlightCtx.Provider>
  );
}

// ============================================================
// STILLAR — lavanda-tungi palitra, KATTA kartochkalar, yumaloq
// burchaklar, yumshoq soyalar. Bolalarga maksimal yoqadigan uslub.
// ============================================================
const STYLES = `
html, body { margin: 0; padding: 0; }
.d3-root, .d3-root * { box-sizing: border-box; }
.d3-root {
  font-family: 'Manrope', 'Nunito', system-ui, sans-serif;
  color: #3D3A50;
  position: fixed;
  inset: 0;
  overflow: hidden;
  overscroll-behavior: none;
  -webkit-font-smoothing: antialiased;
  background: #F3F1FA;
  display: flex;
  flex-direction: column;
}
.d3-root h1, .d3-root h2, .d3-root p { margin: 0; }
.d3-root button { -webkit-tap-highlight-color: transparent; }

@keyframes d3fadeup { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: translateY(0); } }
.fade-up { animation: d3fadeup 0.45s ease-out both; }

/* ===== YUQORI PANEL ===== */
.d3-topbar {
  flex-shrink: 0;
  display: flex; align-items: center; justify-content: space-between;
  padding: clamp(10px, 2vw, 16px) clamp(14px, 3vw, 28px) 0;
  z-index: 20;
}
.d3-pageline {
  flex-shrink: 0;
  width: 100%; height: clamp(6px, 1vh, 9px);
  background: #E4E0F0;
}
.d3-pageline-fill {
  display: block; height: 100%;
  border-radius: 0 999px 999px 0;
  background: linear-gradient(90deg, #B48CE0, #8E5AE8);
  box-shadow: 0 0 10px 2px rgba(142, 90, 232, 0.45);
  transition: width 0.5s cubic-bezier(0.4, 0, 0.2, 1);
}
.d3-top-right { display: flex; align-items: center; gap: clamp(8px, 1.6vw, 14px); }
.d3-pagenum {
  font-weight: 800; font-size: clamp(13px, 2vh, 16px);
  letter-spacing: 0.08em; color: #6E6A85;
  background: #FFFFFF; border-radius: 999px;
  padding: clamp(7px, 1.2vh, 10px) clamp(12px, 1.8vw, 18px);
  box-shadow: 0 6px 16px -6px rgba(61, 58, 80, 0.2);
  white-space: nowrap;
}
.d3-brand { display: flex; align-items: center; gap: 8px; }
.d3-brand-owl {
  width: clamp(38px, 5.6vw, 50px); display: inline-flex;
  transform-origin: 50% 88%;
  animation: d3owlbob 3s ease-in-out infinite;
}
@keyframes d3owlbob {
  0%, 100% { transform: rotate(0deg) translateY(0); }
  25%      { transform: rotate(-4deg) translateY(-2px); }
  50%      { transform: rotate(2deg) translateY(0); }
  75%      { transform: rotate(-2deg) translateY(-1px); }
}
.d3-brand-txt { font-weight: 800; font-size: clamp(14px, 2.1vw, 18px); letter-spacing: 0.02em; }
.d3-brand-ch { display: inline-block; animation: d3chwave 3s ease-in-out infinite; }
@keyframes d3chwave {
  0%, 30%, 100% { transform: translateY(0); color: #3D3A50; }
  10% { transform: translateY(-4px) scale(1.08); color: #8E5AE8; }
  20% { transform: translateY(0.5px) scale(1); color: #3D3A50; }
}
.d3-counter {
  display: flex; align-items: center; gap: 7px;
  background: #FFFFFF;
  border-radius: 999px;
  padding: clamp(5px, 1vw, 8px) clamp(12px, 2vw, 18px);
  box-shadow: 0 6px 18px -6px rgba(61, 58, 80, 0.28);
}
.d3-counter-star { width: clamp(22px, 3.4vw, 28px); display: inline-flex; }
.d3-counter-num { font-weight: 800; font-size: clamp(16px, 2.6vw, 21px); }
@keyframes d3bump { 0% { transform: scale(1); } 45% { transform: scale(1.32) rotate(-4deg); } 100% { transform: scale(1); } }
.d3-counter.bump { animation: d3bump 0.5s cubic-bezier(0.34, 1.6, 0.64, 1); }

/* karnaycha */
.d3-voice-btn {
  position: absolute; top: clamp(12px, 2vh, 20px); right: clamp(12px, 2vw, 22px); z-index: 6;
  width: clamp(46px, 7vh, 58px); aspect-ratio: 1;
  display: flex; align-items: center; justify-content: center;
  background: linear-gradient(145deg, #B48CE0 0%, #8E5AE8 100%);
  color: #FFFFFF;
  border: none; border-radius: 50%; cursor: pointer;
  box-shadow: 0 8px 18px -6px rgba(142, 90, 232, 0.6), inset 0 -3px 0 rgba(60, 30, 110, 0.2), inset 0 2px 0 rgba(255, 255, 255, 0.35);
  transition: transform 0.15s, box-shadow 0.15s;
}
.d3-voice-btn::before {
  content: '';
  position: absolute; inset: -3px;
  border-radius: 50%;
  border: 3px solid rgba(142, 90, 232, 0.55);
  animation: d3voiceping 2.2s ease-out infinite;
  pointer-events: none;
}
@keyframes d3voiceping {
  0%   { transform: scale(1); opacity: 0.8; }
  70%  { transform: scale(1.45); opacity: 0; }
  100% { transform: scale(1.45); opacity: 0; }
}
.d3-voice-btn:hover { transform: scale(1.1); }
.d3-voice-btn:active { transform: scale(0.92); }
.d3-voice-btn.off {
  background: linear-gradient(145deg, #D9D6E4 0%, #B9B5CC 100%);
  box-shadow: 0 6px 14px -6px rgba(61, 58, 80, 0.35), inset 0 -3px 0 rgba(61, 58, 80, 0.15);
}
.d3-voice-btn.off::before { animation: none; opacity: 0; }
.d3-voice-btn.bl {
  position: absolute;
  top: auto; right: auto;
  left: clamp(10px, 2vw, 16px); bottom: clamp(10px, 2vh, 16px);
  width: clamp(42px, 6.5vh, 52px);
}

/* ===== MUQOVA — TUNGI OSMON (oldingi darslardan boshqacha) ===== */
.d3-cover {
  position: relative; flex: 1; overflow: hidden;
  display: flex; flex-direction: column; align-items: center;
  background: linear-gradient(180deg, #2E2A5C 0%, #4A3F8E 45%, #8E7FD0 85%, #B8AEE8 100%);
}
.d3-cover-moon {
  position: absolute; right: 6%; top: 5%;
  width: clamp(60px, 10vw, 110px); aspect-ratio: 1;
  filter: drop-shadow(0 0 24px rgba(255, 233, 168, 0.8));
  animation: d3bob 4s ease-in-out infinite;
}
.d3-cover-star { position: absolute; aspect-ratio: 1; animation: d3twinkle 2.6s ease-in-out infinite; }
@keyframes d3twinkle { 0%, 100% { transform: scale(1); opacity: 0.8; } 50% { transform: scale(1.3) rotate(12deg); opacity: 1; } }
.d3-cover-top {
  position: relative; z-index: 2;
  flex-shrink: 0;
  display: flex; flex-direction: column; align-items: center;
  gap: clamp(8px, 1.6vh, 14px);
  padding: clamp(18px, 4vh, 40px) 16px 0;
  text-align: center;
}
.d3-cover-eyebrow {
  font-size: clamp(11px, 1.6vw, 14px); font-weight: 800;
  letter-spacing: 0.24em; color: #FFE9A8;
  background: rgba(255, 255, 255, 0.14);
  padding: 6px 16px; border-radius: 999px;
}
.d3-cover-title {
  font-size: clamp(40px, 9vw, 80px);
  font-weight: 800;
  letter-spacing: 0.02em;
  line-height: 1;
  white-space: nowrap;
  color: #FFFFFF;
}
.d3-title-ch {
  display: inline-block;
  color: #FFF6DC;
  text-shadow: 0 4px 0 #8E5AE8, 0 10px 24px rgba(20, 16, 60, 0.6), 0 0 30px rgba(255, 214, 90, 0.35);
  animation: d3titlepop 0.55s cubic-bezier(0.34, 1.6, 0.64, 1) both;
}
.d3-title-space { display: inline-block; width: 0.35em; }
@keyframes d3titlepop {
  0% { opacity: 0; transform: translateY(22px) scale(0.3); }
  70% { opacity: 1; transform: translateY(-6px) scale(1.15); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
.d3-cover-mid {
  position: relative; z-index: 2;
  flex: 1; min-height: 0;
  display: flex; align-items: center; justify-content: center;
  width: 100%; max-width: 940px;
}
.d3-cover-glow {
  position: absolute; left: 50%; top: 50%;
  transform: translate(-50%, -50%);
  width: clamp(240px, 46vh, 420px); aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 240, 200, 0.5) 0%, rgba(200, 180, 255, 0.25) 55%, rgba(255, 255, 255, 0) 72%);
}
.d3-cover-owl { position: relative; width: clamp(180px, 36vh, 320px); animation: d3bob 2.6s ease-in-out infinite; }
@keyframes d3bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-10px); } }
/* suzuvchi juftlik-kartochkalar */
.d3-cover-cardfloat {
  position: absolute; aspect-ratio: 3 / 4;
  transform: translate(-50%, -50%);
  animation: d3cardfloat 3.4s ease-in-out infinite;
}
@keyframes d3cardfloat {
  0%, 100% { transform: translate(-50%, -50%) translateY(0) rotate(var(--crot)); }
  50% { transform: translate(-50%, -50%) translateY(-14px) rotate(calc(var(--crot) * -1)); }
}
.d3-cover-card {
  display: flex; align-items: center; justify-content: center;
  width: 100%; height: 100%;
  background: linear-gradient(160deg, #FFFFFF, #EFEAFB);
  border-radius: 18%;
  font-size: clamp(26px, 4.4vh, 44px); line-height: 1;
  box-shadow: 0 10px 24px -6px rgba(20, 16, 60, 0.55), inset 0 0 0 3px rgba(142, 90, 232, 0.35);
}
.d3-cover-bottom {
  position: relative; z-index: 2;
  flex-shrink: 0;
  width: 100%;
  display: flex; justify-content: center;
  padding: clamp(10px, 2vh, 18px) 20px calc(clamp(18px, 4vh, 36px) + env(safe-area-inset-bottom, 0px));
}
.d3-start-btn {
  display: inline-flex; align-items: center; gap: 10px;
  font-family: inherit; font-weight: 800;
  font-size: clamp(18px, 3vw, 24px);
  color: #FFFFFF;
  background: linear-gradient(180deg, #FFB25E, #FF8A3C);
  border: none; cursor: pointer;
  border-radius: 999px;
  padding: clamp(13px, 2.2vh, 18px) clamp(34px, 6vw, 54px);
  box-shadow: 0 8px 0 #C45E1A, 0 16px 30px -8px rgba(255, 138, 60, 0.6);
  transition: transform 0.15s, box-shadow 0.15s;
}
.d3-start-btn:hover { transform: translateY(-2px); }
.d3-start-btn:active { transform: translateY(4px); box-shadow: 0 3px 0 #C45E1A, 0 8px 16px -8px rgba(255, 138, 60, 0.5); }

/* ===== SAHIFA QOLIPI + KARTA ===== */
.d3-page {
  flex: 1; min-height: 0;
  display: flex; flex-direction: column; align-items: center;
  padding: clamp(4px, 1vh, 12px) 16px 0;
  width: 100%; max-width: min(1100px, 96vw); margin: 0 auto;
}
.d3-card {
  position: relative;
  flex: 1; min-height: 0;
  width: 100%;
  background: #FFFFFF;
  border: clamp(8px, 1.4vw, 12px) solid #FFFFFF;
  border-radius: clamp(26px, 4vw, 40px);
  box-shadow: 0 22px 55px -18px rgba(61, 58, 80, 0.35);
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: clamp(14px, 2.8vh, 30px);
  padding: clamp(12px, 2.4vh, 22px) clamp(14px, 3vw, 28px) clamp(40px, 7vh, 56px);
}
.d3-card::before,
.d3-card::after {
  content: '';
  position: absolute;
  inset: -12px;
  border-radius: clamp(30px, 4.4vw, 46px);
  z-index: -1;
}
.d3-card::before { background: #FFFFFF; opacity: 0.75; transform: rotate(-1.4deg) scale(1.008); }
.d3-card::after  { background: #E2DDF2; opacity: 0.85; transform: rotate(1.1deg) scale(1.004); }
.d3-theme {
  position: absolute; inset: 0; z-index: 0;
  border-radius: clamp(18px, 2.8vw, 30px);
  overflow: hidden;
  pointer-events: none;
}
.d3-theme-ic { position: absolute; aspect-ratio: 1; display: block; }
.d3-card > *:not(.d3-theme) { z-index: 1; }

/* futer */
.d3-footer {
  flex-shrink: 0;
  width: 100%;
  display: flex; align-items: center; justify-content: space-between;
  padding: clamp(10px, 2vh, 16px) 2px calc(clamp(12px, 2.4vh, 20px) + env(safe-area-inset-bottom, 0px));
}
.d3-nav-back {
  display: inline-flex; align-items: center; gap: 8px;
  font-family: inherit; font-weight: 800;
  font-size: clamp(14px, 2.2vw, 17px);
  color: #6E6A85;
  background: #FFFFFF;
  border: none; cursor: pointer;
  border-radius: 999px;
  padding: clamp(10px, 1.8vh, 14px) clamp(18px, 3vw, 26px);
  box-shadow: 0 6px 16px -6px rgba(61, 58, 80, 0.25);
  transition: transform 0.15s, box-shadow 0.15s;
}
.d3-nav-back:hover { transform: translateY(-2px); box-shadow: 0 10px 22px -6px rgba(61, 58, 80, 0.32); }
.d3-nav-next {
  display: inline-flex; align-items: center; gap: 8px;
  font-family: inherit; font-weight: 800;
  font-size: clamp(14px, 2.2vw, 17px);
  color: #FFFFFF;
  background: linear-gradient(180deg, #4FC46B, #2FA45C);
  border: none; cursor: pointer;
  border-radius: 999px;
  padding: clamp(10px, 1.8vh, 14px) clamp(20px, 3.4vw, 30px);
  box-shadow: 0 6px 0 #1F7A42, 0 12px 24px -8px rgba(47, 164, 92, 0.5);
  transition: transform 0.15s, box-shadow 0.15s, opacity 0.15s;
}
.d3-nav-next:hover:not(:disabled) { transform: translateY(-2px); }
.d3-nav-next:active:not(:disabled) { transform: translateY(3px); box-shadow: 0 2px 0 #1F7A42; }
.d3-nav-next:disabled { opacity: 0.4; cursor: not-allowed; box-shadow: none; background: #B9B5C9; animation: none; }
@keyframes d3nextpulse {
  0%, 100% { transform: scale(1); box-shadow: 0 6px 0 #1F7A42, 0 12px 24px -8px rgba(47, 164, 92, 0.5); }
  50% { transform: scale(1.06); box-shadow: 0 6px 0 #1F7A42, 0 14px 30px -6px rgba(47, 164, 92, 0.75); }
}
.d3-nav-next:not(:disabled) { animation: d3nextpulse 1.3s ease-in-out infinite; }

/* silkinish + konfetti + parvoz */
@keyframes d3shake {
  0%, 100% { transform: translateX(0); }
  18% { transform: translateX(-7px) rotate(-0.4deg); }
  38% { transform: translateX(6px) rotate(0.4deg); }
  58% { transform: translateX(-4px); }
  78% { transform: translateX(3px); }
}
.d3-shake { animation: d3shake 0.5s ease; }
.d3-burst { position: absolute; inset: 0; pointer-events: none; overflow: visible; }
.d3-burst i {
  position: absolute; left: 50%; top: 50%;
  width: 9px; height: 9px; border-radius: 2.5px;
  animation: d3burst 0.75s ease-out both;
}
@keyframes d3burst {
  0% { transform: translate(-50%, -50%) scale(1) rotate(0deg); opacity: 1; }
  100% { transform: translate(calc(-50% + var(--bx)), calc(-50% + var(--by))) scale(0.5) rotate(220deg); opacity: 0; }
}
.d3-fly {
  position: fixed; z-index: 90;
  width: clamp(42px, 6vw, 56px); aspect-ratio: 1;
  pointer-events: none;
  filter: drop-shadow(0 0 10px rgba(255, 194, 60, 0.9));
  transition: transform 0.4s cubic-bezier(0.34, 1.8, 0.64, 1);
}
.d3-fly.go {
  transition:
    left 0.8s cubic-bezier(0.5, -0.15, 0.55, 1),
    top 0.8s cubic-bezier(0.3, 0.7, 0.5, 1),
    transform 0.8s ease-in;
}

/* hisob doirachalari */
.d3-count-dots {
  display: flex; gap: clamp(8px, 1.6vw, 14px);
  background: rgba(255, 255, 255, 0.88);
  border-radius: 999px;
  padding: clamp(5px, 1vh, 8px) clamp(12px, 2vw, 18px);
  box-shadow: 0 6px 16px -8px rgba(61, 58, 80, 0.25);
}
.d3-count-dot {
  width: clamp(26px, 4.6vh, 38px); aspect-ratio: 1;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: clamp(13px, 2.2vh, 17px);
  background: #E8E4F2; color: #8B87A0;
  transition: background 0.3s, color 0.3s;
}
.d3-count-dot.on {
  background: #2FA45C; color: #FFFFFF;
  animation: d3bump 0.5s cubic-bezier(0.34, 1.6, 0.64, 1);
}
.d3-count-dot.on.timer { background: #8E5AE8; }
.d3-where-target { font-size: 1.25em; line-height: 1; }

/* ===== MEMORI ===== */
.d3-mem-grid {
  --memw: clamp(88px, 13vh, 128px);
  display: grid;
  gap: clamp(12px, 2vh, 22px);
  justify-content: center;
}
.d3-mem-grid.big { --memw: clamp(110px, 17vh, 168px); }
.d3-mem-cell {
  position: relative;
  width: var(--memw); aspect-ratio: 3 / 3.4;
  background: transparent; border: none; padding: 0; margin: 0;
  cursor: pointer;
  perspective: 600px;
}
.d3-mem-cell:disabled { cursor: default; }
.d3-mem-inner {
  position: absolute; inset: 0;
  transform-style: preserve-3d;
  transition: transform 0.45s cubic-bezier(0.4, 0, 0.2, 1);
}
.d3-mem-cell.cov .d3-mem-inner { transform: rotateY(180deg); }
.d3-mem-face {
  position: absolute; inset: 0;
  display: flex; align-items: center; justify-content: center;
  border-radius: clamp(16px, 2.4vh, 24px);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  font-size: calc(var(--memw) * 0.58); line-height: 1;
  box-shadow: 0 8px 18px -8px rgba(61, 58, 80, 0.32);
}
.d3-mem-face.front { background: #FFFFFF; }
.d3-mem-face.back {
  background: linear-gradient(160deg, #A98CE0, #8E5AE8 60%, #6B5FB8);
  transform: rotateY(180deg);
  font-size: calc(var(--memw) * 0.4);
  box-shadow: 0 8px 18px -8px rgba(61, 58, 80, 0.32), inset 0 0 0 3px rgba(255, 255, 255, 0.35);
}
.d3-mem-cell:not(:disabled):hover .d3-mem-inner { filter: brightness(1.06); }
.d3-mem-cell:not(:disabled):active { transform: scale(0.95); }
.d3-mem-cell.ok .d3-mem-face.front {
  background: #E0F6E8;
  box-shadow: 0 0 0 4px #2FA45C, 0 0 0 8px rgba(47, 164, 92, 0.3), 0 0 22px 5px rgba(80, 220, 130, 0.6);
}
.d3-peek-hint {
  font-weight: 800; font-size: clamp(17px, 3vh, 26px);
  color: #6E6A85;
  background: rgba(255, 255, 255, 0.88);
  border-radius: 999px;
  padding: clamp(6px, 1.2vh, 10px) clamp(18px, 3vw, 30px);
  box-shadow: 0 6px 16px -8px rgba(61, 58, 80, 0.25);
  animation: d3bob 1.6s ease-in-out infinite;
}

/* ===== JUFTLIK KATAKLARI (ochiq o'yinlar) ===== */
.d3-pair-grid {
  --pw: clamp(96px, 14.5vh, 148px);
  display: grid;
  gap: clamp(12px, 2.2vh, 24px);
  justify-content: center;
}
.d3-pair-cell {
  position: relative;
  width: var(--pw); aspect-ratio: 1;
  border-radius: clamp(18px, 2.8vh, 26px);
  background: #FFFFFF;
  border: none; cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 8px 20px -8px rgba(61, 58, 80, 0.3), inset 0 -4px 0 rgba(61, 58, 80, 0.06);
  transition: transform 0.15s, box-shadow 0.15s, background 0.15s;
}
.d3-pair-cell:hover:not(:disabled) { transform: translateY(-4px); box-shadow: 0 14px 28px -10px rgba(61, 58, 80, 0.38); }
.d3-pair-cell:active:not(:disabled) { transform: scale(0.94); }
.d3-pair-cell:disabled { cursor: default; }
.d3-pair-cell.sel {
  box-shadow: 0 0 0 4px #8E5AE8, 0 0 18px 4px rgba(142, 90, 232, 0.5);
  animation: d3selbob 1s ease-in-out infinite;
}
@keyframes d3selbob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
.d3-pair-cell.ok {
  background: #E0F6E8;
  box-shadow: 0 0 0 4px #2FA45C, 0 0 0 8px rgba(47, 164, 92, 0.3), 0 0 24px 5px rgba(80, 220, 130, 0.65);
  animation: d3bump 0.5s cubic-bezier(0.34, 1.6, 0.64, 1);
}
.d3-pair-emoji {
  display: inline-flex;
  width: 74%; aspect-ratio: 1;
}

/* yashiringan juftlik (12-sahifa): birinchi topilgan kartochka —
   binafsha halqa bilan ochiq turadi, jufti kutilmoqda */
.d3-mem-cell.sel .d3-mem-face.front {
  box-shadow: 0 0 0 4px #8E5AE8, 0 0 18px 4px rgba(142, 90, 232, 0.5);
}

/* ===== SONI BO'YICHA JUFTLIK (18-sahifa) ===== */
.d3-cnt-cluster {
  display: flex; flex-wrap: wrap;
  align-items: center; justify-content: center;
  gap: 3%;
  width: 88%; height: 88%;
}
.d3-cnt-emoji { display: inline-flex; aspect-ratio: 1; }
.d3-cnt-cluster.n1 .d3-cnt-emoji { width: 62%; }
.d3-cnt-cluster.n2 .d3-cnt-emoji { width: 44%; }
.d3-cnt-cluster.n3 .d3-cnt-emoji { width: 40%; }

/* ===== EGIZAK / SOYA NAMUNASI ===== */
.d3-twin-wrap {
  display: flex; flex-direction: column; align-items: center;
  gap: clamp(14px, 3vh, 32px);
}
.d3-twin-sample { position: relative; display: inline-flex; }
.d3-twin-sample-cell {
  width: clamp(108px, 16vh, 156px); aspect-ratio: 1;
  border-radius: clamp(20px, 3vh, 30px);
  background: #FFFFFF;
  display: flex; align-items: center; justify-content: center;
  padding: clamp(10px, 2vh, 18px);
  box-shadow: 0 0 0 4px #8E5AE8, 0 12px 28px -10px rgba(61, 58, 80, 0.35);
}
.d3-twin-sample-cell.shadow { background: #EFEAFB; }
.d3-twin-sample-cell.won {
  box-shadow: 0 0 0 4px #2FA45C, 0 0 24px 5px rgba(80, 220, 130, 0.65);
  background: #E0F6E8;
}
.d3-twin-sample-cell > * { width: 100%; height: 100%; }
.d3-twin-hint {
  position: absolute; right: -10px; top: -10px;
  font-size: clamp(22px, 3.6vh, 32px); line-height: 1;
  animation: d3bob 1.8s ease-in-out infinite;
}
.d3-twin-opts {
  display: flex; gap: clamp(12px, 2vw, 22px);
  justify-content: center; flex-wrap: wrap;
}
.d3-twin-opts .d3-pair-cell { width: clamp(94px, 13.5vh, 132px); }

/* soyasini top (8-sahifa): ixchamroq o'lchamlar — sahifaga bemalol sig'adi */
.d3-sil-card { gap: clamp(16px, 3vh, 30px); }
.d3-sil-card .d3-twin-sample-cell {
  width: clamp(128px, 20vh, 190px);
  border-radius: clamp(20px, 3vh, 30px);
  padding: clamp(11px, 2.2vh, 18px);
}
.d3-sil-card .d3-twin-opts { gap: clamp(14px, 2.4vw, 24px); }
.d3-sil-card .d3-pair-cell { width: clamp(108px, 16vh, 156px); }
.d3-sil-card .d3-twin-hint { font-size: clamp(22px, 3.8vh, 34px); }

/* ===== SOYAGA ULASH ===== */
.d3-connect-wrap {
  position: relative;
  display: flex;
  gap: clamp(110px, 22vw, 260px);
}
.d3-connect-col {
  display: flex; flex-direction: column;
  gap: clamp(14px, 2.8vh, 28px);
}
/* ulash kataklari — 8-sahifa (soyasini top) bilan bir xil o'lchamda */
.d3-connect-col .d3-pair-cell { width: clamp(108px, 16vh, 156px); }
.d3-connect-lines {
  position: absolute; inset: 0;
  width: 100%; height: 100%;
  pointer-events: none;
  overflow: visible;
}
.d3-connect-lines line {
  stroke: #2FA45C;
  stroke-width: 6;
  stroke-linecap: round;
  stroke-dasharray: 1;
  animation: d3linedraw 0.45s ease-out both;
  filter: drop-shadow(0 2px 4px rgba(47, 164, 92, 0.4));
}
@keyframes d3linedraw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}

/* ===== MOTIVATSIYA / SERTIFIKAT ===== */
.d3-final {
  position: relative; flex: 1; overflow: hidden;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: clamp(8px, 1.6vh, 16px);
  padding: 20px; text-align: center;
  background: linear-gradient(180deg, #E8DFF8 0%, #F3EBFA 55%, #FDE9D8 100%);
}
.d3-final.d3-motiv2 { background: linear-gradient(180deg, #D9E4FA 0%, #E6E0F8 55%, #D9CBF2 100%); }
.d3-final-title {
  font-size: clamp(36px, 8vw, 64px); font-weight: 800; color: #8E5AE8;
  text-shadow: 0 4px 0 #FFFFFF, 0 9px 22px rgba(142, 90, 232, 0.35);
}
.d3-final-owl { width: clamp(150px, 26vh, 250px); animation: d3bob 2.2s ease-in-out infinite; }
.d3-motiv-star-wrap {
  position: relative;
  width: clamp(110px, 20vh, 170px); aspect-ratio: 1;
  display: flex; align-items: center; justify-content: center;
  animation: d3twinkle 2.4s ease-in-out infinite;
}
.d3-motiv-star { position: absolute; inset: 0; }
.d3-motiv-num {
  position: relative; z-index: 1;
  font-weight: 800; font-size: clamp(26px, 5.4vh, 44px);
  color: #8A5A00; text-shadow: 0 2px 0 rgba(255, 255, 255, 0.6);
  padding-top: clamp(6px, 1.4vh, 12px);
}
.d3-path {
  position: relative;
  width: min(78vw, 460px); height: clamp(12px, 2vh, 16px);
  background: #E4DFF2;
  border-radius: 999px;
  box-shadow: inset 0 2px 4px rgba(61, 58, 80, 0.15);
}
.d3-path-fill {
  position: absolute; left: 0; top: 0; bottom: 0;
  width: 50%;
  border-radius: 999px;
  background: linear-gradient(90deg, #B48CE0, #8E5AE8);
  box-shadow: 0 0 12px 2px rgba(142, 90, 232, 0.5);
}
.d3-path-flag {
  position: absolute; left: 50%; bottom: 90%;
  width: clamp(24px, 4.4vh, 36px); aspect-ratio: 1;
  transform: translateX(-30%);
  display: inline-flex;
}
.d3-rain { position: absolute; inset: 0; pointer-events: none; }
.d3-rain i {
  position: absolute; top: -20px;
  width: 10px; height: 14px; border-radius: 3px;
  animation: d3rainfall 3.6s linear infinite;
}
@keyframes d3rainfall {
  0% { transform: translateY(-20px) rotate(0deg); opacity: 1; }
  100% { transform: translateY(105vh) rotate(340deg); opacity: 0.75; }
}
.d3-cert {
  position: relative; z-index: 1;
  width: min(94vw, 560px);
  background: linear-gradient(180deg, #FFFDF6 0%, #F6EFFC 100%);
  border-radius: clamp(22px, 3.4vw, 34px);
  border: clamp(6px, 1vw, 9px) solid #8E5AE8;
  outline: 3px dashed #B48CE0;
  outline-offset: -14px;
  box-shadow: 0 24px 55px -18px rgba(61, 58, 80, 0.4);
  display: flex; flex-direction: column; align-items: center;
  gap: clamp(6px, 1.4vh, 14px);
  padding: clamp(18px, 3.4vh, 32px) clamp(18px, 4vw, 36px);
}
.d3-cert-eyebrow {
  font-size: clamp(11px, 1.7vw, 14px); font-weight: 800;
  letter-spacing: 0.18em; color: #6B4FA8;
}
.d3-cert-title {
  font-size: clamp(30px, 6vw, 48px); font-weight: 800; color: #8E5AE8;
  text-shadow: 0 3px 0 #FFFFFF;
}
.d3-cert-owl { position: relative; width: clamp(120px, 21vh, 190px); }
.d3-cert-medal {
  position: absolute; right: -8%; bottom: -4%;
  width: 36%; aspect-ratio: 1;
  display: inline-flex;
  animation: d3twinkle 2.6s ease-in-out infinite;
}
.d3-cert-name {
  display: flex; align-items: flex-end; gap: 10px;
  width: 84%;
}
.d3-cert-name-label { font-weight: 800; color: #6B4FA8; font-size: clamp(14px, 2.4vh, 18px); }
.d3-cert-name-line { flex: 1; border-bottom: 3px dashed #B48CE0; height: clamp(20px, 3.4vh, 28px); }
.d3-cert-stars { display: flex; align-items: center; gap: 10px; }
.d3-cert-star { width: clamp(34px, 6vh, 50px); display: inline-flex; }
.d3-cert-count { font-weight: 800; font-size: clamp(24px, 4.6vh, 38px); color: #2FA45C; }
.d3-cert-sub { font-weight: 700; color: #6E6A85; font-size: clamp(13px, 2.2vh, 17px); }
.d3-cert-actions {
  position: relative; z-index: 1;
  display: flex; align-items: center; gap: clamp(10px, 2vw, 18px);
  flex-wrap: wrap; justify-content: center;
}

/* kichik ekranlar */
@media (max-height: 680px), (max-width: 560px) {
  .d3-mem-grid { --memw: clamp(66px, 10.5vh, 96px); }
  .d3-mem-grid.big { --memw: clamp(84px, 13vh, 120px); }
  .d3-pair-grid { --pw: clamp(72px, 11vh, 104px); }
  .d3-twin-sample-cell { width: clamp(92px, 15vh, 130px); }
  .d3-connect-wrap { gap: 80px; }
}

/* ===== REDUCED MOTION ===== */
@media (prefers-reduced-motion: reduce) {
  .d3-root *, .d3-root *::before, .d3-root *::after {
    animation-duration: 0.001s !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.001s !important;
  }
}
`;
