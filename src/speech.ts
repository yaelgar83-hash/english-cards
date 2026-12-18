// Reads a word aloud with the voices already installed on the device.

export type Lang = 'en' | 'he';

const LANG_TAG: Record<Lang, string> = { en: 'en-US', he: 'he-IL' };

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const tag = LANG_TAG[lang].toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase().replace('_', '-') === tag) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(lang))
  );
}

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Returns false when the device has no voice for that language. */
export function speak(text: string, lang: Lang): boolean {
  if (!canSpeak()) return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = LANG_TAG[lang];
  const voice = pickVoice(lang);
  if (voice) u.voice = voice;
  u.rate = lang === 'en' ? 0.85 : 0.95;
  synth.speak(u);
  // Voices may load late; only report "missing" when the list is loaded and has none.
  return !!voice || synth.getVoices().length === 0;
}

// Some browsers load the voice list only after it is first asked for.
if (canSpeak()) window.speechSynthesis.getVoices();
