import { Header } from "@/components/Header";
import { Lobby } from "@/components/Lobby";

export default function Home() {
  return (
    <div
      className="flex min-h-dvh flex-col text-[#eaf1ff]"
      style={{
        background:
          "radial-gradient(1200px 600px at 50% -10%, rgba(127,211,232,0.12), transparent 60%), radial-gradient(900px 500px at 80% 110%, rgba(255,200,87,0.08), transparent 60%), #04060e",
      }}
    >
      <Header />
      <Lobby />
    </div>
  );
}
