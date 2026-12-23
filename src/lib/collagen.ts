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
    "Мы сделали коллаген, который легко вписать в утро. Это мягкое желе с натуральным соком вишни в стиках по 15 г. Откройте стик и съешьте желе прямо из упаковки. В основе — гидролизованный коллаген из сырья птицы и говядины. Добавили витамин C, который участвует в образовании собственного коллагена, а ещё гиалуроновую кислоту, хондроитинсульфат, глюкозамин и коэнзим Q10.",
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
    { title: "Начните с пяти стиков", desc: "Небольшой набор подойдёт, чтобы познакомиться со вкусом. Есть также наборы на 10, 15 и 20 стиков." },
    { title: "Курс приёма — 1–3 месяца", desc: "Если принимать по одному стику в день, набора из 30 стиков хватит на 30 дней." },
  ],
  whoNeeds: [],
  qualityPoints: [
    "Изготовитель ООО «ГК ИТЛАЙТ», Чувашская Республика.",
    "Срок годности 12 месяцев с даты изготовления. Хранить в сухом месте без прямого солнца при температуре до +25 °C.",
  ],
  howToTake:
    "Принимайте один стик (15 г) натощак, за 10 минут до еды. После вскрытия съешьте желе сразу. Курс приёма — 1–3 месяца. Изготовитель указывает следующие противопоказания — индивидуальная непереносимость компонентов, аллергия на белок и заболевания ЖКТ в фазе обострения.",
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
