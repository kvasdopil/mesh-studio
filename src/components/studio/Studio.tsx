import type { ReactNode } from "react";
import styles from "./studio.module.css";

export { styles };

/** Full-window scene with one compact control panel on the right (below it on phones). */
export function Studio({
  title,
  scene,
  children,
}: {
  title: string;
  scene: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={styles.studio}>
      <main className={styles.scene} aria-label="Scene">
        {scene}
      </main>
      <aside className={styles.panel} aria-label="Controls">
        <header className={styles.header}>
          <h1>{title}</h1>
        </header>
        {children}
      </aside>
    </div>
  );
}

/** A panel section; collapsible ones start closed. */
export function Section({
  title,
  action,
  collapsible,
  children,
}: {
  title: string;
  action?: ReactNode;
  collapsible?: boolean;
  children: ReactNode;
}) {
  if (collapsible) {
    return (
      <details className={styles.section}>
        <summary className={styles.sectionHead}>{title}</summary>
        {children}
      </details>
    );
  }
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <span>{title}</span>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={styles.row}>
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Slider({
  id,
  label,
  value,
  min,
  max,
  unit = "",
  disabled,
  onChange,
}: {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <Row label={label}>
      <span className={styles.slider}>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          value={value}
          disabled={disabled}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <output>
          {Math.round(value)}
          {unit}
        </output>
      </span>
    </Row>
  );
}

/** A labelled select whose value is one of the given options. */
export function Select<T extends string>({
  id,
  label,
  options,
  value,
  onChange,
}: {
  id?: string;
  label: string;
  options: [T, string][];
  value: string;
  onChange: (value: T) => void;
}) {
  return (
    <Row label={label}>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          const found = options.find(([v]) => v === e.target.value);
          if (found) onChange(found[0]);
        }}
      >
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </Row>
  );
}

/** A row of mutually exclusive choices. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: [T, string][];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className={styles.row}>
      <span>{label}</span>
      <fieldset className={styles.segmented} aria-label={label}>
        {options.map(([v, text]) => (
          <button
            type="button"
            key={String(v)}
            aria-pressed={v === value}
            onClick={() => onChange(v)}
          >
            {text}
          </button>
        ))}
      </fieldset>
    </div>
  );
}

export function Check({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.check}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
