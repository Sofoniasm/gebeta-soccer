/** "How to play" steps for every game, in English and Amharic. Keep these matching the real game rules. */
import type { Lang } from "@/lib/i18n";

export type GuideKey = "survivor" | "league" | "royale" | "gebeta" | "dama" | "chess" | "challenge";

export interface Guide {
  /** one sentence: what the game is */
  what: string;
  steps: string[];
}

export const GUIDES: Record<Lang, Record<GuideKey, Guide>> = {
  en: {
    survivor: {
      what: "Pick one team to win on each match day. Stay in longer than everyone else and the pot is yours.",
      steps: [
        "Make a pool (you pay the entry) and send the link to friends. They join and pay the same entry. You need at least 3 players.",
        "The person who made the pool presses Start. If it is not started within 72 hours, everyone gets the entry back.",
        "On every match day, pick ONE team you think will win, before the first kickoff. No pick means you are out. Nobody sees your pick before kickoff.",
        "Your team wins: you stay in. It draws or loses: you are out. You cannot pick the same team twice.",
        "The last player left gets their entry back + 90% of the other entries. If everyone left goes out on the same day, they share. A game lasts at most 7 match days. Results come in by themselves after the matches.",
      ],
    },
    league: {
      what: "Your own table with friends, on the 10 matches of one round.",
      steps: [
        "Make a league: choose the round, and choose free or paid. Send the link to your friends.",
        "Friends open the link and tap Join. In a paid league the league fee is taken from their wallet (if it is too low, they wait until the payment is confirmed).",
        "IMPORTANT: joining is not enough. Every member must also place a slip on that round (Predict page): your score for every match. Your Slip #1 is your league entry.",
        "The slip costs the round's normal entry (1 Unit), separate from the league fee.",
        "The round locks at its first kickoff. Points appear in the league table as the matches are played.",
        "When the round is settled, the best member gets their league fee back + 70% of the other fees (ties share). Alone in a paid league: the league fee comes back.",
      ],
    },
    royale: {
      what: "A live football and general-knowledge quiz against friends.",
      steps: [
        "Make a room and send the link. 3 to 6 players, everyone pays the same entry.",
        "The person who made the room presses Start. If it is not started within 30 minutes, everyone gets the entry back.",
        "10 questions, 15 seconds each. A right answer scores 100 points plus up to 100 more for speed.",
        "The highest score gets their entry back + 90% of the others. Ties share. If nobody scores, everyone is refunded.",
      ],
    },
    gebeta: {
      what: "The Ethiopian seed game, one against one.",
      steps: [
        "Create a game and send the link. Your friend joins with the same stake.",
        "On your turn tap one of your pits. Its seeds are dropped one by one into the next pits.",
        "Last seed in your store: you play again. Last seed in an empty pit of yours: you capture the seeds opposite.",
        "You have 60 seconds for each move; if time runs out you lose. Most seeds wins.",
      ],
    },
    dama: {
      what: "Ethiopian draughts, one against one.",
      steps: [
        "Create a game and send the link. Your friend joins with the same stake.",
        "Men step forward or sideways, never diagonally.",
        "If you can capture, you must, and you keep jumping while you can.",
        "A man that reaches the far row becomes a king. You have 60 seconds for each move.",
      ],
    },
    chess: {
      what: "Normal chess, one against one.",
      steps: [
        "Create a game and send the link. Your friend joins with the same stake. Colours are chosen at random.",
        "Tap a piece, then one of the highlighted squares.",
        "You have 2 minutes for each move. Checkmate wins. In a draw both stakes come back.",
        "When the House Bot (a computer, always labelled) is switched on, it may join an open game that nobody joined after 2 minutes.",
      ],
    },
    challenge: {
      what: "Bet a friend on the scores of the matches you choose, one or many.",
      steps: [
        "Tap New challenge, choose the matches, type your scores and set the stake.",
        "Send the link, or invite by phone number. Friends join with the same stake and their own scores.",
        "It closes at the first kickoff. Nobody sees the other players' scores before that.",
        "The most points wins: stake back + 90% of the other stakes. If nobody joins, your stake comes back. After a friend joins, any player can cancel for 15 minutes.",
      ],
    },
  },
  am: {
    survivor: {
      what: "በየጨዋታ ቀኑ ያሸንፋል የሚሉትን አንድ ቡድን ይምረጡ። ከሁሉም በላይ የቆየ ገንዘቡን ይወስዳል።",
      steps: [
        "ፑል ይፍጠሩ (መግቢያ ይከፍላሉ) እና ሊንኩን ለጓደኞች ይላኩ። እነሱም ተመሳሳይ መግቢያ ከፍለው ይገባሉ። ቢያንስ 3 ተጫዋች ያስፈልጋል።",
        "ፑሉን የፈጠረው ሰው Start ይጫናል። በ72 ሰዓት ካልተጀመረ የሁሉም ገንዘብ ይመለሳል።",
        "በየጨዋታ ቀኑ ከመጀመሪያው ጨዋታ በፊት ያሸንፋል የሚሉትን አንድ ቡድን ይምረጡ። ካልመረጡ ይወጣሉ። ከጨዋታው በፊት ምርጫዎን ማንም አያይም።",
        "ቡድንዎ ካሸነፈ ይቀጥላሉ፤ አቻ ከወጣ ወይም ከተሸነፈ ይወጣሉ። አንድን ቡድን ሁለት ጊዜ መምረጥ አይቻልም።",
        "መጨረሻ የቀረው መግቢያውን + የሌሎቹን 90% ይወስዳል። የቀሩት በአንድ ቀን ከወጡ ይካፈላሉ። ጨዋታው ቢበዛ 7 የጨዋታ ቀን ነው። ውጤቱ በራሱ ይገባል።",
      ],
    },
    league: {
      what: "በአንድ ዙር 10 ጨዋታዎች ከጓደኞችዎ ጋር የራስዎ ሰንጠረዥ።",
      steps: [
        "ሊግ ይፍጠሩ፦ ዙሩን ይምረጡ፣ ነጻ ወይም የሚከፈልበት ይምረጡ። ሊንኩን ለጓደኞች ይላኩ።",
        "ጓደኞች ሊንኩን ከፍተው Join ይጫናሉ። በሚከፈልበት ሊግ ክፍያው ከዋሌታቸው ይወሰዳል (ካልበቃ ክፍያው እስኪረጋገጥ ይጠብቃሉ)።",
        "አስፈላጊ፦ መቀላቀል ብቻ አይበቃም። እያንዳንዱ አባል በዚያ ዙር (Predict ገጽ) ስሊፕ ማስገባት አለበት። ስሊፕ #1 የሊግ መግቢያዎ ነው።",
        "ስሊፑ የዙሩን መደበኛ መግቢያ (1 ዩኒት) ያስከፍላል፤ ከሊጉ ክፍያ የተለየ ነው።",
        "ዙሩ በመጀመሪያው ጨዋታ ይቆለፋል። ጨዋታዎቹ ሲካሄዱ ነጥቡ በሊጉ ሰንጠረዥ ይታያል።",
        "ዙሩ ሲጠናቀቅ ቀዳሚው የሊግ ክፍያውን + የሌሎቹን 70% ይወስዳል (እኩል ከሆኑ ይካፈላሉ)። በሚከፈልበት ሊግ ብቻዎን ከሆኑ ክፍያው ይመለሳል።",
      ],
    },
    royale: {
      what: "ከጓደኞች ጋር ቀጥታ የእግር ኳስና የጠቅላላ እውቀት ጥያቄ ውድድር።",
      steps: [
        "ክፍል ይፍጠሩና ሊንኩን ይላኩ። ከ3 እስከ 6 ተጫዋች፤ ሁሉም እኩል ይከፍላል።",
        "ክፍሉን የፈጠረው Start ይጫናል። በ30 ደቂቃ ካልተጀመረ ገንዘቡ ይመለሳል።",
        "10 ጥያቄ፣ ለእያንዳንዱ 15 ሰከንድ። ትክክለኛ መልስ 100 ነጥብ እና ለፍጥነት እስከ 100 ተጨማሪ።",
        "ከፍተኛ ነጥብ ያለው መግቢያውን + የሌሎቹን 90% ይወስዳል። እኩል ከሆኑ ይካፈላሉ። ማንም ካላስቆጠረ ይመለሳል።",
      ],
    },
    gebeta: {
      what: "የኢትዮጵያ የገበጣ ጨዋታ፣ አንድ ለአንድ።",
      steps: [
        "ጨዋታ ይፍጠሩና ሊንኩን ይላኩ። ጓደኛዎ በተመሳሳይ ውርርድ ይገባል።",
        "በተራዎ ከጉድጓዶችዎ አንዱን ይጫኑ። ጠጠሮቹ አንድ በአንድ ወደ ቀጣዮቹ ጉድጓዶች ይገባሉ።",
        "የመጨረሻው ጠጠር ማከማቻዎ ከገባ ደግመው ይጫወታሉ። ባዶ የራስዎ ጉድጓድ ከገባ ከፊት ያሉትን ይወስዳሉ።",
        "ለእያንዳንዱ እንቅስቃሴ 60 ሰከንድ አለዎት፤ ሰዓት ካለቀ ይሸነፋሉ። ብዙ ጠጠር ያለው ያሸንፋል።",
      ],
    },
    dama: {
      what: "የኢትዮጵያ ዳማ፣ አንድ ለአንድ።",
      steps: [
        "ጨዋታ ይፍጠሩና ሊንኩን ይላኩ። ጓደኛዎ በተመሳሳይ ውርርድ ይገባል።",
        "ጠጠሮች ወደ ፊት ወይም ወደ ጎን ይሄዳሉ፤ በሰያፍ አይሄዱም።",
        "መብላት ከቻሉ የግድ መብላት አለብዎት፤ እስከቻሉ ድረስ ይቀጥላሉ።",
        "መጨረሻ ረድፍ የደረሰ ጠጠር ንጉሥ ይሆናል። ለእያንዳንዱ እንቅስቃሴ 60 ሰከንድ አለዎት።",
      ],
    },
    chess: {
      what: "መደበኛ ቼዝ፣ አንድ ለአንድ።",
      steps: [
        "ጨዋታ ይፍጠሩና ሊንኩን ይላኩ። ጓደኛዎ በተመሳሳይ ውርርድ ይገባል። ቀለም በዕጣ ይወሰናል።",
        "ቁራጭ ይጫኑ፣ ከዚያ ከተለዩት ካሬዎች አንዱን ይጫኑ።",
        "ለእያንዳንዱ እንቅስቃሴ 2 ደቂቃ አለዎት። ማት ያደረገ ያሸንፋል። አቻ ከሆነ የሁለቱም ውርርድ ይመለሳል።",
        "House Bot (ኮምፒውተር፣ ሁልጊዜ ምልክት አለው) ሲበራ፣ በ2 ደቂቃ ማንም ያልገባበትን ክፍት ጨዋታ ሊቀላቀል ይችላል።",
      ],
    },
    challenge: {
      what: "በመረጡት አንድ ወይም ብዙ ጨዋታ ውጤት ከጓደኛ ጋር ይወራረዱ።",
      steps: [
        "New challenge ይጫኑ፣ ጨዋታዎችን ይምረጡ፣ ውጤቶችን ያስገቡ፣ ውርርዱን ይወስኑ።",
        "ሊንኩን ይላኩ ወይም በስልክ ቁጥር ይጋብዙ። ጓደኞች በተመሳሳይ ውርርድ የራሳቸውን ውጤት ያስገባሉ።",
        "በመጀመሪያው ጨዋታ ይዘጋል። ከዚያ በፊት የሌሎችን ግምት ማንም አያይም።",
        "ብዙ ነጥብ ያለው ያሸንፋል፦ ውርርዱ ተመላሽ + የሌሎቹ 90%። ማንም ካልገባ ውርርድዎ ይመለሳል። ጓደኛ ከገባ በኋላ ለ15 ደቂቃ ማንኛውም ተጫዋች መሰረዝ ይችላል።",
      ],
    },
  },
};
