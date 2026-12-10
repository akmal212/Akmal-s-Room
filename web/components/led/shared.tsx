export const PRESETS = ["#FFFFFF", "#FFAA33", "#FF5B4A", "#34D07F", "#6FB1FF", "#B58BFF"];

export function Swatches({ value, disabled, onPick, onCustom }: { value: string; disabled?: boolean; onPick: (color: string) => void; onCustom: (color: string) => void }) {
  return (
    <div className="row sp" style={{ gap: 6 }}>
      {PRESETS.map((c) => (
        <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`Color ${c}`} aria-pressed={value.toUpperCase() === c} disabled={disabled} onClick={() => onPick(c)} />
      ))}
      <input type="color" className="swatch" aria-label="Pick another color" value={value} disabled={disabled} onChange={(e) => onCustom(e.target.value.toUpperCase())} />
    </div>
  );
}
