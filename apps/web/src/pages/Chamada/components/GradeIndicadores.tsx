import { cn } from "@/lib/utils";

export function GradeIndicadores({ itens }: { itens: Array<{ rotulo: string; valor: string }> }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-2", itens.length > 3 ? "sm:grid-cols-3 xl:grid-cols-5" : "sm:grid-cols-3")}>
      {itens.map((item) => (
        <div key={item.rotulo} className="rounded-[20px] border border-[#d7e6f4] bg-white px-3 py-3 shadow-[0_8px_24px_#1c54900c]">
          <dt className="text-[11px] font-semibold text-[#6d8298]">{item.rotulo}</dt>
          <dd className="mt-1 text-2xl font-bold tracking-[-0.03em] text-[#243b56]">{item.valor}</dd>
        </div>
      ))}
    </dl>
  );
}
