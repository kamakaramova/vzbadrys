import { TreePine } from "lucide-react";
import { NEW_YEAR_DELIVERY } from "@/lib/deliveryPricing";
import styles from "./NewYearDeliveryNotice.module.css";

export function NewYearDeliveryDeadline() {
  return (
    <span className={styles.deadline}>
      <TreePine size={14} aria-hidden="true" />
      <span>Новогодняя акция · по 31 декабря включительно</span>
    </span>
  );
}

export default function NewYearDeliveryNotice() {
  return (
    <div className={styles.notice}>
      <p className={styles.dates}>Новогодняя акция · по 31 декабря включительно</p>
      <p className={styles.offer}>Доставка в ПВЗ&nbsp;Ozon <strong>{NEW_YEAR_DELIVERY.price}&nbsp;₽</strong></p>
      <p className={styles.terms}>От 3&nbsp;000&nbsp;₽ — бесплатно</p>
    </div>
  );
}
