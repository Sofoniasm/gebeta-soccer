/** The invitation a player sends to friends from a game. Always Amharic: most friends read it best. Pure. */
import { etbLabel } from "@/lib/money";

export type ShareGame = "chess" | "dama" | "gebeta" | "royale" | "survivor";

export function gameShareText(game: ShareGame, stakeUnits: number, code: string): string {
  const amount = etbLabel(stakeUnits, "am");
  const board = (icon: string, name: string) => `${icon} በገበታሶከር ${name} አብረን እንጫወት! እያንዳንዳችን ${amount}፣ አሸናፊው ይወስዳል። ኮድ ${code}`;
  switch (game) {
    case "chess":
      return board("♞", "ቼዝ");
    case "dama":
      return board("♟️", "ዳማ");
    case "gebeta":
      return board("🎲", "ገበጣ");
    case "royale":
      return `🧠 በገበታሶከር የጥያቄ ውድድሬን ተቀላቀል! 10 የእግር ኳስ ጥያቄዎች፣ መግቢያ ${amount}። ኮድ ${code}`;
    case "survivor":
      return `🛡️ በገበታሶከር የሰርቫይቨር ውድድሬን ተቀላቀል! በየቀኑ አንድ አሸናፊ ቡድን ምረጥ፤ እስከ መጨረሻ የቀረ ያሸንፋል። መግቢያ ${amount}። ኮድ ${code}`;
  }
}
