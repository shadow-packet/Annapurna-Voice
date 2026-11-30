import type { Lang } from "./api";

const S = {
  tagline: ["स्कूल का खाना,", "School meals,"],
  taglineEm: ["बोलकर।", "spoken."],
  heroSub: [
    "रसोइया और शिक्षक बस बोलते हैं। अन्नपूर्णा सही मात्रा बताती है, हर रजिस्टर भरती है, बच्चों ने असल में कितना खाया यह मापती है, और शाम को माता-पिता से सच्चा फ़ीडबैक लेती है।",
    "The cook and teacher just speak. Annapurna calculates exact quantities, keeps every register, measures what children actually ate, and gets honest feedback from parents every evening.",
  ],
  start: ["आज का लूप शुरू करें", "Start today's loop"],
  dashboard: ["डैशबोर्ड", "Dashboard"],
  teacher: ["शिक्षक", "Teacher"],
  cook: ["रसोई", "Kitchen"],
  parent: ["पालक कॉल", "Parent call"],
  ask: ["पूछें", "Ask"],
  home: ["आज", "Today"],
  tapToSpeak: ["बोलने के लिए दबाएं", "Tap to speak"],
  listening: ["सुन रही हूँ…", "Listening…"],
  thinking: ["समझ रही हूँ…", "Understanding…"],
  speaking: ["बोल रही हूँ…", "Speaking…"],
  typeInstead: ["या यहाँ लिखें…", "or type here…"],
  tryPhrases: ["ये बोलकर देखें", "Try saying"],
  handsFree: ["हैंड्स-फ़्री", "Hands-free"],
  noMic: ["इस ब्राउज़र में माइक नहीं — नीचे लिखें या वाक्य दबाएं", "No mic in this browser — type below or tap a phrase"],
  todaysLoop: ["आज का लूप", "Today's loop"],
  score: ["फ़ूड ट्रुथ स्कोर", "Food Truth Score"],
  alerts: ["अलर्ट", "Alerts"],
  noAlerts: ["कोई अलर्ट नहीं — सब ठीक", "No alerts — all good"],
  registers: ["रजिस्टर", "Registers"],
  voiceLog: ["आवाज़ लॉग", "Voice log"],
  briefing: ["आज की ब्रीफ़िंग सुनें", "Hear today's briefing"],
  resetDay: ["आज का दिन रीसेट", "Reset today"],
  simulate: ["शाम की कॉल सिम्युलेट करें", "Simulate evening calls"],
  demo: ["डेमो", "Demo"],
  keyNotSet: ["AI key सेट नहीं — नियम-आधारित मोड", "AI key not set — rules mode"],
  aiOn: ["AI चालू", "AI on"],
  callParent: ["पालक को कॉल करें", "Call a parent"],
  endCall: ["कॉल खत्म", "End call"],
  incoming: ["अन्नपूर्णा कॉल कर रही है…", "Annapurna is calling…"],
  eaten: ["खाया गया", "Eaten"],
  children: ["बच्चे", "Children"],
  perChild: ["प्रति बच्चा", "per child"],
  norm: ["मानक", "Norm"],
  tip: ["आज की सीख", "Today's tip"],
  dailyReport: ["दैनिक रिपोर्ट (SMS)", "Daily report (SMS)"],
} as const;

export type Key = keyof typeof S;

export const tr = (k: Key, lang: Lang) => S[k][lang === "hi" ? 0 : 1];

export const CLASS_LABEL: Record<Lang, string[]> = {
  hi: ["बालवाटिका", "पहली", "दूसरी", "तीसरी", "चौथी", "पांचवीं", "छठी", "सातवीं", "आठवीं"],
  en: ["Bal Vatika", "Class 1", "Class 2", "Class 3", "Class 4", "Class 5", "Class 6", "Class 7", "Class 8"],
};

export const ISSUE_LABEL: Record<string, [string, string]> = {
  salty: ["नमकीन", "salty"],
  spicy: ["तीखा", "spicy"],
  undercooked: ["कच्चा", "undercooked"],
  burnt: ["जला", "burnt"],
  watery: ["पतला", "watery"],
  cold: ["ठंडा", "cold"],
  bland: ["फीका", "bland"],
  less_food: ["कम मिला", "not enough"],
  hungry: ["भूखा", "hungry"],
  insect: ["कीड़ा", "insect"],
  lizard: ["छिपकली", "lizard"],
  smell: ["बदबू", "smell"],
  rotten: ["सड़ा", "rotten"],
  sick: ["बीमार", "sick"],
  stomach: ["पेट दर्द", "stomach ache"],
};

export const issueLabel = (k: string, lang: Lang) => (ISSUE_LABEL[k] ? ISSUE_LABEL[k][lang === "hi" ? 0 : 1] : k);

/** Sample phrases per role — tap to run them through the same pipeline as speech. */
export const PHRASES: Record<Exclude<import("./api").Role, "officer">, Record<Lang, string[]>> = {
  teacher: {
    hi: [
      "बालवाटिका 20, पहली 28, दूसरी 31, तीसरी 26, चौथी 30, पांचवीं 25, छठी 33, सातवीं 29, आठवीं 27",
      "नहीं, दूसरी 30",
      "हाँ",
      "खाना चखा, स्वाद ठीक है",
      "चावल 50 किलो आया",
      "दाल से बदबू आ रही है",
      "जांच हो गई, ठीक है",
    ],
    en: [
      "Bal Vatika 20, first 28, second 31, third 26, fourth 30, fifth 25, sixth 33, seventh 29, eighth 27",
      "no, second 30",
      "yes",
      "tasted the food, it is fine",
      "50 kilo rice received",
      "the dal smells bad",
      "inspection done, it is fine",
    ],
  },
  cook: {
    hi: ["आज क्या बनाना है", "ले लिया", "चावल सवा सत्ताईस किलो ले लिया", "आगे क्या", "दोबारा बोलो", "आधा भगोना चावल बचा", "हाँ"],
    en: ["what do we cook today", "taken", "took 27 and a quarter kilo rice", "next", "repeat", "half a pot of rice left", "yes"],
  },
  parent: {
    hi: ["दाल अच्छी थी पर थोड़ी नमकीन थी", "चावल कच्चा था", "बहुत बढ़िया था, मज़ा आया", "हाँ पेट भर गया", "नहीं, भूखा आया", "खाने के बाद पेट में दर्द हुआ"],
    en: ["the dal was good but a bit salty", "the rice was undercooked", "it was great", "yes, stomach was full", "no, came home hungry", "stomach ache after eating"],
  },
};

export const ASK_PHRASES: Record<Lang, string[]> = {
  hi: ["आज बच्चों ने कितना खाना खाया?", "पिछले हफ्ते सबसे कम स्कोर किस दिन था?", "माता-पिता सबसे ज़्यादा क्या शिकायत कर रहे हैं?", "कौन सा सामान जल्दी खत्म होगा?"],
  en: ["How much did children eat today?", "Which day last week had the lowest score?", "What do parents complain about most?", "Which stock will run out first?"],
};
