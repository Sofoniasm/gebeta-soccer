/**
 * The headline and three points shown beside the picture on the login and sign-up pages.
 * They change every few seconds and each one talks about a different part of the app.
 * Only facts that match the real rules (see lib/how-to-play.ts); keep both languages the same length.
 * The headline is: green `a`, white `b`, then on the next line white `c`, green `d`.
 */
import type { Lang } from "@/lib/i18n";

export interface AuthMessage {
  a: string;
  b: string;
  c: string;
  d: string;
  points: [string, string, string];
}

export const AUTH_MESSAGES: Record<Lang, AuthMessage[]> = {
  en: [
    {
      a: "Predict", b: " the scores.", c: "Win ", d: "the Gebeta.",
      points: ["Weekend and midweek rounds", "Top the table: your stake back + 70% of the other bets", "Top up easily with Telebirr"],
    },
    {
      a: "Challenge", b: " your friends.", c: "Beat ", d: "them on the scores.",
      points: ["Pick 1 to 10 matches and set the stake", "Invite by link or by phone number", "Most points wins: stake back + 90% of the other stakes"],
    },
    {
      a: "Gebeta, Dama", b: " and Chess.", c: "One ", d: "against one.",
      points: ["Same stake each: the winner takes theirs back + 90% of the other", "60 seconds a move in Gebeta and Dama, 2 minutes in Chess", "Create a game and send the link to a friend"],
    },
    {
      a: "Outlast", b: " them.", c: "Outsmart ", d: "them.",
      points: ["Survivor: pick one team to win each match day", "Quiz Royale: 10 football and general-knowledge questions, 15 seconds each", "The winner takes their entry back + 90% of the others"],
    },
    {
      a: "Your own", b: " league.", c: "Your own ", d: "table.",
      points: ["Choose a round and invite friends with a link", "Free or paid; every member places a slip for the round", "The best member wins their fee back + 70% of the others"],
    },
    {
      a: "Join", b: " in one tap.", c: "No ", d: "password needed.",
      points: ["Confirm with Telegram: no password", "Play inside the Telegram app or on the website", "Top up easily with Telebirr"],
    },
  ],
  am: [
    {
      a: "ውጤቱን", b: " ይገምቱ።", c: "", d: "ገበታውን ያሸንፉ።",
      points: ["የሳምንት መጨረሻና የሳምንት አጋማሽ ዙሮች", "ሰንጠረዡን መርተው ውርርድዎን መልሰው + ከሌሎቹ 70% ያሸንፉ", "በቴሌብር በቀላሉ ይሙሉ"],
    },
    {
      a: "ጓደኞችዎን", b: " ይፈትኑ።", c: "", d: "ውጤቱን ከእነሱ በላይ ይገምቱ።",
      points: ["ከ1 እስከ 10 ጨዋታዎችን ይምረጡና ውርርዱን ይወስኑ", "በሊንክ ወይም በስልክ ቁጥር ይጋብዙ", "ብዙ ነጥብ ያለው ያሸንፋል፦ ውርርዱ ይመለስለታል + የሌሎቹ ውርርድ 90%"],
    },
    {
      a: "ገበጣ፣ ዳማ", b: " እና ቼዝ።", c: "", d: "አንድ ለአንድ።",
      points: ["እኩል ውርርድ፦ አሸናፊው ውርርዱን + የተጋጣሚውን ውርርድ 90% ይወስዳል", "ለእያንዳንዱ እንቅስቃሴ በገበጣና በዳማ 60 ሰከንድ፣ በቼዝ 2 ደቂቃ", "ጨዋታ ፈጥረው ሊንኩን ለጓደኛ ይላኩ"],
    },
    {
      a: "እስከ መጨረሻ", b: " ይቆዩ።", c: "", d: "በእውቀትም ይበልጡ።",
      points: ["ሰርቫይቨር፦ በየጨዋታ ቀኑ ያሸንፋል የሚሉትን አንድ ቡድን ይምረጡ", "ኲዝ ሮያል፦ 10 የእግር ኳስና የጠቅላላ እውቀት ጥያቄዎች፣ ለእያንዳንዱ 15 ሰከንድ", "አሸናፊው መግቢያውን + የሌሎቹን 90% ይወስዳል"],
    },
    {
      a: "የራስዎን", b: " ሊግ ይክፈቱ።", c: "", d: "ከጓደኞችዎ ጋር ሰንጠረዥ ይምሩ።",
      points: ["ዙር ይምረጡና ጓደኞችን በሊንክ ይጋብዙ", "ነጻ ወይም የሚከፈልበት፤ እያንዳንዱ አባል ለዙሩ ስሊፕ ያስገባል", "ቀዳሚው የሊግ ክፍያውን + የሌሎቹን 70% ይወስዳል"],
    },
    {
      a: "በአንድ ንክኪ", b: " ይቀላቀሉ።", c: "", d: "የይለፍ ቃል አያስፈልግም።",
      points: ["በቴሌግራም ያረጋግጡ፤ የይለፍ ቃል አያስፈልግም", "በቴሌግራም መተግበሪያ ውስጥ ወይም በድረ-ገጹ ይጫወቱ", "በቴሌብር በቀላሉ ይሙሉ"],
    },
  ],
};
