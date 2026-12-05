import { Header } from "@/components/Header";
import { GameView } from "@/components/GameView";

export default async function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bigId = (() => {
    try {
      return BigInt(id);
    } catch {
      return null;
    }
  })();

  return (
    <div
      className="flex min-h-dvh flex-col text-[#eaf1ff]"
      style={{
        background:
          "radial-gradient(1200px 600px at 50% -10%, rgba(127,211,232,0.12), transparent 60%), radial-gradient(900px 500px at 80% 110%, rgba(255,200,87,0.08), transparent 60%), #04060e",
      }}
    >
      <Header />
      {bigId === null ? (
        <div className="mx-auto max-w-xl p-6 text-sm text-red-200">Invalid game id.</div>
      ) : (
        <GameView id={bigId} />
      )}
    </div>
  );
}
