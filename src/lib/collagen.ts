import type { Product } from "./products";
import { productImagePaths } from "./productImages";

export const collagen: Product = {
  id: "collagen-cherry",
  sku: "VZB-COL-CHERRY-15",
  name: "Коллаген в форме желе с натуральным соком вишни",
  shortName: "Коллаген в стиках",
  category: "bads",
  price: 815,
  images: productImagePaths("collagen-cherry"),
  badge: "Новинка",
  description:
    "Коллаген в форме желе с натуральным соком вишни, в отдельных стиках по 15 г. Можно начать с пяти стиков, чтобы познакомиться со вкусом, или взять набор побольше. В составе пищевой гидролизат коллагена, вишнёвый сок, витамин C, коэнзим Q10, хондроитинсульфат, глюкозамин и гиалуроновая кислота.",
  symptoms: [],
  composition:
    "Гидролизат коллагена пищевой из сырья птицы (90%) и сырья говядины (10%), концентрированный сок, вода подготовленная, хондроитинсульфат, глюкозамин, антиокислитель аскорбат натрия (источник витамина C), коэнзим Q10, гиалуроновая кислота, стабилизатор гуммиарабик, консервант сорбат калия.",
  compositionDetails: [],
  nutritionLabel: {
    servingGrams: 15,
    energyPer100g: "275 кДж / 66 ккал",
    rows: [
      { name: "Белки", amountPer100g: "10,5 г", percentPerServing: "2", reference: "recommended" },
      { name: "Углеводы", amountPer100g: "5,5 г", percentPerServing: "0,2", reference: "recommended" },
      { name: "Жиры", amountPer100g: "0,2 г", percentPerServing: "0,1", reference: "recommended" },
      { name: "Хондроитинсульфат", amountPer100g: "5 330 мг", percentPerServing: "66", reference: "adequate" },
      { name: "Глюкозамин", amountPer100g: "4 665 мг", percentPerServing: "46", reference: "adequate" },
      { name: "Аскорбат натрия", amountPer100g: "800 мг", percentPerServing: "200", reference: "recommended" },
      { name: "Коэнзим Q10", amountPer100g: "400 мг", percentPerServing: "200", reference: "adequate" },
      { name: "Гиалуроновая кислота", amountPer100g: "333 мг", percentPerServing: "100", reference: "adequate" },
    ],
  },
  benefits: [
    { title: "Вишнёвый вкус", desc: "В составе есть концентрированный вишнёвый сок." },
    { title: "Удобно взять с собой", desc: "Каждая порция в отдельном стике по 15 г." },
  ],
  whoNeeds: [],
  qualityPoints: [
    "Изготовитель ООО «ГК ИТЛАЙТ», Чувашская Республика.",
    "Срок годности 12 месяцев с даты изготовления. Хранить в сухом месте без прямого солнца при температуре до +25 °C.",
  ],
  howToTake:
    "По инструкции на упаковке употреблять один стик (15 г) натощак за 10 минут до еды. После вскрытия употребить сразу. Изготовитель указывает следующие противопоказания — индивидуальная непереносимость компонентов, аллергия на белок и заболевания ЖКТ в фазе обострения.",
  documents: [],
  inStock: false,
  stockQty: 0,
  preview: true,
  weight: "15 г в одном стике",
  servings: 5,
  stickPacks: [
    { sticks: 5, price: 815 },
    { sticks: 10, price: 1485 },
    { sticks: 15, price: 2145 },
    { sticks: 20, price: 2695 },
    { sticks: 30, price: 3890 },
  ],
};
