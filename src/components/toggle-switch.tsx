// src/components/toggle-switch.tsx
//
// New design system doesn't have a switch/toggle component yet (confirmed —
// building from scratch). Matches the existing pill/tag visual language:
// rounded track, var(--blue) when on, var(--line2) when off. Generic enough
// to reuse anywhere else a simple on/off control is needed, not just the
// notification-preferences panel it was built for.

export function ToggleSwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      style={{
        width: 44,
        height: 26,
        borderRadius: 999,
        border: "none",
        padding: 3,
        cursor: disabled ? "default" : "pointer",
        background: checked ? "var(--blue)" : "var(--line2)",
        opacity: disabled ? 0.5 : 1,
        transition: "background .15s ease",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: checked ? "flex-end" : "flex-start",
      }}
    >
      <span
        style={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          background: "#fff",
          boxShadow: "0 1px 3px rgba(0,0,0,.25)",
          transition: "transform .15s ease",
        }}
      />
    </button>
  );
}
