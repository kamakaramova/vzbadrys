import type { NutritionLabel } from "@/lib/products";

export default function NutritionTable({ nutrition }: { nutrition: NutritionLabel }) {
  return (
    <section aria-labelledby="nutrition-heading" className="space-y-3">
      <h3 id="nutrition-heading" className="text-lg font-bold">Пищевая ценность</h3>
      <p className="text-sm leading-relaxed text-[#6b625e]">
        Энергетическая ценность на 100 г — <strong className="text-[#1a1a1a]">{nutrition.energyPer100g}</strong>.
        {" "}Один стик — {nutrition.servingGrams} г.
      </p>
      <div className="overflow-hidden rounded-2xl border border-[#e8dcd4]">
        <table aria-labelledby="nutrition-heading" aria-describedby="nutrition-notes" className="w-full table-fixed text-xs leading-snug sm:text-sm">
          <colgroup>
            <col className="w-[46%]" />
            <col className="w-[26%]" />
            <col className="w-[28%]" />
          </colgroup>
          <thead className="bg-[#263d28] text-white">
            <tr>
              <th scope="col" className="px-2.5 py-3 text-left sm:px-4">Компонент</th>
              <th scope="col" className="px-2.5 py-3 text-right sm:px-4">На 100 г</th>
              <th scope="col" className="px-2.5 py-3 text-right sm:px-4">% на порцию ({nutrition.servingGrams} г)</th>
            </tr>
          </thead>
          <tbody>
            {nutrition.rows.map((row) => (
              <tr key={row.name} className="border-b border-[#f0e8e0] odd:bg-[#fdf8f5] last:border-0">
                <th scope="row" className="break-words px-2.5 py-2.5 text-left font-semibold sm:px-4">{row.name}</th>
                <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums sm:px-4">{row.amountPer100g}</td>
                <td className="whitespace-nowrap px-2.5 py-2.5 text-right tabular-nums sm:px-4">
                  {row.percentPerServing}%<sup>{row.reference === "recommended" ? "*" : "**"}</sup>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div id="nutrition-notes" className="space-y-1 text-xs leading-relaxed text-[#6b625e]">
        <p>* РУСП — рекомендуемый уровень суточного потребления.</p>
        <p>** АУП — адекватный уровень потребления.</p>
      </div>
    </section>
  );
}
