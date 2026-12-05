export default function Home() {
  return (
    <div
      className="relative flex min-h-dvh flex-col items-center justify-between overflow-hidden px-6 py-10 text-[#eaf1ff]"
      style={{
        background:
          "radial-gradient(1200px 600px at 50% -10%, rgba(127,211,232,0.12), transparent 60%), radial-gradient(900px 500px at 80% 110%, rgba(255,200,87,0.08), transparent 60%), #04060e",
      }}
    >
      <header className="z-10 flex w-full max-w-5xl items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#7fd3e8]" />
          <span className="text-sm tracking-widest text-[#8ea3c2]">SHATTER</span>
        </div>
        <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-[#bfd0ea]">
          state is encrypted
        </span>
      </header>

      <main className="z-10 mx-auto flex max-w-2xl flex-1 flex-col items-center justify-center text-center">
        <h1 className="text-balance text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Would you trust them
          <br />
          with your next step?
        </h1>
        <p className="mt-6 max-w-md text-base leading-7 text-[#a9bcd9]">
          Six rows of glass. One safe pane each. Three teammates who know pieces
          of the path. One of them is lying. Cross, or fall.
        </p>

        <div className="mt-10 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
          <Card title="Practice vs bots" sub="Stake 0. Learn the game." />
          <Card title="Create game" sub="Share a code with friends." />
          <Card title="Join with code" sub="Take an open seat." />
        </div>

        <p className="mt-10 text-xs text-[#5f7496]">
          M0 scaffold. Lobby wiring lands in M3.
        </p>
      </main>

      <footer className="z-10 w-full max-w-5xl pt-6 text-center text-[11px] leading-5 text-[#5f7496]">
        This project is not audited, endorsed or operated by Zama. Use at your
        own risk.
      </footer>
    </div>
  );
}

function Card({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-left backdrop-blur transition-colors hover:border-[#7fd3e8]/40 hover:bg-white/[0.06]">
      <div className="text-sm font-medium text-[#eaf1ff]">{title}</div>
      <div className="mt-1 text-xs text-[#8ea3c2]">{sub}</div>
    </div>
  );
}
