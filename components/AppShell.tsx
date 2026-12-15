import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { getMe, getUnreadCount } from "@/lib/me";
import { getTodo } from "@/lib/todo";
import { signOut } from "@/app/(auth)/actions";
import PendingButton from "@/components/PendingButton";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { DobForm } from "@/app/profile/DobForm";
import { ChatBubble } from "./ChatBubble";
import { SyncKick } from "./SyncKick";
import { FlowLines } from "./FlowLines";
import { PageBanner } from "./PageBanner";
import { LangSwitch } from "./LangSwitch";
import { getT, getLang } from "@/lib/i18n-server";
import type { T } from "@/lib/i18n/app";
import { BottomNav, SideNav } from "./AppNav";
import { LiveBalance } from "./LiveBalance";
import { MarketSync } from "./MarketSync";
import { BellIcon, LogOutIcon, ShieldIcon, WalletIcon } from "./icons";
import { formatDate } from "@/lib/format";

/**
 * Logged-in app layout:
 *  - desktop: fixed sidebar (logo, player card, navigation)
 *  - mobile: top bar + bottom tab bar
 */
export async function AppShell({ children, title, next }: { children: React.ReactNode; title?: string; next?: string }) {
  // One login check, then everything else at the same time.
  const [me, unread, todo, t] = await Promise.all([getMe(next), getUnreadCount(), getTodo(), getT()]);
  const lang = await getLang();
  // Admin: deposit batches and sales applications waiting for a decision (badge on "Approve sales cash").
  let waitingCount = 0;
  if (me.is_admin) {
    const db = createAdminClient();
    const [b, ap] = await Promise.all([
      db.from("deposit_batches").select("id", { count: "exact", head: true }).eq("status", "submitted"),
      db.from("collector_applications").select("id", { count: "exact", head: true }).eq("status", "pending"),
    ]);
    waitingCount = (b.count ?? 0) + (ap.count ?? 0);
  }
  // 18+ only: a player without a saved date of birth can't open any play page.
  // Profile, Wallet (withdrawals) and Notifications stay open.
  const path = (next ?? "").split("?")[0];
  const needsDob = !me.is_admin && !me.date_of_birth && !DOB_FREE_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  return (
    <div className="relative min-h-dvh overflow-x-hidden">
      <div className="pointer-events-none fixed inset-0 -z-10" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/stadium.webp" alt="" className="h-full w-full object-cover opacity-[0.14]" />
        <div className="absolute inset-0 bg-gradient-to-b from-plum/40 via-plum/80 to-plum" />
      </div>
      <FlowLines />
      <SyncKick />
      <MarketSync market={me.market} />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r border-white/5 bg-[#0a0b0c]/90 p-5 backdrop-blur-xl lg:flex">
        <div className="flex items-center justify-between">
          <Logo size="sm" href="/dashboard" />
          <Bell unread={unread} label={t("Notifications")} />
        </div>
        <Link href="/wallet" className="mt-6 block rounded-3xl border border-lilac/20 bg-gradient-to-br from-lilac/20 to-transparent p-4 hover:border-lilac/40">
          <p className="flex items-center gap-2 truncate text-sm font-bold"><Avatar name={me.username} src={me.avatar_url} size={28} /> <span className="truncate">{me.username}</span></p>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-lilac"><WalletIcon size={12} /> {t("Wallet")}</p>
          <p className="text-xl font-extrabold"><LiveBalance initialUnits={me.balance_units} /></p>
          <p className="text-xs text-mist"><LiveBalance initialUnits={me.balance_units} show="etb" /></p>
        </Link>
        <div className="mt-3 flex items-center justify-between px-1">
          <span className="text-[10px] font-bold uppercase tracking-widest text-mist">{t("Language")}</span>
          <LangSwitch />
        </div>
        <div className="mt-3 flex-1 overflow-y-auto pr-1 [scrollbar-width:thin]">
          <SideNav isAdmin={me.is_admin} isCollector={me.collector_rate != null} todoCount={todo.count} waitingCount={waitingCount} />
        </div>
        <form action={signOut}>
          <PendingButton className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-semibold text-mist hover:bg-white/5 hover:text-white">
            <LogOutIcon size={18} /> {t("Sign out")}
          </PendingButton>
        </form>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 border-b border-white/5 bg-[#0a0b0c]/85 backdrop-blur-xl lg:hidden">
        <div className="flex items-center justify-between gap-2 px-3 py-3 min-[400px]:px-4">
          {/* Narrow phones: a smaller logo, so nothing is pushed off the right edge. */}
          <Logo size="sm" href="/dashboard" className="min-w-0 max-[399px]:gap-1.5 max-[399px]:[&>span]:text-base max-[399px]:[&>svg]:h-8 max-[399px]:[&>svg]:w-8" />
          <div className="flex shrink-0 items-center gap-1.5 min-[400px]:gap-2">
            <LangSwitch className="hidden min-[430px]:flex" />
            <Bell unread={unread} label={t("Notifications")} />
            {me.is_admin && (
              <Link href="/admin" className="rounded-full bg-lilac/15 p-2 text-lilac" aria-label="Admin panel">
                <ShieldIcon size={16} />
              </Link>
            )}
            <Link href="/wallet" className="whitespace-nowrap rounded-full bg-lilac px-3 py-1.5 text-xs font-extrabold text-ink">
              <LiveBalance initialUnits={me.balance_units} />
            </Link>
            <Link href="/profile" aria-label="Profile" className={me.is_admin ? "max-[399px]:hidden" : undefined}>
              <Avatar name={me.username} src={me.avatar_url} size={32} />
            </Link>
            {/* Small phones sign out from the menu at the bottom. */}
            <form action={signOut} className="hidden min-[430px]:block">
              <PendingButton className="rounded-full bg-white/5 p-2 text-mist hover:bg-white/10 hover:text-white" aria-label="Log out" title="Log out">
                <LogOutIcon size={16} />
              </PendingButton>
            </form>
          </div>
        </div>
      </header>

      <main className="relative px-4 pb-32 pt-5 sm:px-6 lg:ml-72 lg:px-10 lg:pb-16 lg:pt-10">
        <div className="mx-auto w-full max-w-[1700px]">
          {me.excluded_until && new Date(me.excluded_until).getTime() > Date.now() && (
            <Link href="/profile#responsible-play" className="mb-5 block rounded-2xl border border-amber-200/30 bg-amber-200/10 px-4 py-3 text-sm text-amber-50">
              ⏸️ {t("You're taking a break until {date}. Betting is paused; you can still withdraw.", { date: formatDate(me.excluded_until, lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) })}
            </Link>
          )}
          {needsDob ? (
            <DobGate t={t} />
          ) : (
            <>
              {!me.date_of_birth && !me.is_admin && (
                <p className="mb-5 rounded-2xl border border-amber-200/30 bg-amber-200/10 px-4 py-3 text-sm text-amber-50">
                  🎂 {t("Add your date of birth (18+ only) to play. Until then you can only use your Profile and Wallet.")}
                </p>
              )}
              {title && <PageBanner title={t(title)} path={path} />}
              {children}
            </>
          )}
        </div>
      </main>

      <BottomNav todoCount={todo.count} isAdmin={me.is_admin} isCollector={me.collector_rate != null} username={me.username} balanceUnits={me.balance_units} />
      {/* Help assistant, one tap away on every screen (also inside the Telegram Mini App) */}
      <ChatBubble />
    </div>
  );
}

const DOB_FREE_PATHS = ["/profile", "/wallet", "/notifications"];

/** Shown instead of the page until the player saves an 18+ date of birth. */
function DobGate({ t }: { t: T }) {
  return (
    <section className="mx-auto mt-6 max-w-lg rounded-[2rem] border border-amber-200/30 bg-gradient-to-br from-amber-200/10 to-card/60 p-6 sm:p-8">
      <p className="text-4xl">🎂</p>
      <h1 className="mt-3 text-2xl font-extrabold tracking-tight">{t("Confirm your age to play")}</h1>
      <p className="mt-2 text-sm text-mist">
        {t("GebetaSoccer is for players aged 18 or older. Enter your date of birth once to unlock predictions, rounds, challenges and leagues. It can't be changed later, so enter it exactly as on your ID.")}
      </p>
      <div className="mt-5">
        <DobForm />
      </div>
      <p className="mt-4 text-xs text-mist">
        <Link href="/wallet" className="font-semibold text-lilac">{t("Under 18? You can't play for now. If you have Units, you can still withdraw them in your Wallet.")}</Link>
      </p>
    </section>
  );
}

function Bell({ unread, label }: { unread: number; label: string }) {
  return (
    <Link
      href="/notifications"
      className="relative rounded-full bg-white/5 p-2 text-mist transition hover:bg-white/10 hover:text-white"
      aria-label={unread ? `${label} (${unread})` : label}
    >
      <BellIcon size={18} />
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-extrabold text-white ring-2 ring-[#0a0b0c]">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}
