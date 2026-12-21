import Link from "next/link";
import { connection } from "next/server";
import { ArrowRight } from "lucide-react";
import { isNewYearDeliveryActive, NEW_YEAR_DELIVERY } from "@/lib/deliveryPricing";
import styles from "./NewYearDeliveryBanner.module.css";

export default async function NewYearDeliveryBanner({ className }: { className: string }) {
  await connection();
  if (!isNewYearDeliveryActive()) return null;

  return (
    <section className={`${styles.banner} ${className}`} aria-label="Новогодняя акция">
      <div aria-hidden="true" className={styles.art} />
      <div aria-hidden="true" className={styles.snow} />
      <div className={styles.content}>
        <p className={styles.dates}>Новогодняя акция · по 31 декабря включительно</p>
        <h2 className={styles.title}>
          Доставка в ПВЗ&nbsp;Ozon
          <span className={styles.price}>за {NEW_YEAR_DELIVERY.price}&nbsp;₽</span>
        </h2>
        <p className={styles.details}>
          Цена применится автоматически.
          <br />
          От 3&nbsp;000&nbsp;₽ доставим бесплатно.
        </p>
        <Link href="/catalog" className={`new-year-snow-cap ${styles.action}`}>Собрать заказ <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
    </section>
  );
}
