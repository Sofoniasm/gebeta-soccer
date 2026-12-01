/** Photo header on the logged-in pages: one sports photo per page, with the page name on it. */
const PHOTOS: [string, string, string?][] = [
  // path start, photo in /public/sports, which part of the photo to keep
  ["/fixtures", "stadium-aerial"],
  ["/leagues", "stadium-seats"],
  ["/challenges", "tennis", "object-[50%_55%]"],
  ["/leaderboard", "track"],
  ["/results", "track", "object-[50%_30%]"],
  ["/games", "basketball", "object-[50%_40%]"],
  ["/quiz", "tennis"],
  ["/royale", "basketball", "object-[50%_30%]"],
  ["/survivor", "track", "object-[50%_45%]"],
  ["/gebeta", "track", "object-bottom"],
  ["/dama", "tennis", "object-bottom"],
  ["/chess", "racecar"],
  ["/news", "racecar"],
  ["/premium", "racecar", "object-[50%_60%]"],
  ["/wallet", "stadium-seats", "object-bottom"],
  ["/sales", "relay", "object-top"],
  ["/career", "track"],
  ["/certificates", "stadium-seats"],
  ["/profile", "tennis", "object-top"],
  ["/notifications", "basketball"],
  ["/todo", "stadium-aerial", "object-bottom"],
];

export function bannerFor(path: string): { src: string; position: string } {
  const hit = PHOTOS.find(([p]) => path === p || path.startsWith(`${p}/`));
  return { src: `/sports/${hit?.[1] ?? "stadium-aerial"}.webp`, position: hit?.[2] ?? "object-center" };
}

export function PageBanner({ title, path }: { title: string; path: string }) {
  const photo = bannerFor(path);
  return (
    <header className="relative isolate mb-6 overflow-hidden rounded-2xl border border-lilac/30">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.src} alt="" className={`absolute inset-0 -z-20 h-full w-full object-cover ${photo.position}`} />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(100deg,#0a0b0c_0%,rgba(10,11,12,0.82)_35%,rgba(10,11,12,0.15)_70%,rgba(126,242,59,0.4)_100%)]" />
      <div className="absolute -bottom-1/2 -right-20 -z-10 h-[200%] w-24 rotate-[24deg] bg-lilac/80 mix-blend-multiply sm:w-40" />
      <div className="flex min-h-[130px] items-end px-5 py-5 sm:min-h-[190px] sm:px-8">
        <h1 className="border-l-4 border-gold pl-3 text-2xl font-black uppercase tracking-tight text-white drop-shadow sm:text-4xl">{title}</h1>
      </div>
    </header>
  );
}
