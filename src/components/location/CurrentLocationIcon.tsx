import styles from "./CurrentLocationIcon.module.css";

export function CurrentLocationIcon({ className = "" }: { className?: string }) {
  return (
    // The supplied PNG is the source of truth for current-location actions.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/icons/gps%20(1).png"
      alt=""
      aria-hidden="true"
      width={512}
      height={512}
      className={`${styles.icon} ${className}`.trim()}
    />
  );
}
