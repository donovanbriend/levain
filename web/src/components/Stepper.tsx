export function Stepper({ value, onChange, label, max = 500 }: { value: number; onChange: (n: number) => void; label: string; max?: number }) {
  return (
    <span className="stepper">
      <button type="button" aria-label={`Retirer un ${label}`} onClick={() => onChange(Math.max(0, value - 1))}>
        −
      </button>
      <output aria-live="polite" aria-label={`Quantité ${label}`}>{value}</output>
      <button type="button" aria-label={`Ajouter un ${label}`} onClick={() => onChange(Math.min(max, value + 1))}>
        +
      </button>
    </span>
  );
}
