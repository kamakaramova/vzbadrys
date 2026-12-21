/**
 * Единое правило для экрана оформления и сервера. Клиент видит цену сразу,
 * а сервер повторно рассчитывает её и не принимает цену из браузера.
 */
export const OZON_PVZ_DELIVERY_PRICE = 250;
export const DELIVERY_CONTACT_EMAIL = "vzbadris@yandex.ru";
export const NEW_YEAR_DELIVERY = {
  price: 100,
  startsAt: "2026-12-21T00:00:00+03:00",
  endsAt: "2027-01-01T00:00:00+03:00",
} as const;

type Destination = { country?: string; region?: string; city?: string };

const FOREIGN_PLACE_NAMES = /(^|\s)(беларус[ьи]|белорусси[яи]|казахстан[а]?|узбекистан[а]?|кыргызстан[а]?|киргизии|армени[яи]|грузи[яи]|азербайджан[а]?|турци[яи]|минск[а]?|астан[аы]|алмат[ыа])(\s|$)/;

const KALININGRAD_CITIES = new Set([
  "балтийск", "багратионовск", "гвардейск", "гурьевск", "гусев",
  "зеленоградск", "калининград", "краснознаменск", "ладушкин", "мамоново", "неман",
  "нестеров", "озерск", "пионерский", "полесск", "правдинск",
  "приморск", "светлогорск", "светлый", "славск", "советск", "черняховск",
]);

function normalizePlace(value: string) {
  return value
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^а-я\s-]/g, " ")
    .replace(/[-\s]+/g, " ")
    .trim();
}

/** Регион определяет доставку даже для городов с одинаковыми названиями. */
export function isKaliningradDestination(destination: Destination) {
  const region = normalizePlace(destination.region || "");
  if (region) return /(^| )калининград(?:ская|ской|скую)?( |$)/.test(region);

  const city = normalizePlace(destination.city || "").replace(/^(?:г|город) /, "");
  return KALININGRAD_CITIES.has(city);
}

export function getDeliveryRestriction(destination: Destination): "kaliningrad" | "international" | null {
  if (isKaliningradDestination(destination)) return "kaliningrad";
  const country = (destination.country || "")
    .trim().toLowerCase().replace(/ё/g, "е").replace(/[.,]/g, "").replace(/\s+/g, " ");
  if (country && !["россия", "российская федерация", "рф", "russia"].includes(country)) return "international";
  if (FOREIGN_PLACE_NAMES.test(normalizePlace(`${destination.region || ""} ${destination.city || ""}`))) return "international";
  return null;
}

export function getDeliveryRestrictionMessage(restriction: "kaliningrad" | "international") {
  const destination = restriction === "kaliningrad" ? "в Калининградскую область" : "за пределы России";
  return `Нам очень жаль, но пока мы не можем оформить доставку ${destination} прямо на сайте. Если вы готовы рассмотреть доставку за дополнительную плату, напишите нам на ${DELIVERY_CONTACT_EMAIL}. Мы проверим возможность отправки, заранее сообщим стоимость и согласуем условия с вами.`;
}

export function isNewYearDeliveryActive(now = Date.now()) {
  return now >= Date.parse(NEW_YEAR_DELIVERY.startsAt) && now < Date.parse(NEW_YEAR_DELIVERY.endsAt);
}

export function getOzonPvzDeliveryPrice(now = Date.now()) {
  return isNewYearDeliveryActive(now) ? NEW_YEAR_DELIVERY.price : OZON_PVZ_DELIVERY_PRICE;
}
