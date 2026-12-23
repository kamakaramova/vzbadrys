import type { NutritionLabel } from "@/lib/products";

const portionNumber = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 3 });

function amountPerServing(amountPer100g: string, servingGrams: number): string {
  const amount = /^(\d[\d\s]*(?:,\d+)?)\s+(мг|г)$/u.exec(amountPer100g);
  if (!amount) return "–";

  const gramsOrMilligrams = Number(amount[1].replace(/\s/g, "").replace(",", "."));
  return `${portionNumber.format(gramsOrMilligrams * servingGrams / 100)} ${amount[2]}`;
}

export default function NutritionTable({ nutrition }: { nutrition: NutritionLabel }) {
  const servingWeight = `${nutrition.servingGrams}\u00a0г`;

  return (
    <section aria-labelledby="nutrition-heading" className="space-y-3">
      <h3 id="nutrition-heading" className="text-lg font-bold">Пищевая ценность</h3>
      <p className="text-sm leading-relaxed text-[#6b625e]">
        Энергетическая ценность на 100 г составляет <strong className="text-[#1a1a1a]">{nutrition.energyPer100g}</strong>.
        {" "}В одном стике {servingWeight}.
      </p>
      <div className="overflow-hidden rounded-2xl border border-[#e8dcd4]">
        <table aria-labelledby="nutrition-heading" aria-describedby="nutrition-notes" className="w-full table-fixed text-xs leading-snug sm:text-sm">
          <colgroup>
            <col className="w-[34%]" />
            <col className="w-[23%]" />
            <col className="w-[24%]" />
            <col className="w-[19%]" />
          </colgroup>
          <thead className="bg-[#263d28] text-white">
            <tr>
              <th scope="col" className="px-2 py-3 text-left sm:px-4">Компонент</th>
              <th scope="col" className="px-1 py-3 text-right sm:px-4">На 100 г</th>
              <th scope="col" className="px-1 py-3 text-right sm:px-4">
                На 1 стик <span className="block sm:inline">({servingWeight})</span>
              </th>
              <th scope="col" className="px-1 py-3 text-right sm:px-4">% от нормы на стик</th>
            </tr>
          </thead>
          <tbody>
            {nutrition.rows.map((row) => (
              <tr key={row.name} className="border-b border-[#f0e8e0] odd:bg-[#fdf8f5] last:border-0">
                <th scope="row" className="break-words px-2 py-2.5 text-left font-semibold sm:px-4">{row.name}</th>
                <td className="px-1 py-2.5 text-right tabular-nums sm:px-4">{row.amountPer100g}</td>
                <td className="bg-[#f3f6f1] px-1 py-2.5 text-right font-semibold tabular-nums sm:px-4">
                  {amountPerServing(row.amountPer100g, nutrition.servingGrams)}
                </td>
                <td className="whitespace-nowrap px-1 py-2.5 text-right tabular-nums sm:px-4">
                  {row.percentPerServing}%<sup>{row.reference === "recommended" ? "*" : "**"}</sup>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div id="nutrition-notes" className="space-y-1 text-xs leading-relaxed text-[#6b625e]">
        <p>Количество на один стик рассчитано по данным на 100 г. Проценты указаны на один стик по этикетке.</p>
        <p>* Рекомендуемый уровень суточного потребления (РУСП).</p>
        <p>** Адекватный уровень потребления (АУП).</p>
      </div>
    </section>
  );
}
